"""NYU ACO discovery and opt-in import. Only known provider URLs are fetched."""
from __future__ import annotations

import json
import re
import tempfile
import time
import unicodedata
import sqlite3
import copy
from concurrent.futures import ThreadPoolExecutor
from contextvars import copy_context
from contextlib import closing
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit, urljoin
from urllib.request import Request, HTTPRedirectHandler, build_opener

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from typing import Literal
from .documents import store, base_store, MAX_BYTES

API='https://sites.dlib.nyu.edu/viewer/api/v1/'
ID=re.compile(r'[a-z]+_aco[0-9]{6,12}')
HOSTS={'sites.dlib.nyu.edu','mc.dlib.nyu.edu','d1.islamhouse.com','openlibrary.org'}
FIELDS='ss_identifier,ss_title,ss_ar_title,sm_author,sm_ar_author,sm_subject_label,sm_topic,sm_provider_label,zm_pdf_lo,zm_pdf_hi'
router=APIRouter(prefix='/api/catalog',tags=['catalog'])
COLLECTION=Path(__file__).resolve().parents[1]/'www/essential-books.json'
CURATED_MAX_BYTES=256*1024*1024

def collection_manifest():
    return json.loads(COLLECTION.read_text(encoding='utf-8'))

def import_limits(book_id):
    curated=any(book_id in work['editions'] for work in collection_manifest()['works'])
    return (10000,CURATED_MAX_BYTES) if curated else (1000,MAX_BYTES)

def prepared_edition(book_id,quality=None):
    database=base_store.root/'collection/library.sqlite3'
    if not database.exists():return None
    with closing(sqlite3.connect(database)) as connection:
        connection.row_factory=sqlite3.Row
        rows=connection.execute("SELECT * FROM documents WHERE json_extract(source_json,'$.id')=?",(book_id,)).fetchall()
    for row in rows:
        item=json.loads(row['source_json'])
        if quality and item.get('quality')!=quality:continue
        path=database.parent/'originals'/(row['id']+'.pdf')
        if path.exists():return {**item,'pages':row['pages'],'prepared':True,'storedBytes':row['bytes'],'storedHash':row['sha256']},path
    return None


def identifier(value):
    if not ID.fullmatch(value) and value not in collection_manifest().get('externalSources',{}):
        raise HTTPException(400,'Choose a valid Arabic Collections Online edition.')
    return value


def checked_url(url):
    parsed=urlsplit(url)
    if parsed.scheme!='https' or parsed.hostname not in HOSTS or parsed.port not in (None,443) or parsed.username or parsed.password:
        raise HTTPException(502,'The provider returned an unsupported download address.')
    return url


class ProviderRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        checked_url(urljoin(req.full_url,newurl))
        return super().redirect_request(req,fp,code,msg,headers,newurl)


def provider_open(url):
    checked_url(url)
    try:
        response=build_opener(ProviderRedirect()).open(Request(url,headers={'User-Agent':'MidadStudy/0.8 (local library client)','Accept':'application/json, application/pdf;q=0.9'}),timeout=35)
        checked_url(response.url)
        return response
    except HTTPException:
        raise
    except HTTPError as error:
        raise HTTPException(404 if error.code==404 else 502,'This edition is unavailable at the source. Try another edition.') from error
    except (URLError,TimeoutError,OSError) as error:
        raise HTTPException(503,'The book source could not be reached. Retry when connected.') from error


def provider_json(url):
    with provider_open(url) as response:
        body=response.read(8*1024*1024+1)
    if len(body)>8*1024*1024:
        raise HTTPException(502,'The source response is too large.')
    try:
        return json.loads(body)
    except (ValueError,UnicodeError) as error:
        raise HTTPException(502,'The book source returned unreadable metadata.') from error


def cached(key,fetch,ttl=3600):
    with store.db() as db:
        db.execute('CREATE TABLE IF NOT EXISTS catalog_cache (key TEXT PRIMARY KEY,body TEXT NOT NULL,at REAL NOT NULL)')
        row=db.execute('SELECT body,at FROM catalog_cache WHERE key=?',(key,)).fetchone()
    if row and time.time()-row['at']<ttl:
        return json.loads(row['body']),False
    try:
        data=fetch()
    except HTTPException as error:
        if row and error.status_code in (502,503):
            return json.loads(row['body']),True
        raise
    with store.db() as db:
        db.execute('INSERT OR REPLACE INTO catalog_cache VALUES(?,?,?)',(key,json.dumps(data,ensure_ascii=False),time.time()))
        db.execute('DELETE FROM catalog_cache WHERE key NOT IN (SELECT key FROM catalog_cache ORDER BY at DESC LIMIT 200)')
    return data,False


def pdf_option(book_id,kind,raw):
    if not raw:
        return None
    url=str(raw.get('uri','')).replace('http://','https://',1)
    expected=f'https://mc.dlib.nyu.edu/files/books/{book_id}/{book_id}_{kind}.pdf'
    if url!=expected:
        return None
    try:
        size=max(0,int(raw.get('filesize',0)))
    except (TypeError,ValueError):
        size=0
    return {'quality':kind,'url':url,'bytes':size,'label':'High resolution' if kind=='hi' else 'Smaller download','importable':not size or size<=import_limits(book_id)[1]}


def category(subjects):
    text=' '.join(subjects).lower()
    if 'hadith' in text:return 'Hadith studies'
    if 'islamic law' in text:return 'Fiqh & Usul'
    if any(word in text for word in ['qur','koran']):return 'Quran & Tafsir'
    if 'arabic language' in text:return 'Arabic language'
    return 'Islamic & Arabic studies'


def search_item(raw):
    book_id=raw.get('ss_identifier','')
    if not ID.fullmatch(book_id):return None
    subjects=raw.get('sm_subject_label',[])[:12]
    pdfs=[pdf_option(book_id,k,(raw.get('zm_pdf_'+k) or [{}])[0]) for k in ['lo','hi']]
    return {'id':book_id,'title':raw.get('ss_title',book_id),'arabic':raw.get('ss_ar_title',''),'author':' · '.join(raw.get('sm_author',[])),'arabicAuthor':' · '.join(raw.get('sm_ar_author',[])),'provider':' · '.join(raw.get('sm_provider_label',[])),'subjects':subjects,'category':category(subjects),'source':f'https://sites.dlib.nyu.edu/viewer/books/{book_id}/1','cover':f'https://sites.dlib.nyu.edu/viewer/api/image/books/{book_id}/1/full/240,/0/default.jpg','pdfs':[p for p in pdfs if p]}


def detail(book_id):
    identifier(book_id)
    prepared=prepared_edition(book_id)
    if prepared:return prepared[0]
    external=collection_manifest().get('externalSources',{}).get(book_id)
    if external:return copy.deepcopy(external)
    raw,stale=cached('edition:'+book_id,lambda:provider_json(API+'books/'+book_id),86400)
    if raw.get('identifier')!=book_id or raw.get('type')!='book':
        raise HTTPException(502,'The provider returned a different edition.')
    metadata=raw.get('metadata',{})
    value=lambda key,default=None:metadata.get(key,{}).get('value',default)
    collections=value('collection',[])
    rights=str(value('rights',''))
    if not any(c.get('code')=='aco' for c in collections) or 'public domain' not in rights.lower():
        raise HTTPException(409,'This edition has no supported public-domain statement for import.')
    subjects=[s['name'] for s in value('subject',[]) if s.get('name')]
    pdfs=[pdf_option(book_id,k,(value('pdf_file',{}) or {}).get(k)) for k in ['lo','hi']]
    item={'id':book_id,'title':raw.get('title',book_id),'author':' · '.join(value('author',[]) or []),'provider':' · '.join(p.get('name','') for p in value('partner',[])),'subjects':subjects,'category':category(subjects),'pages':int(value('page_count',0) or 0),'year':value('publication_date_text','') or str(value('publication_date',''))[:4],'publisher':' · '.join(value('publisher',[]) or []),'rights':rights,'source':f'https://sites.dlib.nyu.edu/viewer/books/{book_id}/1','cover':f'https://sites.dlib.nyu.edu/viewer/api/image/books/{book_id}/1/full/240,/0/default.jpg','pdfs':[p for p in pdfs if p],'stale':stale,'checkedAt':time.strftime('%Y-%m-%d',time.gmtime())}
    # Arabic labels are indexed separately in the discovery API.
    listing,_=cached('identifier:'+book_id,lambda:provider_json(API+'search?'+urlencode({'query':'ss_identifier:'+book_id,'fq':'sm_collection_code:aco AND ss_language:en','rows':1,'fl':'ss_ar_title,sm_ar_author'})),86400)
    ar=(listing.get('docs') or [{}])[0]
    item.update(arabic=ar.get('ss_ar_title',''),arabicAuthor=' · '.join(ar.get('sm_ar_author',[])))
    return item


@router.get('/providers')
def providers():
    return {'providers':[{'id':'aco','name':'NYU Arabic Collections Online','search':True,'pdfImport':True,'source':'https://aco.dlib.nyu.edu/about'},{'id':'openlibrary','name':'Open Library','search':True,'pdfImport':False,'source':'https://openlibrary.org/dev/docs/api/search'}]}

@router.get('/search')
def search(q:str=Query(default='',max_length=160),page:int=Query(default=1,ge=1,le=500),provider:Literal['aco','openlibrary','all']='aco',field:Literal['all','title','author','subject']='all',match:Literal['all','any','phrase']='all'):
    if provider=='all':
        # Each worker inherits this request's account context for its cache.
        with ThreadPoolExecutor(max_workers=2) as executor:
            jobs={name:executor.submit(copy_context().run,search,q,page,name,field,match) for name in ('aco','openlibrary')}
            sources=[];warnings=[]
            for name,job in jobs.items():
                try:sources.append(job.result())
                except HTTPException as error:warnings.append({'provider':name,'message':str(error.detail)})
        if not sources:raise HTTPException(503,'The online sources could not be reached. Try again, or open the selected collection.')
        # Interleave the two ranked lists without pretending their scores are comparable.
        items=[]
        for index in range(12):
            for source in sources:
                if index<len(source['items']):items.append(source['items'][index])
        return {'items':items,'total':sum(s['total'] for s in sources),'page':page,'pageSize':24,'hasMore':any(page*12<s['total'] for s in sources),'stale':any(s['stale'] for s in sources),'provider':'NYU ACO + Open Library','sources':[{'provider':s['provider'],'total':s['total']} for s in sources],'warnings':warnings}
    words=re.findall(r'\w+', ''.join(c for c in unicodedata.normalize('NFKD',q) if not unicodedata.combining(c)),flags=re.UNICODE)
    words=words[:20]
    joiner=' OR ' if match=='any' else ' AND '
    query=('"'+' '.join(words)+'"' if match=='phrase' else joiner.join('"'+word+'"' for word in words)) if words else '*:*'
    if provider=='openlibrary':
        query=('"'+' '.join(words)+'"' if match=='phrase' else joiner.join('"'+word+'"' for word in words)) if words else 'subject:islam'
        if field!='all' and words:query=field+':('+query+')'
        params={'q':query,'page':page,'limit':12,'fields':'key,title,author_name,first_publish_year,cover_i,ebook_access,language','lang':'ar'}
        raw,stale=cached('openlibrary:'+urlencode(params),lambda:provider_json('https://openlibrary.org/search.json?'+urlencode(params)))
        items=[]
        for entry in raw.get('docs',[]):
            key=entry.get('key','')
            if not re.fullmatch(r'/works/OL[0-9]+W',key):continue
            cover=entry.get('cover_i');cover=cover if isinstance(cover,int) and cover>0 else None
            items.append({'id':'ol-'+key.rsplit('/',1)[-1],'title':str(entry.get('title','Untitled')),'author':' · '.join(entry.get('author_name',[])),'provider':'Open Library','providerKey':'openlibrary','category':'Online catalog','year':entry.get('first_publish_year'),'source':'https://openlibrary.org'+key,'cover':f'https://covers.openlibrary.org/b/id/{cover}-M.jpg' if cover else './icon.svg','pdfs':[],'metadataOnly':True,'access':entry.get('ebook_access','no_ebook'),'languages':entry.get('language',[])[:10]})
        return {'items':items,'total':raw.get('numFound',raw.get('num_found',0)),'page':page,'pageSize':12,'stale':stale,'provider':'Open Library','metadataOnly':True}
    if field!='all' and words:
        fields={'title':['ss_title','ss_ar_title'],'author':['sm_author','sm_ar_author'],'subject':['sm_subject_label','sm_topic']}[field]
        query='('+' OR '.join(name+':('+query+')' for name in fields)+')'
    params={'query':query,'fq':'sm_collection_code:aco AND bundle:dlts_book AND ss_language:en','rows':12,'start':(page-1)*12,'fl':FIELDS}
    raw,stale=cached('search:'+urlencode(params),lambda:provider_json(API+'search?'+urlencode(params)))
    items=[item for r in raw.get('docs',[]) if (item:=search_item(r))]
    return {'items':items,'total':raw.get('numFound',0),'page':page,'pageSize':12,'stale':stale,'provider':'NYU Arabic Collections Online'}


@router.get('/books/{book_id}')
def book(book_id:str):
    return detail(book_id)


class ImportBook(BaseModel):
    id:str=Field(max_length=80)
    quality:Literal['lo','hi']='lo'


def import_book(body:ImportBook):
    item=detail(body.id)
    page_limit,byte_limit=import_limits(body.id)
    if item['pages']>page_limit:
        raise HTTPException(413,f'This edition exceeds the {page_limit:,}-page reader limit. Choose a smaller volume.')
    pdf=next((p for p in item['pdfs'] if p['quality']==body.quality),None)
    if not pdf:raise HTTPException(404,'This PDF quality is not available.')
    if not pdf['importable']:raise HTTPException(413,f'This PDF exceeds {byte_limit//1048576} MB. Choose the smaller download.')
    prepared=prepared_edition(body.id,body.quality)
    with tempfile.TemporaryDirectory(prefix='midad-catalog-') as directory:
        path=Path(directory)/'source.pdf'
        if prepared:path=prepared[1]
        else:
            with provider_open(pdf['url']) as response,path.open('wb') as output:
                length=response.headers.get('Content-Length')
                if length and int(length)>byte_limit:raise HTTPException(413,f'This PDF exceeds {byte_limit//1048576} MB.')
                size=0
                while chunk:=response.read(1024*1024):
                    size+=len(chunk)
                    if size>byte_limit:raise HTTPException(413,f'This PDF exceeds {byte_limit//1048576} MB.')
                    output.write(chunk)
                if length and size!=int(length):raise HTTPException(502,'The PDF download was interrupted. Retry to save a complete copy.')
        document,created=store.import_pdf(path,body.id+'.pdf','ara',title=item.get('arabic') or item['title'],max_pages=page_limit,max_bytes=byte_limit)
    # Source metadata is included in the SQLite library backup. Deduplication keeps edits.
    with store.db() as db:
        db.execute("UPDATE documents SET source_json=? WHERE id=? AND source_json='{}'",(json.dumps({**item,'quality':body.quality,'download':pdf['url']},ensure_ascii=False),document['id']))
    return {'document':store.document(document['id']),'duplicate':not created}


@router.post('/import')
def download(body:ImportBook):
    return import_book(body)

@router.get('/collection')
def collection():
    manifest=collection_manifest();items=[]
    existing={d.get('source',{}).get('id'):d['id'] for d in store.listing()}
    for work in manifest['works']:
        editions=[]
        for book_id in work['editions']:
            prepared=prepared_edition(book_id)
            record=prepared[0] if prepared else manifest.get('externalSources',{}).get(book_id,{'id':book_id})
            editions.append({**record,'inLibrary':existing.get(book_id)})
        items.append({**work,'items':editions})
    return {'works':items,'checkedAt':manifest['checkedAt'],'preparedVolumes':sum(bool(x.get('prepared')) for w in items for x in w['items'])}
