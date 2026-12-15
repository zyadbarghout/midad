"""Reproducible CPU comparison; references are only read after inference."""
import json, os, subprocess, sys, tempfile, time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from PIL import Image, ImageOps, ImageFilter, ImageDraw, ImageFont
from tools.score_ocr import normalize, distance

def main():
    crop=Image.open(ROOT/'.tools/ocr-reference-crop.png').convert('RGB')
    samples=[('historical',crop)]
    # A controlled modern-font sample checks that RTL decoding itself works.
    modern='Learning with Midad. Books preserve knowledge. Read, reflect and review.'
    canvas=Image.new('RGB',(1500,210),'white');ImageDraw.Draw(canvas).text((40,65),modern,font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',35),fill='black')
    samples.append(('modern-English',canvas))
    results=[]
    for sample,image in samples:
        for mode in (3,4,6):
            for threshold in (0,2):
                began=time.monotonic()
                with tempfile.TemporaryDirectory() as tmp:
                    source=Path(tmp)/'scan.png';image.save(source)
                    run=subprocess.run([str(ROOT/'.tools/tesseract/tesseract.exe'),str(source),'stdout','-l','ara' if sample=='historical' else 'eng','--oem','1','--psm',str(mode),'-c',f'thresholding_method={threshold}'],capture_output=True,env=dict(os.environ,OMP_THREAD_LIMIT='2'),timeout=90,creationflags=0x08000000)
                results.append(dict(sample=sample,engine='Tesseract best',psm=mode,threshold=threshold,text=run.stdout.decode('utf-8').strip(),seconds=round(time.monotonic()-began,2)))
        if sample=='historical':
            from rapidocr import RapidOCR, LangRec, ModelType, OCRVersion
            engine=RapidOCR(params={'Rec.lang_type':LangRec.ARABIC,'Rec.model_type':ModelType.MOBILE,'Rec.ocr_version':OCRVersion.PPOCRV5,'Det.model_type':ModelType.MOBILE,'Det.ocr_version':OCRVersion.PPOCRV5,'Det.limit_side_len':1280,'Det.limit_type':'max','Global.model_root_dir':str(ROOT/'.tools/models/RapidOCR'),'Global.text_score':0.1,'Global.use_cls':False,'EngineConfig.onnxruntime.intra_op_num_threads':4,'EngineConfig.onnxruntime.inter_op_num_threads':2})
            import numpy as np
            began=time.monotonic();output=engine(np.asarray(image));text='\n'.join(output.txts or [])
            results.append(dict(sample=sample,engine='Paddle PP-OCRv5 Arabic (ONNX)',text=text,seconds=round(time.monotonic()-began,2),lines=len(output.txts or [])))
    references={'historical':json.loads((ROOT/'tests/ocr_reference.json').read_text(encoding='utf-8'))['reference'],'modern-English':modern}
    for item in results:
        a,b=normalize(references[item['sample']]),normalize(item['text'])
        item['CER']=round(distance(a,b)/len(a),4);item['WER']=round(distance(a.split(),b.split())/len(a.split()),4)
        print(json.dumps({k:v for k,v in item.items() if k!='text'}),flush=True)
    (ROOT/'artifacts/local-ocr-comparison.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')

if __name__=='__main__':main()
