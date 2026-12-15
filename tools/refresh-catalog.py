"""Refresh a small, attributed ACO starter shelf without touching the user's library."""
import json
import hashlib
import os
import sys
import tempfile
from datetime import datetime,timezone
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
SEEDS=['aub_aco000964','columbia_aco003142','columbia_aco000354','princeton_aco001081','columbia_aco003569','columbia_aco001018']

with tempfile.TemporaryDirectory(prefix='midad-catalog-snapshot-') as directory:
    os.environ['MIDAD_DATA_DIR']=directory
    from voice_service.catalog import detail,provider_open
    from voice_service.documents import store
    try:
        items=[]
        for book_id in SEEDS:
            item=detail(book_id)
            covers=ROOT/'www/assets/catalog';covers.mkdir(exist_ok=True)
            with provider_open(item['cover']) as response:
                (covers/(book_id+'.jpg')).write_bytes(response.read(2*1024*1024))
            item['cover']='./assets/catalog/'+book_id+'.jpg'
            items.append(item)
            print(book_id,item['pages'],'pages',flush=True)
        output={'provider':'NYU Arabic Collections Online','checkedAt':datetime.now(timezone.utc).date().isoformat(),'items':items}
        (ROOT/'www/catalog-seed.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        manifest_path=ROOT/'www/asset-manifest.json'
        manifest=json.loads(manifest_path.read_text(encoding='utf-8'))
        manifest['assets']=[a for a in manifest['assets'] if not a['path'].startswith('assets/catalog/')]
        for item in items:
            relative=item['cover'].removeprefix('./');data=(ROOT/'www'/relative).read_bytes()
            manifest['assets'].append({'path':relative,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
        manifest_path.write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    finally:
        store.executor.shutdown(wait=True)
