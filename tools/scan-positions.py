"""Rebuild word geometry for print PDFs whose original text layer is unusable."""
import concurrent.futures as cf
import csv,io,json,os,subprocess,sys,shutil
from pathlib import Path
import pypdfium2 as pdfium
ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'.tools/print-source'
binary=os.getenv('MIDAD_TESSERACT') or shutil.which('tesseract') or ROOT/'.tools/tesseract/tesseract.exe'

def page(task):
    name,index=task
    output=CACHE/f'{name}-words-{index}.json'
    if output.exists():return
    with pdfium.PdfDocument(CACHE/(name+'_ocr.pdf')) as doc:
        leaf=doc[index]
        im=leaf.render(scale=1220/leaf.get_width(),grayscale=True).to_pil()
        data=io.BytesIO()
        im.save(data,'PNG')
        w,h=im.size
    result=subprocess.run([binary,'stdin','stdout','-l','ara','--psm','3','tsv'],input=data.getvalue(),
        capture_output=True,env={**os.environ,'OMP_THREAD_LIMIT':'1'},timeout=90,check=True)
    words=[]
    for row in csv.DictReader(io.StringIO(result.stdout.decode('utf8')),delimiter='\t',quoting=csv.QUOTE_NONE):
        if row.get('text') and float(row['conf'])>=15:
            bounds=[round(int(row[k])*10000/s) for k,s in zip(('left','top','width','height'),(w,h,w,h))]
            words.append([row['text'],*bounds])
    output.write_text(json.dumps(words,ensure_ascii=False),'utf8')

if __name__=='__main__':
    preview='--preview' in sys.argv
    scans=json.loads((ROOT/'reading-room/scans.json').read_text('utf8'))
    names=[k for k in scans if not (CACHE/(k+'.words')).exists()] if preview else sys.argv[1:]
    for name in names:
        with pdfium.PdfDocument(CACHE/(name+'_ocr.pdf')) as doc:count=len(doc)
        first=scans[name]['start']-1 if preview else 0
        if preview:count=min(count,first+8)
        with cf.ProcessPoolExecutor(3) as pool:
            for i,_ in enumerate(pool.map(page,[(name,i) for i in range(first,count)])):
                if not i%20:print(name,i,count,flush=True)
        words=[[]]*first+[json.loads((CACHE/f'{name}-words-{i}.json').read_text('utf8')) for i in range(first,count)]
        (CACHE/(name+('.preview' if preview else '.words'))).write_text(json.dumps(words,ensure_ascii=False,separators=(',',':')),'utf8')