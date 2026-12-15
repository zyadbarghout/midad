"""Evaluate EasyOCR locally. Only the public evaluation crop is used."""
import sys,json,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import torch
torch.set_num_threads(4)
from easyocr import Reader
from tools.score_ocr import normalize,distance
engine=Reader(['ar','en'],gpu=False,model_storage_directory=str(ROOT/'.tools/models/EasyOCR'),verbose=False)
began=time.monotonic()
lines=engine.readtext(str(ROOT/'.tools/ocr-reference-crop.png'),detail=1,paragraph=False,decoder='beamsearch',workers=0,batch_size=1)
text='\n'.join(line[1] for line in lines)
reference=json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'))['reference']
a,b=normalize(reference),normalize(text)
result=dict(engine='EasyOCR Arabic 1.7.2 CPU',text=text,seconds=round(time.monotonic()-began,2),lines=len(lines),CER=distance(a,b)/len(a),WER=distance(a.split(),b.split())/len(a.split()))
(ROOT/'artifacts/easyocr-benchmark.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in result.items() if k!='text'}),flush=True)
