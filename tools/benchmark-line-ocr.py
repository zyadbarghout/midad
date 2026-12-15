"""Evaluate an Arabic line recognizer on the held-out crop and full scanned pages."""
import sys,json,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from rapidocr import RapidOCR,LangRec,ModelType,OCRVersion
from tools.score_ocr import normalize,distance
from PIL import Image
engine=RapidOCR(params={'Rec.lang_type':LangRec.ARABIC,'Rec.model_type':ModelType.MOBILE,'Rec.ocr_version':OCRVersion.PPOCRV5,'Det.model_type':ModelType.MOBILE,'Det.ocr_version':OCRVersion.PPOCRV5,'Global.model_root_dir':str(ROOT/'.tools/models/RapidOCR'),'Global.text_score':0.2,'Global.return_word_box':True,'EngineConfig.onnxruntime.intra_op_num_threads':4,'EngineConfig.onnxruntime.inter_op_num_threads':2})
paths=[ROOT/'.tools/ocr-reference-crop.png',ROOT/'.tools/ocr-page-15.png']
results=[]
for path in paths:
    began=time.monotonic();output=engine(str(path));text='\n'.join(output.txts or [])
    record={'image':path.name,'text':text,'seconds':time.monotonic()-began,'lines':len(output.txts or [])}
    if 'crop' in path.name:
        expected=normalize(json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'))['reference']);actual=normalize(text)
        record.update(character_error_rate=distance(expected,actual)/len(expected),word_error_rate=distance(expected.split(),actual.split())/len(expected.split()))
    results.append(record);print(json.dumps({k:v for k,v in record.items() if k!='text'}),flush=True)
(ROOT/'artifacts/line-ocr-benchmark.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
