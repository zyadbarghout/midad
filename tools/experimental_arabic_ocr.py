"""Pinned Arabic GLM OCR. No source text or model-written corrections are supplied."""
import os,threading,time
from pathlib import Path
from voice_service.vision_ocr import ready
from voice_service.gpu_resources import model_memory

ROOT=Path(__file__).resolve().parents[1]
MODEL_ID='sherif1313/Arabic-GLM-OCR-v2'
REVISION='8c77ea85ff2b3ee29d5fb867ab2397e4418cf491'
def available():return ready('Arabic-GLM-OCR-v2',MODEL_ID,REVISION,'model.safetensors')

class ArabicOCR:
    model_id=MODEL_ID
    revision=REVISION
    provider='glm'
    def __init__(self):self.model=None;self.processor=None;self.lock=threading.Lock()
    def unload(self):self.model=None
    def recognize(self,image,stop=None,progress=None):
        if not available():raise RuntimeError('Install the Arabic OCR model with tools/setup-ocr.ps1 -Model glm.')
        import torch
        from transformers import AutoProcessor,AutoModelForImageTextToText,StoppingCriteria,StoppingCriteriaList
        began=time.monotonic()
        with self.lock,model_memory.use(self,self.unload):
            device=os.getenv('MIDAD_OCR_DEVICE') or ('cuda' if torch.cuda.is_available() else 'cpu')
            if self.model is None:
                folder=str(ROOT/'.tools/models/Arabic-GLM-OCR-v2')
                self.model=AutoModelForImageTextToText.from_pretrained(folder,dtype=torch.float16 if device.startswith('cuda') else torch.float32,attn_implementation='sdpa',local_files_only=True).to(device).eval()
                self.processor=AutoProcessor.from_pretrained(folder,local_files_only=True)
            rgb=image.convert('RGB')
            try:
                limit=1800000
                if rgb.width*rgb.height>limit:
                    from PIL import Image
                    scale=(limit/(rgb.width*rgb.height))**.5;rgb.thumbnail((int(rgb.width*scale),int(rgb.height*scale)),Image.Resampling.LANCZOS)
                messages=[{'role':'user','content':[{'type':'image','image':rgb},{'type':'text','text':'Text Recognition:'}]}]
                inputs=self.processor.apply_chat_template(messages,tokenize=True,add_generation_prompt=True,return_dict=True,return_tensors='pt',enable_thinking=False).to(device)
                prompt_length=inputs['input_ids'].shape[-1]
                class Stop(StoppingCriteria):
                    def __call__(self,input_ids,scores,**kwargs):
                        if stop is not None and stop.is_set():return True
                        size=input_ids.shape[-1]-prompt_length
                        if size<96 or size%8:return False
                        tail=input_ids[0,-128:].tolist()
                        return any(tail[-n:]*4==tail[-4*n:] for n in (4,8,16,32))
                with torch.inference_mode():
                    output=self.model.generate(**inputs,max_new_tokens=4096,max_time=180,do_sample=False,repetition_penalty=1.05,use_cache=True,stopping_criteria=StoppingCriteriaList([Stop()]))
                tokens=output[0][prompt_length:];eos=self.model.generation_config.eos_token_id;eos=[eos] if isinstance(eos,int) else eos or []
                self.last_result={'text':self.processor.decode(tokens,skip_special_tokens=True).strip(),'tokens':len(tokens),'seconds':round(time.monotonic()-began,2),'end':int(tokens[-1]) if len(tokens) else None,'eos':eos}
                if not len(tokens) or int(tokens[-1]) not in eos:raise RuntimeError('Arabic OCR did not complete this page (paused, timeout, length or repetition). Previous text was retained.')
                return self.processor.decode(tokens,skip_special_tokens=True).strip(),None,round(time.monotonic()-began,2)
            finally:rgb.close()

arabic_ocr=ArabicOCR()
