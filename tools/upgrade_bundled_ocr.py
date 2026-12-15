"""Resume the bundled book upgrade through the running API, without opening its DB."""
import json
from pathlib import Path
import time
import urllib.request

ROOT=Path(__file__).resolve().parents[1]
BASE='http://127.0.0.1:8000/api/documents/ajurrumiyya-1866'


def read(suffix=''):
    with urllib.request.urlopen(BASE+suffix,timeout=30) as response:
        return json.load(response)


def wait():
    start=time.monotonic();last=0
    while time.monotonic()-start<7200:
        document=read()
        if not document.get('job_active'):
            return document
        if time.monotonic()-last>=45:
            print(json.dumps({k:document[k] for k in ['status','active_page','failed']}),flush=True)
            last=time.monotonic()
        time.sleep(3)
    raise RuntimeError('Book upgrade exceeded two hours. It remains resumable in the reader.')


wait()
request=urllib.request.Request(BASE+'/process',data=json.dumps({'engine':'vision'}).encode(),headers={'Content-Type':'application/json'})
with urllib.request.urlopen(request,timeout=30) as response:
    json.load(response)
document=wait()
pages=[read('/pages/'+str(number)) for number in range(1,document['pages']+1)]
result={'document':document['id'],'status':document['status'],'pages':document['pages'],'qari_pages':sum('Qari' in p['engine'] for p in pages),'reviewed':sum(bool(p['reviewed']) for p in pages),'failed_pages':[{'page':p['page'],'error':p['error']} for p in pages if p['error']],'page_results':[{k:p[k] for k in ['page','engine','model_revision','processing_seconds','reviewed','revision','error']} for p in pages]}
(ROOT/'artifacts/ocr-book-upgrade-0.7.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in result.items() if k!='page_results'}),flush=True)
