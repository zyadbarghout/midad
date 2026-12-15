"""Older multilingual Paddle model comparison, isolated from the production selection."""
import json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from rapidocr import RapidOCR,LangRec,ModelType,OCRVersion
from tools.score_ocr import normalize,distance
engine=RapidOCR(params={'Rec.lang_type':LangRec.ARABIC,'Rec.model_type':ModelType.MOBILE,'Rec.ocr_version':OCRVersion.PPOCRV4,'Det.lang_type':'multi','Det.model_type':ModelType.MOBILE,'Det.ocr_version':OCRVersion.PPOCRV4,'Global.model_root_dir':str(ROOT/'.tools/models/RapidOCR'),'Global.use_cls':False,'Global.text_score':0.1,'EngineConfig.onnxruntime.intra_op_num_threads':4,'EngineConfig.onnxruntime.inter_op_num_threads':2})
results=[]
for sample,reference,path in [('historical','tests/ocr_reference.json','.tools/ocr-reference-crop.png'),('Nawawi PDF','tests/nawawi_ocr_reference.json','.tools/nawawi-reference-crop.png')]:
    began=time.monotonic();output=engine(str(ROOT/path));text='\n'.join(output.txts or [])
    a=normalize(json.loads((ROOT/reference).read_text(encoding='utf-8'))['reference']);b=normalize(text)
    r=dict(sample=sample,engine='Paddle Arabic v4 ONNX',text=text,seconds=round(time.monotonic()-began,2),CER=distance(a,b)/len(a),WER=distance(a.split(),b.split())/len(a.split()))
    results.append(r);print(json.dumps({k:v for k,v in r.items() if k!='text'}),flush=True)
(ROOT/'artifacts/paddle-v4-comparison.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
