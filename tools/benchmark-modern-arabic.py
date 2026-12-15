"""Controlled modern-print sample, separate from held-out historical scan scores."""
import json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from PIL import Image,ImageDraw,ImageFont
import arabic_reshaper
from bidi.algorithm import get_display
from voice_service import cpu_ocr
from voice_service.legacy_ocr import recognize
from tools.score_ocr import normalize,distance
reference='\n'.join(json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'))['reference'].splitlines()[:5])
image=Image.new('RGB',(1800,620),'white');draw=ImageDraw.Draw(image);font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',52)
for index,line in enumerate(reference.splitlines()):draw.text((1710,40+index*105),get_display(arabic_reshaper.reshape(line)),font=font,fill='black',anchor='ra')
image.save(ROOT/'.tools/ocr-modern-arabic.png');results=[]
for engine in ['tesseract','paddle-cpu','easyocr']:
    began=time.monotonic();text,confidence=recognize(image,'ara') if engine=='tesseract' else cpu_ocr.recognize(image,engine,'ara')
    a,b=normalize(reference),normalize(text)
    result={'engine':engine,'sample':'controlled modern Arial Arabic (not a scan)','text':text,'confidence':confidence,'seconds':round(time.monotonic()-began,2),'CER':distance(a,b)/len(a),'WER':distance(a.split(),b.split())/len(a.split())}
    results.append(result);print(json.dumps({k:v for k,v in result.items() if k!='text'}),flush=True)
(ROOT/'artifacts/modern-arabic-comparison.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
