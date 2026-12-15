"""Measure region OCR against the held-out reference; never feed reference text to it."""
import sys,json,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from voice_service.layout_ocr import layout_ocr,text_regions
from tools.score_ocr import normalize,distance
from PIL import Image
image=Image.open(ROOT/'.tools/ocr-reference-crop.png')
print('Regions:',text_regions(image),flush=True)
text,_,seconds=layout_ocr.recognize(image,progress=lambda a,b:print(f'Region {a}/{b}',flush=True))
reference=json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'));expected=normalize(reference['reference']);actual=normalize(text)
result={'model':layout_ocr.model_id,'revision':layout_ocr.revision,'text':text,'seconds':seconds,'character_error_rate':distance(expected,actual)/len(expected),'word_error_rate':distance(expected.split(),actual.split())/len(expected.split()),'sample':'Held-out body crop, Al-Ajurrumiyyah PDF page 15'}
(ROOT/'artifacts/region-ocr-benchmark.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in result.items() if k!='text'}),flush=True)
