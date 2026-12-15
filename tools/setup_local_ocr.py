"""Explicit setup only: fetch public model weights; never opens account data."""
import hashlib,json
from pathlib import Path
from rapidocr import RapidOCR,LangRec,ModelType,OCRVersion
from easyocr import Reader
ROOT=Path(__file__).resolve().parents[1];models=ROOT/'.tools/models'
RapidOCR(params={'Rec.lang_type':LangRec.ARABIC,'Rec.model_type':ModelType.MOBILE,'Rec.ocr_version':OCRVersion.PPOCRV5,'Det.model_type':ModelType.MOBILE,'Det.ocr_version':OCRVersion.PPOCRV5,'Global.model_root_dir':str(models/'RapidOCR'),'Global.use_cls':False})
Reader(['ar','en'],gpu=False,model_storage_directory=str(models/'EasyOCR'),verbose=False)
paths=[*(models/'RapidOCR').glob('*.onnx'),*(models/'EasyOCR').glob('*.pth')]
(models/'cpu-ocr-manifest.json').write_text(json.dumps({'models':[{'file':str(p.relative_to(models)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in paths]},indent=2),encoding='utf-8')
print('Local models are installed and their hashes recorded. No document text was sent.')
