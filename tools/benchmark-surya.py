"""Isolated Surya v1 experiment; never changes the app's Transformers installation."""
import os,sys,json,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT));sys.path.insert(0,str(ROOT/'.tools/surya-runtime'))
os.environ.update(TORCH_DEVICE='cpu',RECOGNITION_BATCH_SIZE='2',DETECTOR_BATCH_SIZE='1',MODEL_CACHE_DIR=str(ROOT/'.tools/models/Surya'),HF_HUB_DISABLE_PROGRESS_BARS='1')
import torch
torch.set_num_threads(4)
from PIL import Image
from surya.foundation import FoundationPredictor
from surya.recognition import RecognitionPredictor
from surya.detection import DetectionPredictor
from tools.score_ocr import normalize,distance
began=time.monotonic()
recognizer=RecognitionPredictor(FoundationPredictor());detector=DetectionPredictor()
setup_seconds=round(time.monotonic()-began,2);began=time.monotonic()
result=recognizer([Image.open(ROOT/'.tools/ocr-reference-crop.png').convert('RGB')],det_predictor=detector,math_mode=False)[0]
text='\n'.join(line.text for line in result.text_lines)
reference=json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'))['reference']
a,b=normalize(reference),normalize(text)
record=dict(engine='Surya 0.17.1 CPU',text=text,seconds=round(time.monotonic()-began,2),setup_seconds=setup_seconds,CER=distance(a,b)/len(a),WER=distance(a.split(),b.split())/len(a.split()))
(ROOT/'artifacts/surya-benchmark.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in record.items() if k!='text'}),flush=True)
