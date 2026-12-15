"""Compare CTC decoding and baseline ordering, using only public samples."""
import sys,json,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import torch,numpy as np
torch.set_num_threads(4)
from easyocr import Reader
from PIL import Image
from voice_service.cpu_ocr import reading_order
from tools.score_ocr import normalize,distance
engine=Reader(['ar','en'],gpu=False,model_storage_directory=str(ROOT/'.tools/models/EasyOCR'),download_enabled=False,verbose=False)
historical=json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'))['reference'];results=[]
for sample,path,reference in [('historical',ROOT/'.tools/ocr-reference-crop.png',historical),('controlled-modern',ROOT/'.tools/ocr-modern-arabic.png','\n'.join(historical.splitlines()[:5]))]:
    began=time.monotonic();lines=engine.readtext(np.asarray(Image.open(path).convert('RGB')),detail=1,paragraph=False,decoder='greedy',workers=0,batch_size=1)
    text='\n'.join(reading_order(lines));a,b=normalize(reference),normalize(text)
    record=dict(sample=sample,engine='EasyOCR Arabic greedy + RTL row ordering',text=text,seconds=round(time.monotonic()-began,2),CER=distance(a,b)/len(a),WER=distance(a.split(),b.split())/len(a.split()))
    results.append(record);print(json.dumps({k:v for k,v in record.items() if k!='text'}),flush=True)
(ROOT/'artifacts/easyocr-decoding-comparison.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
