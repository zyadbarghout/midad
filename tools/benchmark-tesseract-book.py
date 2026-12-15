"""Compare segmentation and thresholding on a modern Arabic religious book crop."""
import sys,json,time,os,subprocess,urllib.request,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from tools.score_ocr import normalize,distance
binary=ROOT/'.tools/tesseract/tesseract.exe';model=ROOT/'.tools/tesseract/tessdata/Arabic.traineddata'
if not model.exists():urllib.request.urlretrieve('https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/main/script/Arabic.traineddata',model)
print('Arabic script model SHA256',hashlib.sha256(model.read_bytes()).hexdigest(),flush=True)
ref=json.loads((ROOT/'tests/nawawi_ocr_reference.json').read_text(encoding='utf-8'))['reference'];results=[]
for language in ['ara','Arabic']:
    for psm in [3,4,6]:
        for threshold in [0,2]:
            began=time.monotonic();run=subprocess.run([str(binary),str(ROOT/'.tools/nawawi-reference-crop.png'),'stdout','-l',language,'--oem','1','--psm',str(psm),'-c',f'thresholding_method={threshold}'],capture_output=True,timeout=90,env=dict(os.environ,OMP_THREAD_LIMIT='2'),creationflags=0x08000000)
            text=run.stdout.decode('utf-8');a,b=normalize(ref),normalize(text)
            r=dict(language=language,psm=psm,threshold=threshold,text=text,seconds=round(time.monotonic()-began,2),CER=distance(a,b)/len(a),WER=distance(a.split(),b.split())/len(a.split()))
            results.append(r);print(json.dumps({k:v for k,v in r.items() if k!='text'}),flush=True)
(ROOT/'artifacts/tesseract-nawawi-profiles.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
