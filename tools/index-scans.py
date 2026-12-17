"""Build approximate study references for independently paginated, external PDFs.

Input files are private build inputs. Ship only resource descriptors and page
numbers, never archived PDF images or uncorrected OCR output.
"""
import json,re,sys,hashlib,unicodedata
from pathlib import Path
import pypdfium2 as pdfium
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
ROOT=Path(__file__).resolve().parents[1]
ROOM=ROOT/'reading-room'
CACHE=ROOT/'.tools/print-source'
def load(p):return json.loads(p.read_text('utf8'))

def normalize(s):
    letters=''.join(c for c in unicodedata.normalize('NFKD',s) if not unicodedata.combining(c))
    return ' '.join(re.findall(r'[ء-غف-ي]+',letters.translate(str.maketrans('ىیكةھؤئ','ييکههوي'))))

def map_text(scans,pages):
    studies=[normalize(p['text']) for p in pages]
    texts=[normalize(s) for s in scans]
    # Ignore run-in footers and publisher boilerplate by matching across a
    # vocabulary learned from the book, retaining short Arabic subwords.
    model=TfidfVectorizer(analyzer='char',ngram_range=(4,5),sublinear_tf=True,dtype=np.float32,max_features=85000)
    study=model.fit_transform(studies)
    matrix=(model.transform(texts)@study.T).toarray()
    best=np.argmax(matrix,axis=1)
    peak=matrix.max(axis=1)
    anchors=[]
    for i,(p,score) in enumerate(zip(best,peak)):
        if len(texts[i])<64 or score<.09:continue
        if score<np.median(matrix[i])*1.9:continue
        window=best[max(0,i-5):i+6][peak[max(0,i-5):i+6]>.09]
        if len(window)>=3 and abs(p-np.median(window))>max(3,len(studies)*.018):continue
        if len(window)<3 and score<.16:continue
        anchors.append([i+1,int(p+1)])
    return anchors,round(float(np.median(peak)),3),int(np.argmax(matrix[:,0]))+1

def index(k,source):
    pdf=CACHE/(k+'_ocr.pdf')
    if hashlib.sha256(pdf.read_bytes()).hexdigest()!=source['sha256']:raise ValueError('Wrong file '+k)
    with pdfium.PdfDocument(pdf) as doc:
        scans=[]
        for i in range(len(doc)):
            page=doc[i];txt=page.get_textpage()
            scans.append(txt.get_text_range());txt.close();page.close()
    positions=CACHE/(k+'.words')
    if positions.exists():scans=[' '.join(w[0] for w in row) for row in load(positions)]
    pages=load(ROOM/(k+'.json'))
    pairs,score,first=map_text(scans,pages)
    print(k,len(scans),'pages, matches',len(pairs),'median',score,'first',first,pairs[:3],pairs[-2:],flush=True)
    (CACHE/(k+'.index')).write_text(json.dumps({**source,'count':len(scans),'pairs':pairs,'score':score,'first':first},ensure_ascii=False),'utf8')

if __name__=='__main__':
    for source in sorted(CACHE.glob('*.source')):
        k=source.stem
        if sys.argv[1:] and k not in sys.argv[1:]:continue
        path=CACHE/(k+'.index')
        data=load(source)
        if path.exists() and load(path)['sha256']==data['sha256'] and not (CACHE/(k+'.words')).exists():continue
        try:index(k,data)
        except Exception as e:print(k,str(e)[:150],flush=True)