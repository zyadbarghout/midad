"""Retrieve the researched PDFs into a shared, verified local source collection."""
import concurrent.futures
import hashlib
import json
import os
import sys
import time
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from voice_service import catalog
from voice_service.documents import DocumentStore,base_store,PDF_LOCK
import pypdfium2 as pdfium

manifest=catalog.collection_manifest()
collection=DocumentStore(base_store.root/'collection')
catalog.store=collection
journal=ROOT/'artifacts/core-library-downloads.json'
work_for={book_id:w for w in manifest['works'] for book_id in w['editions']}
covers=ROOT/'www/assets/core';covers.mkdir(exist_ok=True)

def prepare(book_id):
    try:
        result=catalog.import_book(catalog.ImportBook(id=book_id));document=result['document'];work=work_for[book_id]
        source={**document['source'],'workId':work['id'],'workTitle':work['title'],'category':work['category'],'coverage':work['coverage'],'kind':work['kind'],'pages':document['pages'],'cover':'./assets/core/'+book_id+'.jpg'}
        with collection.db() as db:db.execute('UPDATE documents SET source_json=? WHERE id=?',(json.dumps(source,ensure_ascii=False),document['id']))
        with PDF_LOCK:
            with pdfium.PdfDocument(str(collection.path(document['id']))) as pdf:
                page=pdf.get_page(0);bitmap=page.render(scale=240/page.get_width());image=bitmap.to_pil();image.save(covers/(book_id+'.jpg'),quality=85);bitmap.close();page.close()
        return {'id':book_id,'work':work['id'],'document':document['id'],'pages':document['pages'],'bytes':document['bytes'],'sha256':document['sha256'],'ok':True}
    except Exception as error:return {'id':book_id,'work':work_for[book_id]['id'],'ok':False,'error':str(error)}

results=[]
try:
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        for result in executor.map(prepare,work_for):
            results.append(result);journal.write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
            print(json.dumps(result,ensure_ascii=False),flush=True)
    snapshot=[]
    for work in manifest['works']:
        items=[]
        for book_id in work['editions']:
            prepared=catalog.prepared_edition(book_id)
            if prepared:items.append(prepared[0])
        snapshot.append({**work,'items':items})
    (ROOT/'www/core-library.json').write_text(json.dumps({'checkedAt':manifest['checkedAt'],'works':snapshot},ensure_ascii=False,indent=2),encoding='utf-8')
    asset_path=ROOT/'www/asset-manifest.json';assets=json.loads(asset_path.read_text(encoding='utf-8'));assets['assets']=[a for a in assets['assets'] if not a['path'].startswith('assets/core/')]
    for path in sorted(covers.glob('*.jpg')):
        data=path.read_bytes();assets['assets'].append({'path':path.relative_to(ROOT/'www').as_posix(),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
    asset_path.write_text(json.dumps(assets,indent=2)+'\n',encoding='utf-8')
    print('TOTAL',len(results),'PDFs;',sum(r.get('bytes',0) for r in results),'bytes; failures',sum(not r['ok'] for r in results),flush=True)
finally:collection.executor.shutdown(wait=True)
