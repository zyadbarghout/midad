"""Independent local OCR, with batched CUDA recognition and shared GPU eviction."""
from pathlib import Path
import importlib.util
import os
import threading
import time
from contextlib import nullcontext
from difflib import SequenceMatcher
from .book_search import normalize
from .gpu_resources import model_memory

ROOT=Path(__file__).resolve().parents[1]
LOCK=threading.Lock()
MODELS=ROOT/'.tools/models'
_engines={}
CONSENSUS_MODEL='Tesseract + Paddle agreement'
CONSENSUS_REVISION='cpu-agreement-v1'
SPECS={'paddle-cpu':{'name':'Paddle PP-OCRv5 Arabic · CPU','model':'Paddle PP-OCRv5 Arabic','revision':'rapidocr-3.10.0-ppocrv5'},'easyocr':{'name':'EasyOCR Arabic + English · CPU','model':'EasyOCR Arabic','revision':'1.7.2-arabic-g1-rtl-greedy-v2'}}
SPECS['easyocr-gpu']={'name':'EasyOCR Arabic + English · CUDA GPU','model':'EasyOCR Arabic CUDA','revision':'1.7.2-arabic-g1-rtl-batched-v1'}
_gpu_owner=object()

def gpu_device():
    import torch
    configured=os.getenv('MIDAD_OCR_DEVICE','auto')
    if configured=='cpu' or not torch.cuda.is_available():return None
    return configured if configured.startswith('cuda') else 'cuda'

def release_gpu():
    _engines.pop('easyocr-gpu',None)

def automatic_engine():
    if os.getenv('MIDAD_OCR_CPU_PREFLIGHT','0')=='1':return None
    if os.getenv('MIDAD_OCR_DEVICE')=='cpu':return 'easyocr' if available('easyocr') else None
    if available('easyocr-gpu'):return 'easyocr-gpu'
    if available('easyocr'):return 'easyocr'
    return None

def reading_order(results,rtl=True):
    """Join detector fragments on the same baseline before ordering Arabic right to left."""
    fragments=[]
    for box,text,score in results:
        xs=[float(p[0]) for p in box];ys=[float(p[1]) for p in box]
        fragments.append({'x':min(xs),'top':min(ys),'bottom':max(ys),'text':text,'score':score})
    rows=[]
    for fragment in sorted(fragments,key=lambda f:(f['top'],f['x'])):
        candidates=[row for row in rows if min(row['bottom'],fragment['bottom'])-max(row['top'],fragment['top'])>=.5*min(row['bottom']-row['top'],fragment['bottom']-fragment['top'])]
        if candidates:
            row=min(candidates,key=lambda row:abs(row['top']-fragment['top']));row['parts'].append(fragment);row['top']=min(row['top'],fragment['top']);row['bottom']=max(row['bottom'],fragment['bottom'])
        else:rows.append({'top':fragment['top'],'bottom':fragment['bottom'],'parts':[fragment]})
    return [' '.join(f['text'] for f in sorted(row['parts'],key=lambda f:f['x'],reverse=rtl)) for row in sorted(rows,key=lambda row:row['top'])]

def available(engine):
    if engine=='easyocr-gpu':return available('easyocr') and gpu_device() is not None
    if engine=='paddle-cpu':
        return importlib.util.find_spec('rapidocr') is not None and all((MODELS/'RapidOCR'/name).is_file() for name in ['ch_PP-OCRv5_det_mobile.onnx','arabic_PP-OCRv5_rec_mobile.onnx'])
    if engine=='easyocr':return importlib.util.find_spec('easyocr') is not None and all((MODELS/'EasyOCR'/name).is_file() for name in ['craft_mlt_25k.pth','arabic.pth'])
    return False

def agree(first,second):
    """Conservative fast path; disagreement falls back to vision, never rewrites text."""
    text_a,confidence_a=first;text_b,confidence_b=second
    if confidence_a is None or confidence_b is None or min(confidence_a,confidence_b)<85:return False
    a=normalize(text_a).split();b=normalize(text_b).split()
    if min(len(a),len(b))<6:return False
    length_a=sum(map(len,a));length_b=sum(map(len,b))
    if min(length_a,length_b)/max(length_a,length_b)<.85:return False
    return SequenceMatcher(None,a,b,autojunk=False).ratio()>=.9

def recognize(image,engine,language='ara+eng',stop=None,*,layout=None):
    if engine not in SPECS or not available(engine):raise RuntimeError('This local OCR engine is not installed. Run tools/setup-local-ocr.ps1, then retry.')
    if engine=='paddle-cpu' and language=='eng':raise RuntimeError('The installed Paddle CPU model recognizes Arabic. Select Tesseract or EasyOCR for English books.')
    # Acquire the shared lock first, matching all other model users.
    with (model_memory.use(_gpu_owner,release_gpu) if engine=='easyocr-gpu' else nullcontext()),LOCK:
        if stop and stop.is_set():raise RuntimeError('OCR paused.')
        import numpy as np
        if engine not in _engines:
            if engine=='paddle-cpu':
                from rapidocr import RapidOCR,LangRec,ModelType,OCRVersion
                _engines[engine]=RapidOCR(params={'Rec.lang_type':LangRec.ARABIC,'Rec.model_type':ModelType.MOBILE,'Rec.ocr_version':OCRVersion.PPOCRV5,'Rec.model_path':str(MODELS/'RapidOCR/arabic_PP-OCRv5_rec_mobile.onnx'),'Det.model_type':ModelType.MOBILE,'Det.ocr_version':OCRVersion.PPOCRV5,'Det.model_path':str(MODELS/'RapidOCR/ch_PP-OCRv5_det_mobile.onnx'),'Det.limit_side_len':1280,'Det.limit_type':'max','Global.use_cls':False,'Global.text_score':0.1,'EngineConfig.onnxruntime.intra_op_num_threads':4,'EngineConfig.onnxruntime.inter_op_num_threads':2})
            else:
                import torch
                from easyocr import Reader
                torch.set_num_threads(4)
                _engines[engine]=Reader(['ar','en'],gpu=gpu_device() if engine=='easyocr-gpu' else False,model_storage_directory=str(MODELS/'EasyOCR'),download_enabled=False,verbose=False)
        if engine=='paddle-cpu':
            result=_engines[engine](np.asarray(image.convert('RGB')))
            lines=list(result.txts or []);scores=list(result.scores or [])
        else:
            batch=max(1,min(32,int(os.getenv('MIDAD_OCR_BATCH_SIZE','8')))) if engine=='easyocr-gpu' else 1
            try:
                result=_engines[engine].readtext(np.asarray(image.convert('RGB')),detail=1,paragraph=False,decoder='greedy',workers=0,batch_size=batch)
            except Exception as error:
                import torch
                if engine!='easyocr-gpu' or not isinstance(error,torch.cuda.OutOfMemoryError):raise
                torch.cuda.empty_cache()
                result=_engines[engine].readtext(np.asarray(image.convert('RGB')),detail=1,paragraph=False,decoder='greedy',workers=0,batch_size=1,canvas_size=1920)
            ordered=reading_order(result,rtl=language!='eng')
            lines=[r[1] for r in result];scores=[r[2] for r in result]
        if stop and stop.is_set():raise RuntimeError('OCR paused.')
        if layout is not None:
            from .text_layout import detector_spans
            boxes = list(zip(result.boxes, lines, scores)) if engine=='paddle-cpu' else result
            layout.extend(detector_spans(boxes,image.width,image.height,rtl=language!='eng'))
        confidence=round(sum(float(s)*len(line) for line,s in zip(lines,scores))/sum(len(line) for line in lines)*100,1) if lines and sum(map(len,lines)) else None
        return '\n'.join(lines if engine=='paddle-cpu' else ordered),confidence
