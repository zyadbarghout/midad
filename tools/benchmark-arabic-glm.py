"""Held-out reference scoring and full-page output, with no reference in inference."""
import sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from PIL import Image
from tools.experimental_arabic_ocr import arabic_ocr
from tools.score_ocr import normalize,distance
results=[]
for filename in ['ocr-reference-crop.png','ocr-page-15.png']:
    image=Image.open(ROOT/'.tools'/filename)
    try:text,_,seconds=arabic_ocr.recognize(image)
    except RuntimeError:
        (ROOT/'artifacts/arabic-glm-incomplete.json').write_text(json.dumps(arabic_ocr.last_result,ensure_ascii=False,indent=2),encoding='utf-8');raise
    finally:image.close()
    result={'image':filename,'model':arabic_ocr.model_id,'revision':arabic_ocr.revision,'text':text,'seconds':seconds}
    if 'crop' in filename:
        expected=normalize(json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'))['reference']);actual=normalize(text)
        result.update(character_error_rate=distance(expected,actual)/len(expected),word_error_rate=distance(expected.split(),actual.split())/len(expected.split()))
    results.append(result);(ROOT/'artifacts/arabic-glm-benchmark.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:v for k,v in result.items() if k!='text'}),flush=True)
