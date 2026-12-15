"""Compare current CPU engines on an actual public modern Arabic book page."""
import json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import pypdfium2 as pdfium
from voice_service.legacy_ocr import recognize
from voice_service.cpu_ocr import recognize as cpu_recognize,agree
from tools.score_ocr import normalize,distance
reference=json.loads((ROOT/'tests/nawawi_ocr_reference.json').read_text(encoding='utf-8'))
with pdfium.PdfDocument(str(ROOT/'.midad-data/collection/originals'/(reference['document']+'.pdf'))) as pdf:
    page=pdf[reference['pdfPage']-1];bitmap=page.render(scale=300/72)
    image=bitmap.to_pil().convert('RGB');bitmap.close();page.close()
box=reference['region'];crop=image.crop((round(box[0]*image.width),round(box[1]*image.height),round(box[2]*image.width),round(box[3]*image.height)))
crop.save(ROOT/'.tools/nawawi-reference-crop.png');results=[];readings={}
for engine in ['tesseract','paddle-cpu','easyocr']:
    began=time.monotonic();text,confidence=recognize(crop,'ara') if engine=='tesseract' else cpu_recognize(crop,engine,'ara')
    readings[engine]=(text,confidence);a,b=normalize(reference['reference']),normalize(text)
    result=dict(engine=engine,sample='Nawawi 40 PDF page 6 body crop',text=text,confidence=confidence,seconds=round(time.monotonic()-began,2),CER=distance(a,b)/len(a),WER=distance(a.split(),b.split())/len(a.split()))
    results.append(result);print(json.dumps({k:v for k,v in result.items() if k!='text'}),flush=True)
print('Automatic CPU agreement:',agree(readings['tesseract'],readings['paddle-cpu']),flush=True)
(ROOT/'artifacts/nawawi-ocr-comparison.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
