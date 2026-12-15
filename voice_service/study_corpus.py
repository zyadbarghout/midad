"""Pinned digital study editions; source accuracy and PDF fidelity are separate checks."""
import hashlib
import html
import json
import os
import re
import unicodedata
from pathlib import Path

from fastapi import APIRouter, HTTPException

ROOT=Path(__file__).resolve().parents[1]
router=APIRouter(prefix='/api/library/corpus',tags=['study corpus'])
PAGE=re.compile(r'PageV(\d+)P(\d+)[a-zA-Z]?')


def manifest():return json.loads((ROOT/'prototype/corpus.json').read_text(encoding='utf-8'))
def corpus_root():return Path(os.getenv('MIDAD_STUDY_CORPUS_DIR',str(Path(os.getenv('MIDAD_DATA_DIR',str(ROOT/'.midad-data')))/'study-corpus')))
def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def words(text):
    text=unicodedata.normalize('NFKC',text)
    text=''.join(c for c in text if not unicodedata.combining(c))
    return re.findall(r'[^\W\d_]+|\d+',text,re.UNICODE)


def parse_text(text):
    """Page markers END source pages; zero markers never establish a page reference."""
    if not text.lstrip('\ufeff \t\r\n').startswith('######OpenITI#') or text.count('#META#Header#End#')!=1:
        raise ValueError('Expected an OpenITI file with one metadata boundary.')
    body=text.split('#META#Header#End#',1)[1]
    kept=[];editorial=None;excluded=0
    for line in body.splitlines():
        heading=re.match(r'^###\s*(\|+)(.*)',line)
        if heading:
            level=len(heading[1])
            if 'EDITOR|' in heading[2]:editorial=level
            elif editorial is not None and level<=editorial:editorial=None
        if editorial is not None:excluded+=len(line);continue
        line=re.sub(r'^\s*(?:###\s*\|+\s*(?:AUTO\s+)?|#\s*|~~\s*)','',line)
        line=re.sub(r'(?<![A-Za-z0-9])(?:ms\d+|Milestone\d+)(?![A-Za-z0-9])','',line)
        line=re.sub(r'</?[A-Za-z][^>]*>','',line)
        kept.append(html.unescape(line).replace('%~%',' '))
    body='\n'.join(kept);segments=[];start=0;unknown=0
    for marker in PAGE.finditer(body):
        value=' '.join(body[start:marker.start()].split());start=marker.end()
        if not value:continue
        reference=marker.group() if int(marker[1])>0 and int(marker[2])>0 else None
        if reference is None:unknown+=len(words(value))
        segments.append({'text':value,'sourceRef':reference})
    tail=' '.join(body[start:].split())
    if tail:segments.append({'text':tail,'sourceRef':None});unknown+=len(words(tail))
    if not segments or any('\ufffd' in s['text'] or '#META#' in s['text'] for s in segments):
        raise ValueError('Empty or damaged source text.')
    return segments,{'excludedEditorialCharacters':excluded,'unmappedSourceWords':unknown,'words':sum(len(words(s['text'])) for s in segments)}


ROOM=ROOT/'reading-room'


def bundled_editions():
    # Keep explicit corpus overrides and existing imports on their original PDFs.
    return (not os.getenv('MIDAD_STUDY_CORPUS_DIR') and
            not (corpus_root()/'report.json').exists() and
            (ROOT/'prototype/room-report.json').is_file())


def prepared_books():
    path=ROOT/'prototype/room-report.json' if bundled_editions() else corpus_root()/'report.json'
    if not path.exists():return []
    return json.loads(path.read_text(encoding='utf-8'))['books']


@router.get('')
def listing():
    from .documents import store
    prepared={b['id']:b for b in prepared_books()}
    existing={d['source'].get('corpusId'):d['id'] for d in store.listing()}
    data=manifest();books=[]
    for book in data['books']:
        ready=prepared.get(book['id']);books.append({**book,'ready':bool(ready),'quality':ready,'documentId':existing.get(book['id'])})
    return {'books':books,'ready':sum(b['ready'] for b in books),'license':data['license'],'licenseURL':data['licenseURL'],'edition':'Newly typeset study PDFs; original edition pagination remains a separate reference.'}


@router.post('/{book_id}/import')
def import_book(book_id:str):
    from .documents import store,now
    config=manifest();book=next((b for b in config['books'] if b['id']==book_id),None)
    prepared=next((b for b in prepared_books() if b['id']==book_id),None)
    if not book:raise HTTPException(404,'Study book not found.')
    if not prepared:raise HTTPException(503,'This study edition has not been prepared on this computer.')
    root=corpus_root();pdf=root/'pdfs'/(book_id+'.pdf');pages_path=root/'pages'/(book_id+'.json')
    if bundled_editions() and (ROOM/(book_id+'.pdf')).is_file() and not pdf.is_file():
        pdf=ROOM/(book_id+'.pdf');pages_path=ROOM/(book_id+'.json')
    if not pdf.exists() or not pages_path.exists() or digest(pdf)!=prepared['pdfSha256'] or digest(pages_path)!=prepared['textSha256']:
        raise HTTPException(503,'The prepared edition failed its integrity check. Rebuild the study corpus.')
    pages=json.loads(pages_path.read_text(encoding='utf-8'))
    if len(pages)!=prepared['pages'] or any(p['page']!=i+1 or not p['text'].strip() or len(p['text'])>50000 for i,p in enumerate(pages)):
        raise HTTPException(503,'The study edition has an invalid page map.')
    document,created=store.import_pdf(pdf,book_id+'.pdf','ara',title=book['title'],max_pages=10000)
    source={'id':'corpus-'+book_id,'corpusId':book_id,'title':book['title'],'arabic':book['title'],'author':book['author'],'category':'Study pilot','year':'Digital study edition','provider':'OpenITI · Midad study PDF','studyCorpus':True,'license':config['license'],'rightsType':'research-corpus','source':f"https://github.com/OpenITI/RELEASE/blob/{config['revision']}/{book['path']}",'version':book['version'],'edition':book['edition'],'quality':prepared}
    with store.lock,store.db() as db:
        db.execute("UPDATE documents SET source_json=? WHERE id=? AND source_json='{}'",(json.dumps(source,ensure_ascii=False),document['id']))
        for page in pages:
            layout={'version':1,'engine':'source-matched study PDF','sourceRefs':page['sourceRefs']}
            db.execute("UPDATE pages SET text=?,original_text=?,source='embedded',engine='Source-matched study PDF',revision=1,layout_json=?,updated_at=? WHERE document_id=? AND page=? AND revision=0 AND source='pending'",(page['text'],page['text'],json.dumps(layout),now(),document['id'],page['page']))
    return {'document':store.document(document['id']),'duplicate':not created}
