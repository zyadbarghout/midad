"""Package public Archive resource links and conservative reading cross-references."""
import json,re,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ROOM=ROOT/'reading-room'
CACHE=ROOT/'.tools/print-source'
def load(p):return json.loads(p.read_text('utf8'))

def build():
    scans={}
    starts={'muwatta':5,'riyad':27,'arbain':37,'adab':13,'adab-fatwa':13,
            'ahl-quran':31,'akhlaq':12,'bidaya-hidaya':16,'bulugh':46,'bustan':19,
            'ibn-hisham':71,'munqidh':46,'nukhba':2,'prophets-kathir':13,'quduri':11,
            'shamail':28,'tahawiyya':4,'tibyan':19,'umdat-ahkam':3,'waraqat':2,
            'bidayat-mujtahid':27,'usul-tafsir':92,'umdat-fiqh':13,'alfiyya':6}
    for b in load(ROOM/'collection.json'):
        k=b['id'];d=load(CACHE/(k+'.index'))
        if not re.fullmatch(r'[A-Za-z0-9._-]+',d['id']) or not d['url'].startswith('https://archive.org/cors/'+d['id']+'/'):
            raise ValueError(k)
        if hashlib.sha256((CACHE/(k+'_ocr.pdf')).read_bytes()).hexdigest()!=d['sha256']:raise ValueError(k+' mismatched file')
        start=starts[k]
        links=[0]*d['count']
        # A nearby run of ordered matches is stronger than an isolated hit in
        # an introduction, an index or a bibliography. Leave uncertain links empty.
        for i,(p,s) in enumerate(d['pairs']):
            if p<start:continue
            local=[y for x,y in d['pairs'][max(0,i-4):i+5] if abs(x-p)<=5 and x!=p and abs(s-y)<=4]
            if len(local)>=2:links[p-1]=s
        links[start-1]=1
        data={j:d[j] for j in ['file','id','url','sha256','bytes','count']}
        data.update(start=start,study=links)
        words=CACHE/(k+'.words')
        if not words.exists():words=CACHE/(k+'.preview')
        if words.exists():
            dest=ROOM/'positions';dest.mkdir(exist_ok=True)
            data['positions']='positions/'+k+'.json'
            layers=load(words)
            if k=='muwatta':
                # Reviewed main text on the first lesson, in image coordinates.
                for page,(width,height,bottom,lines) in load(ROOT/'tools/muwatta-corrections.json').items():
                    i=int(page)-1
                    extra=[row for row in layers[i] if row[2]>=bottom*10000/height]
                    layers[i]=[[text,round(x*10000/width),round(y*10000/height),
                                round(w*10000/width),round(h*10000/height)] for text,x,y,w,h in lines]+extra
            (ROOM/data['positions']).write_text(json.dumps(layers,ensure_ascii=False,separators=(',',':')),'utf8')
        scans[k]=data
    (ROOM/'scans.json').write_text(json.dumps(scans,ensure_ascii=False,indent=None),'utf8')
    print(len(scans),'PDFs',sum(v['count'] for v in scans.values()),'scanned leaves',sum(sum(bool(x) for x in s['study']) for s in scans.values()),'links')

if __name__=='__main__':build()
