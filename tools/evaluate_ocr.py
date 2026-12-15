"""Run real local vision inference on supplied page images (no reference text)."""
import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def main():
    import torch
    from PIL import Image
    from transformers import AutoProcessor, AutoModelForImageTextToText, AutoConfig
    parser = argparse.ArgumentParser()
    parser.add_argument('images', nargs='+')
    parser.add_argument('--model',choices=['paddle','qwen','qari'],default='paddle')
    parser.add_argument('--pixels',type=int)
    parser.add_argument('--dequantize',action='store_true')
    parser.add_argument('--merge-quantized',action='store_true')
    args = parser.parse_args()
    model_path = str(ROOT / '.tools/models' / {'paddle':'PaddleOCR-VL-1.6','qwen':'Arabic-Qwen3.5-OCR-v4','qari':'Qari-base-4bit'}[args.model])
    start = time.monotonic()
    config=AutoConfig.from_pretrained(model_path,local_files_only=True)
    if args.model=='qari':
        config.quantization_config['llm_int8_skip_modules']=[s.replace('model.layers.','model.language_model.layers.') if s.startswith('model.layers.') else 'model.'+s if s.startswith('visual.') else s for s in config.quantization_config['llm_int8_skip_modules']]
    model = AutoModelForImageTextToText.from_pretrained(model_path, config=config,dtype=torch.bfloat16, attn_implementation='sdpa', local_files_only=True,device_map='cuda').eval()
    if args.dequantize:
        model.dequantize()
        torch.cuda.empty_cache()
    if args.model=='qari':
        from peft import PeftModel
        from transformers import Qwen2VLProcessor
        model=PeftModel.from_pretrained(model,str(ROOT/'.tools/models/Qari-OCR'),local_files_only=True,key_mapping={r'^model\.layers\.':'model.language_model.layers.',r'^visual\.':'model.visual.'}).eval()
        if args.dequantize or args.merge_quantized:
            model=model.merge_and_unload(safe_merge=True).eval()
            torch.cuda.empty_cache()
        processor=Qwen2VLProcessor.from_pretrained(str(ROOT/'.tools/models/Qari-OCR'),local_files_only=True)
        processor.image_processor.size['longest_edge']=1605632
    else:
        processor = AutoProcessor.from_pretrained(model_path, local_files_only=True)
    if args.model=='qwen':
        processor.image_processor.size['longest_edge'] = 1605632
    if args.pixels:
        processor.image_processor.size={'shortest_edge':args.pixels,'longest_edge':args.pixels}
    print('Loaded in', time.monotonic() - start, flush=True)
    for name in args.images:
        image = Image.open(name).convert('RGB')
        prompt = 'OCR:' if args.model=='paddle' else 'اقرأ النص في هذه الصورة كاملاً من البداية إلى النهاية.'
        if args.model=='qari':prompt='Below is the image of one page of a document, as well as some raw textual content that was previously extracted for it. Just return the plain text representation of this document as if you were reading it naturally. Do not hallucinate.'
        messages = [{'role': 'user', 'content': [{'type': 'image', 'image': image}, {'type': 'text', 'text': prompt}]}]
        inputs = processor.apply_chat_template(messages, add_generation_prompt=True, tokenize=True, return_dict=True, return_tensors='pt', enable_thinking=False).to(model.device)
        start = time.monotonic()
        with torch.inference_mode():
            outputs = model.generate(**inputs, max_new_tokens=2400, do_sample=False, use_cache=True, max_time=180)
        result = processor.decode(outputs[0][inputs['input_ids'].shape[-1]:], skip_special_tokens=True)
        suffix={'paddle':'vision','qwen':'qwen','qari':'qari'}[args.model]+(f'-{args.pixels}' if args.pixels else '')+('-bf16' if args.dequantize else '')+('-merged' if args.merge_quantized else '')
        target = Path(name).with_suffix('.'+suffix+'.json')
        eos = model.generation_config.eos_token_id
        eos = [eos] if isinstance(eos,int) else eos or []
        target.write_text(json.dumps({'text': result, 'seconds': time.monotonic()-start, 'tokens': outputs.shape[-1]-inputs['input_ids'].shape[-1], 'completed': int(outputs[0][-1]) in eos, 'model':model_path,'peak_vram_mb': torch.cuda.max_memory_allocated()/1024**2}, ensure_ascii=False, indent=2), encoding='utf-8')
        print(target, time.monotonic()-start, flush=True)


if __name__ == '__main__':
    main()
