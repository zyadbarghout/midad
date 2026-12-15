"""Pinned local vision OCR, with bounded generation and shared GPU ownership."""
import json
import os
from pathlib import Path
import threading
import time
from .gpu_resources import model_memory

ROOT=Path(__file__).resolve().parents[1]
QARI_REVISION='6a3fe1f00c3d358674b74d07f9d54764f84ac8f2'
BASE_REVISION='2995340fa3f9bdad892c9dcead519b1165acdb14'
PADDLE_REVISION='c5630abae1d940eafe0697512a0325494b02ab42'
PROVIDER=os.getenv('MIDAD_OCR_PROVIDER','qari')
if PROVIDER not in {'qari','paddle'}:
    PROVIDER='qari'
MODEL_ID='NAMAA-Space/Qari-OCR-0.2.2.1-VL-2B-Instruct' if PROVIDER=='qari' else 'PaddlePaddle/PaddleOCR-VL-1.6'
REVISION=QARI_REVISION if PROVIDER=='qari' else PADDLE_REVISION


def ready(folder,model,revision,weight):
    path=ROOT/'.tools/models'/folder
    try:
        marker=json.loads((path/'.ready.json').read_text(encoding='utf-8'))
        return marker['model']==model and marker['revision']==revision and (path/weight).is_file()
    except (OSError,ValueError,KeyError):
        return False


def available(provider=PROVIDER):
    if provider=='paddle':
        return ready('PaddleOCR-VL-1.6','PaddlePaddle/PaddleOCR-VL-1.6',PADDLE_REVISION,'model.safetensors')
    return ready('Qari-OCR','NAMAA-Space/Qari-OCR-0.2.2.1-VL-2B-Instruct',QARI_REVISION,'adapter_model.safetensors') and ready('Qari-base-4bit','unsloth/qwen2-vl-2b-instruct-unsloth-bnb-4bit',BASE_REVISION,'model.safetensors')


class VisionOCR:
    def __init__(self,provider=PROVIDER):
        self.provider=provider
        self.model_id='NAMAA-Space/Qari-OCR-0.2.2.1-VL-2B-Instruct' if provider=='qari' else 'PaddlePaddle/PaddleOCR-VL-1.6'
        self.revision=QARI_REVISION if provider=='qari' else PADDLE_REVISION
        self.model=None
        self.processor=None
        self.merged=False
        self.lock=threading.Lock()

    def unload(self):
        # Shared ownership ensures inference has ended before eviction.
        self.model=None
        self.merged=False

    def recognize_regions(self,image,stop=None):
        """Retry two text regions, cutting near a horizontal gap rather than a glyph."""
        import numpy as np
        from PIL import ImageOps
        gray=ImageOps.autocontrast(image.convert('L'))
        pixels=np.asarray(gray)
        width,height=gray.size
        density=(pixels[:,int(width*.08):max(int(width*.92),1)]<140).mean(axis=1)
        smooth=np.convolve(density,np.ones(9)/9,mode='same')
        start,end=int(height*.4),max(int(height*.6),int(height*.4)+1)
        positions=np.arange(start,end)
        scores=smooth[start:end]+abs(positions-height/2)/max(1,height)*.015
        cut=start+int(np.argmin(scores))
        gray.close()
        parts=[];began=time.monotonic()
        for bounds in [(0,0,width,cut),(0,cut,width,height)]:
            if stop is not None and stop.is_set():
                raise RuntimeError('Extraction paused.')
            region=image.crop(bounds)
            try:
                text,_,_=self.recognize(region,stop=stop)
                if text.strip():parts.append(text.strip())
            finally:
                region.close()
        return '\n\n'.join(parts),None,round(time.monotonic()-began,2)

    def load(self,device):
        import torch
        from transformers import AutoConfig,AutoProcessor,AutoModelForImageTextToText
        if self.provider=='paddle':
            path=str(ROOT/'.tools/models/PaddleOCR-VL-1.6')
            self.model=AutoModelForImageTextToText.from_pretrained(path,dtype=torch.bfloat16 if device.startswith('cuda') else torch.float32,attn_implementation='sdpa',local_files_only=True).to(device).eval()
            self.processor=AutoProcessor.from_pretrained(path,local_files_only=True)
            self.processor.image_processor.size={'shortest_edge':112896,'longest_edge':1605632}
            return
        if not device.startswith('cuda'):
            raise RuntimeError('Qari currently requires a CUDA GPU. Choose fast local vision OCR or Tesseract on a CPU-only computer.')
        from peft import PeftModel
        from transformers import Qwen2VLProcessor
        base=str(ROOT/'.tools/models/Qari-base-4bit')
        adapter=str(ROOT/'.tools/models/Qari-OCR')
        config=AutoConfig.from_pretrained(base,local_files_only=True)
        # Transformers 5 moved these modules. Map exclusions and adapter keys.
        config.quantization_config['llm_int8_skip_modules']=[s.replace('model.layers.','model.language_model.layers.') if s.startswith('model.layers.') else 'model.'+s if s.startswith('visual.') else s for s in config.quantization_config['llm_int8_skip_modules']]
        model=AutoModelForImageTextToText.from_pretrained(base,config=config,dtype=torch.bfloat16,attn_implementation='sdpa',local_files_only=True,device_map=device).eval()
        torch.cuda.empty_cache()
        free,total=torch.cuda.mem_get_info()
        mode=os.getenv('MIDAD_OCR_COMPUTE','auto')
        self.merged=mode=='merged' or mode=='auto' and total>=5.8*1024**3 and free>=3*1024**3
        if self.merged:
            model.dequantize()
            torch.cuda.empty_cache()
        model=PeftModel.from_pretrained(model,adapter,local_files_only=True,key_mapping={r'^model\.layers\.':'model.language_model.layers.',r'^visual\.':'model.visual.'}).eval()
        if self.merged:
            model=model.merge_and_unload(safe_merge=True).eval()
            torch.cuda.empty_cache()
        self.model=model
        self.processor=Qwen2VLProcessor.from_pretrained(adapter,local_files_only=True)
        self.processor.image_processor.size={'shortest_edge':1003520 if self.merged else 65536,'longest_edge':1003520 if self.merged else 1605632}

    def recognize(self,image,stop=None):
        if not available(self.provider):
            raise RuntimeError('Arabic vision OCR is not installed. Run tools/setup-ocr.ps1. Fast Tesseract OCR remains available explicitly.')
        import torch
        from transformers import StoppingCriteria,StoppingCriteriaList
        start=time.monotonic()
        with self.lock,model_memory.use(self,self.unload):
            device=os.getenv('MIDAD_OCR_DEVICE') or ('cuda' if torch.cuda.is_available() else 'cpu')
            if self.model is None:
                self.load(device)
            rgb=image.convert('RGB')
            try:
                # Enforce a physical pixel bound, including across processor versions.
                limit=1003520 if self.merged else 1605632
                if rgb.width*rgb.height>limit:
                    factor=(limit/(rgb.width*rgb.height))**.5
                    from PIL import Image
                    rgb.thumbnail((max(1,int(rgb.width*factor)),max(1,int(rgb.height*factor))),Image.Resampling.LANCZOS)
                prompt='OCR:' if self.provider=='paddle' else 'Below is the image of one page of a document, as well as some raw textual content that was previously extracted for it. Just return the plain text representation of this document as if you were reading it naturally. Do not hallucinate.'
                messages=[{'role':'user','content':[{'type':'image','image':rgb},{'type':'text','text':prompt}]}]
                inputs=self.processor.apply_chat_template(messages,add_generation_prompt=True,tokenize=True,return_dict=True,return_tensors='pt').to(device)
                prompt_length=inputs['input_ids'].shape[-1]
                class StopRepetition(StoppingCriteria):
                    def __call__(self,input_ids,scores,**kwargs):
                        if stop is not None and stop.is_set():
                            return True
                        generated=input_ids.shape[-1]-prompt_length
                        if generated<64 or generated%8:
                            return False
                        tail=input_ids[0,-min(128,generated):].tolist()
                        return any(len(tail)>=span*4 and tail[-span:]*4==tail[-span*4:] for span in (4,8,16,32))
                with torch.inference_mode():
                    output=self.model.generate(**inputs,max_new_tokens=4096,do_sample=False,use_cache=True,max_time=180,stopping_criteria=StoppingCriteriaList([StopRepetition()]))
                tokens=output[0][prompt_length:]
                eos=self.model.generation_config.eos_token_id
                eos=[eos] if isinstance(eos,int) else eos or []
                if not len(tokens) or int(tokens[-1]) not in eos:
                    raise RuntimeError('Vision OCR stopped before completing this page (length, timeout or repetition). Previous text was kept. Retry the page or correct it manually.')
                return self.processor.decode(tokens,skip_special_tokens=True).strip(),None,round(time.monotonic()-start,2)
            finally:
                rgb.close()


vision_ocr=VisionOCR()
fast_vision_ocr=VisionOCR('paddle')
