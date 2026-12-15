"""Compare CPU/CUDA speed and CER/WER on the existing held-out public crops."""
import json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from PIL import Image
from voice_service import cpu_ocr
from tools.score_ocr import normalize,distance

results=[]
for filename,reference in [('nawawi-reference-crop.png','nawawi_ocr_reference.json'),('ocr-reference-crop.png','ocr_reference.json')]:
    path=ROOT/'.tools'/filename
    if not path.exists():raise SystemExit(f'Missing public evaluation crop: {path}. See OCR_REVIEW.md for preparation.')
    with Image.open(path) as original:image=original.convert('RGB')
    expected=normalize(json.loads((ROOT/'tests'/reference).read_text(encoding='utf-8'))['reference'])
    for engine in ['easyocr','easyocr-gpu']:
        if not cpu_ocr.available(engine):continue
        for run in [1,2]:
            started=time.monotonic();text,confidence=cpu_ocr.recognize(image,engine);actual=normalize(text)
            row={'sample':reference,'engine':engine,'run':run,'seconds':round(time.monotonic()-started,3),'CER':round(distance(expected,actual)/len(expected),4),'WER':round(distance(expected.split(),actual.split())/len(expected.split()),4),'confidence':confidence,'text':text}
            results.append(row);print(json.dumps({k:v for k,v in row.items() if k!='text'}),flush=True)
    image.close()
output=ROOT/'artifacts/ocr-device-audit.json';output.parent.mkdir(exist_ok=True);output.write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
