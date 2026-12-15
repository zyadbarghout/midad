"""Private account-scoped PDF libraries. Originals stay immutable; text is versioned.

PDFium calls share a mutex. Arabic vision OCR shares GPU memory with VoiceTut;
English/explicit fast OCR uses Tesseract. Cloud OCR requires explicit consent.
"""
from __future__ import annotations

import asyncio
import csv
import hashlib
import io
import json
import os
import re
import shutil
import sqlite3
import subprocess
import tempfile
import threading
import unicodedata
import uuid
import zipfile
import time
from typing import Literal
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, closing
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, Query
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field, SecretStr
from starlette.background import BackgroundTask
from .vision_ocr import vision_ocr, fast_vision_ocr, available as vision_available, MODEL_ID as OCR_MODEL_ID, REVISION as OCR_REVISION
from .absir_ocr import absir_ocr
from .account_context import current_account
from .layout_ocr import layout_ocr
from . import book_search
from . import cpu_ocr

ROOT = Path(__file__).resolve().parents[1]
PDF_LOCK = threading.RLock()
MAX_BYTES = 100 * 1024 * 1024
MAX_PAGES = 1000
LANGUAGES = {'ara+eng', 'ara', 'eng'}


def now():
    return datetime.now(timezone.utc).isoformat()


def normalize(text):
    text = unicodedata.normalize('NFKD', text).lower()
    text = ''.join(c for c in text if not unicodedata.combining(c))
    return text.translate(str.maketrans({'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ـ': ''}))

def usable_embedded_text(text):
    compact=re.sub(r'\s','',text)
    if len(compact)<5:return False
    broken=sum(c=='\ufffd' or unicodedata.category(c)=='Co' for c in compact)
    return broken/max(1,len(compact))<.02 and len(re.findall(r'\(cid:\d+\)',text))<2


from .legacy_ocr import recognize, tesseract_path



class DocumentStore:
    def __init__(self, directory=None):
        self.root = Path(directory or os.getenv('MIDAD_DATA_DIR', str(ROOT / '.midad-data')))
        self.root.mkdir(parents=True, exist_ok=True)
        (self.root / 'originals').mkdir(exist_ok=True)
        # A long GPU job must not block digital/English imports. PDFium and GPU
        # calls retain their own locks; at most two books do work concurrently.
        self.executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix='midad-pdf')
        self.lock = threading.RLock()
        self.jobs = {}
        self.job_pages = {}
        with self.db() as db:
            db.executescript('''
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS documents (
                  id TEXT PRIMARY KEY, sha256 TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
                  filename TEXT NOT NULL, pages INTEGER NOT NULL, bytes INTEGER NOT NULL,
                  language TEXT NOT NULL, created_at TEXT NOT NULL, status TEXT NOT NULL,
                  error TEXT NOT NULL DEFAULT '', outline TEXT NOT NULL DEFAULT '[]');
                CREATE TABLE IF NOT EXISTS pages (
                  document_id TEXT NOT NULL, page INTEGER NOT NULL, text TEXT NOT NULL DEFAULT '',
                  original_text TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'pending',
                  confidence REAL, reviewed INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 0,
                  error TEXT NOT NULL DEFAULT '', updated_at TEXT,
                  PRIMARY KEY(document_id,page), FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE);
                CREATE TABLE IF NOT EXISTS revisions (
                  document_id TEXT NOT NULL, page INTEGER NOT NULL, revision INTEGER NOT NULL,
                  text TEXT NOT NULL, reviewed INTEGER NOT NULL, at TEXT NOT NULL,
                  PRIMARY KEY(document_id,page,revision));
            ''')
            # Additive migration: existing originals, corrections and history remain intact.
            columns = {r['name'] for r in db.execute('PRAGMA table_info(pages)')}
            for name, definition in {'engine': "TEXT NOT NULL DEFAULT ''", 'model_revision': "TEXT NOT NULL DEFAULT ''", 'processing_seconds': 'REAL'}.items():
                if name not in columns:
                    db.execute(f'ALTER TABLE pages ADD COLUMN {name} {definition}')
            if 'layout_json' not in columns:
                db.execute("ALTER TABLE pages ADD COLUMN layout_json TEXT NOT NULL DEFAULT '{}'")
            db.execute("UPDATE pages SET engine='tesseract' WHERE source='ocr' AND engine=''")
            if 'ocr_engine' not in {r['name'] for r in db.execute('PRAGMA table_info(documents)')}:
                db.execute("ALTER TABLE documents ADD COLUMN ocr_engine TEXT NOT NULL DEFAULT 'auto'")
            if 'source_json' not in {r['name'] for r in db.execute('PRAGMA table_info(documents)')}:
                db.execute("ALTER TABLE documents ADD COLUMN source_json TEXT NOT NULL DEFAULT '{}'")
            if 'job_json' not in {r['name'] for r in db.execute('PRAGMA table_info(documents)')}:
                db.execute("ALTER TABLE documents ADD COLUMN job_json TEXT NOT NULL DEFAULT '{}'")
                db.execute("UPDATE documents SET job_json=? WHERE status IN ('queued','processing')",(json.dumps({'resume':True,'scope':'book','engine':'auto'}),))
            db.execute("UPDATE documents SET status='paused',error='Extraction was interrupted. Resume to continue.' WHERE status IN ('queued','processing')")
            book_search.initialize(db)

    @contextmanager
    def db(self):
        connection = sqlite3.connect(self.root / 'library.sqlite3', timeout=30)
        connection.row_factory = sqlite3.Row
        connection.execute('PRAGMA foreign_keys=ON')
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def document(self, document_id):
        with self.db() as db:
            row = db.execute('SELECT * FROM documents WHERE id=?', (document_id,)).fetchone()
            if not row:
                raise HTTPException(404, 'Document not found.')
            item = dict(row)
            counts = db.execute("SELECT SUM(source!='pending') done,SUM(source='ocr') ocr,SUM(reviewed) reviewed,SUM(error!='') failed FROM pages WHERE document_id=?", (document_id,)).fetchone()
            item.update(dict(counts))
            item['outline'] = json.loads(item['outline'])
            item['source'] = json.loads(item.pop('source_json', '{}'))
            item['extraction_job']=json.loads(item.pop('job_json','{}'))
            with self.lock:
                item['active_page'] = self.job_pages.get(document_id)
                item['job_active'] = document_id in self.jobs
                if item['job_active']:
                    item['status']='processing' if item['active_page'] else 'queued'
            return item

    def listing(self):
        with self.db() as db:
            ids = [r[0] for r in db.execute('SELECT id FROM documents ORDER BY created_at DESC')]
        return [self.document(i) for i in ids]

    def path(self, document_id):
        self.document(document_id)  # Never use an unchecked route value as a path.
        return self.root / 'originals' / (document_id + '.pdf')

    def import_pdf(self, path, filename, language='ara+eng', fixed_id=None, title=None, max_pages=MAX_PAGES, max_bytes=MAX_BYTES):
        filename = filename.replace('\\', '/').split('/')[-1] or 'book.pdf'
        if language not in LANGUAGES:
            raise HTTPException(400, 'Choose Arabic, English, or Arabic + English.')
        size = path.stat().st_size
        if not size or size > max_bytes:
            raise HTTPException(413, f'PDF must be between 1 byte and {max_bytes//1048576} MB.')
        with path.open('rb') as file:
            if b'%PDF-' not in file.read(1024):
                raise HTTPException(400, 'This file is not a PDF.')
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        document_id = fixed_id or 'doc-' + digest[:32]
        with self.lock:
            with self.db() as db:
                found = db.execute('SELECT id FROM documents WHERE sha256=?', (digest,)).fetchone()
                if found:
                    return self.document(found[0]), False
                if db.execute('SELECT 1 FROM documents WHERE id=?', (document_id,)).fetchone():
                    raise HTTPException(409, 'A different PDF already uses this identifier. Existing data was retained.')
                from .deployment import SERVER_MODE
                if SERVER_MODE:
                    used, books = db.execute('SELECT COALESCE(SUM(bytes),0), COUNT(*) FROM documents').fetchone()
                    if used+size > int(os.getenv('MIDAD_LIBRARY_MAX_BYTES',str(1024*1024*1024))) or books >= int(os.getenv('MIDAD_LIBRARY_MAX_BOOKS','100')):
                        raise HTTPException(413,'Your library storage limit has been reached. Remove a book before uploading another.')
            try:
                from pypdf import PdfReader
                import pypdfium2 as pdfium
                with PDF_LOCK:
                    reader = PdfReader(str(path), strict=False)
                    if reader.is_encrypted:
                        raise HTTPException(400, 'Password-protected PDFs are not supported. Upload an unlocked copy.')
                    with pdfium.PdfDocument(str(path)) as pdf:
                        count = len(pdf)
                    if count < 1 or count > max_pages:
                        raise HTTPException(400, f'PDF must contain 1–{max_pages:,} pages.')
                    outline = []
                    def flatten(items, level=0):
                        for item in items:
                            if len(outline) >= 2000:
                                break
                            if isinstance(item, list):
                                flatten(item, level + 1)
                            else:
                                try:
                                    n = reader.get_destination_page_number(item)
                                    if n is not None and 0 <= n < count:
                                        outline.append({'title': str(item.title)[:500], 'page': n + 1, 'level': min(level, 5)})
                                except Exception:
                                    pass
                    flatten(reader.outline)
            except HTTPException:
                raise
            except ImportError as exc:
                raise HTTPException(503, 'Install document support with tools/setup-documents.ps1.') from exc
            except Exception as exc:
                raise HTTPException(400, 'This PDF is damaged or could not be opened.') from exc
            target = self.root / 'originals' / (document_id + '.pdf')
            shutil.copyfile(path, target)
            try:
                with self.db() as db:
                    db.execute('INSERT INTO documents(id,sha256,title,filename,pages,bytes,language,created_at,status,outline) VALUES(?,?,?,?,?,?,?,?,?,?)',
                               (document_id, digest, (title or Path(filename).stem)[:240], filename[:240], count, size, language, now(), 'ready', json.dumps(outline)))
                    db.executemany('INSERT INTO pages(document_id,page) VALUES(?,?)', ((document_id, p) for p in range(1, count + 1)))
            except Exception:
                target.unlink(missing_ok=True)
                raise
        return self.document(document_id), True

    def page(self, document_id, number):
        self.document(document_id)
        with self.db() as db:
            row = db.execute('SELECT * FROM pages WHERE document_id=? AND page=?', (document_id, number)).fetchone()
            if not row:
                raise HTTPException(404, 'Page not found.')
            item = dict(row)
            item['layout'] = json.loads(item.pop('layout_json', '{}'))
            return item

    def prepare_page(self, document_id, number):
        """Prepare one page for selection/narration without running the whole book.

        Geometry is an independent reading aid. Reviewed/corrected transcripts
        and immutable PDF bytes must never be replaced by this operation.
        """
        item = self.page(document_id, number)
        if item.get('layout', {}).get('spans'):
            return item
        document = self.document(document_id)
        import pypdfium2 as pdfium
        with PDF_LOCK, pdfium.PdfDocument(str(self.path(document_id))) as pdf, closing(pdf[number-1]) as leaf:
            with closing(leaf.get_textpage()) as textpage:
                text = textpage.get_text_range().replace('\r\n', '\n').strip()
            embedded = usable_embedded_text(text)
            if not embedded:
                bitmap = leaf.render(scale=min(300/72, 3500/max(leaf.get_size())))
                try: image = bitmap.to_pil().convert('RGB')
                finally: bitmap.close()
        positions, confidence, engine = [], None, 'embedded'
        if not embedded:
            engine = cpu_ocr.automatic_engine() if document['language'] != 'eng' else None
            try:
                if engine: text, confidence = cpu_ocr.recognize(image, engine, document['language'], layout=positions)
                else: text, confidence = recognize(image, document['language'], layout=positions)
            finally: image.close()
            engine = engine or 'tesseract'
        layout = {'version': 1, 'engine': engine, 'spans': positions[:5000], 'reviewed': False}
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            latest = db.execute('SELECT * FROM pages WHERE document_id=? AND page=?', (document_id, number)).fetchone()
            if not latest: raise HTTPException(404, 'Page no longer exists.')
            # Empty reviewed pages and manual corrections are intentional.
            if not latest['reviewed'] and latest['source'] == 'pending' and latest['revision'] == item['revision']:
                db.execute("UPDATE pages SET text=?,original_text=?,source=?,confidence=?,engine=?,revision=revision+1,error='',updated_at=? WHERE document_id=? AND page=?",
                           (text, text, 'embedded' if embedded else 'ocr', confidence, engine, now(), document_id, number))
            db.execute('UPDATE pages SET layout_json=? WHERE document_id=? AND page=?', (json.dumps(layout,ensure_ascii=False),document_id,number))
        return self.page(document_id, number)

    def start(self, document_id, page=None, force_ocr=False, engine=None, cloud_key=None):
        document = self.document(document_id)
        engine=engine or document['ocr_engine']
        if engine not in {'auto','layout','vision','paddle','absir','tesseract','mistral','paddle-cpu','easyocr','easyocr-gpu'}:
            raise HTTPException(400, 'Choose an installed local OCR engine or the optional cloud provider.')
        if engine in cpu_ocr.SPECS and not cpu_ocr.available(engine):
            raise HTTPException(503,'This local OCR engine is not installed. Run tools/setup-local-ocr.ps1 first.')
        if engine=='mistral' and not cloud_key:raise HTTPException(400,'Cloud OCR needs an API key and explicit approval for this book. Choose local OCR or reconnect Mistral.')
        if page is not None:
            item = self.page(document_id, page)
            if force_ocr and (item['reviewed'] or item['source']=='manual' or item['text']!=item['original_text']):
                raise HTTPException(409, 'This page has reviewed or corrected text, protected from OCR replacement.')
        with self.lock:
            if document_id in self.jobs:
                if page is not None or engine=='mistral' or engine!=document['ocr_engine']:
                    raise HTTPException(409, 'This book is already extracting. Pause the current job or wait before changing recognition engines.')
                return self.document(document_id)
            if len(self.jobs) >= 5:
                raise HTTPException(429, 'Five books are queued. Wait for one to finish, then retry.')
            if self.executor is None:self.executor=ThreadPoolExecutor(max_workers=2,thread_name_prefix='midad-pdf')
            stop = threading.Event()
            self.jobs[document_id] = stop
            with self.db() as db:
                job={'scope':'page' if page else 'book','page':page,'engine':engine,'force_ocr':force_ocr,'startedAt':time.time(),'processed':0,'skipped':0,'failed':0,'resume':engine!='mistral','region':None}
                db.execute("UPDATE documents SET status='queued',error='',ocr_engine=?,job_json=? WHERE id=?", (engine,json.dumps(job),document_id))
            if engine=='mistral':self.executor.submit(self._extract_cloud,document_id,stop,cloud_key,force_ocr,page)
            else:self.executor.submit(self._extract, document_id, stop, page, force_ocr, engine)
        return self.document(document_id)

    def _extract_cloud(self,document_id,stop,api_key,force_ocr,number=None):
        from .cloud_ocr import batches,recognize_batch,MODEL
        document=self.document(document_id);job=document['extraction_job'].copy()
        def checkpoint(**changes):
            job.update(changes);job['resume']=False
            with self.db() as db:db.execute('UPDATE documents SET job_json=? WHERE id=?',(json.dumps(job),document_id))
        try:
            with self.db() as db:
                rows=db.execute('SELECT * FROM pages WHERE document_id=? ORDER BY page',(document_id,)).fetchall()
                db.execute("UPDATE documents SET status='processing' WHERE id=?",(document_id,))
            selected=[r for r in rows if (number is None or r['page']==number) and not r['reviewed'] and r['source'] not in {'manual','embedded'} and r['text']==r['original_text'] and (force_ocr or r['source']=='pending' or r['error'] or r['engine']!='Mistral OCR')]
            revisions={r['page']:r['revision'] for r in selected};checkpoint(skipped=len(rows)-len(selected))
            for numbers,pdf in batches(self.path(document_id),[r['page'] for r in selected]):
                if stop.is_set():break
                with self.lock:self.job_pages[document_id]=numbers[0]
                checkpoint(batch={'first':numbers[0],'last':numbers[-1],'pages':len(numbers)})
                began=time.monotonic()
                try:pages,model=recognize_batch(pdf,api_key,len(numbers))
                except Exception as error:
                    with self.db() as db:
                        for number in numbers:db.execute("UPDATE pages SET error=?,updated_at=? WHERE document_id=? AND page=? AND revision=? AND reviewed=0",(str(error)[:500],now(),document_id,number,revisions[number]))
                    checkpoint(failed=job['failed']+len(numbers))
                    # Stop on credentials, credit, network or provider errors;
                    # do not keep submitting batches that may incur charges.
                    break
                for number,page in zip(numbers,pages):
                    with self.db() as db:
                        db.execute('BEGIN IMMEDIATE')
                        latest=db.execute('SELECT * FROM pages WHERE document_id=? AND page=?',(document_id,number)).fetchone()
                        if latest['revision']!=revisions[number] or latest['reviewed'] or latest['source']=='manual' or latest['text']!=latest['original_text']:continue
                        if latest['revision']>0:db.execute('INSERT OR REPLACE INTO revisions VALUES(?,?,?,?,?,?)',(document_id,number,latest['revision'],latest['text'],latest['reviewed'],now()))
                        db.execute("UPDATE pages SET text=?,original_text=?,source='ocr',confidence=NULL,engine='Mistral OCR',model_revision=?,processing_seconds=?,revision=revision+1,error='',updated_at=? WHERE document_id=? AND page=?",(page['markdown'],page['markdown'],model,round((time.monotonic()-began)/len(numbers),2),now(),document_id,number))
                    checkpoint(processed=job['processed']+1,currentPage=number)
            checkpoint(finishedAt=time.time(),batch=None)
            with self.db() as db:
                failures=db.execute("SELECT COUNT(*) FROM pages WHERE document_id=? AND error!=''",(document_id,)).fetchone()[0]
                db.execute('UPDATE documents SET status=?,error=? WHERE id=?',('paused' if stop.is_set() else 'attention' if failures else 'ready','Cloud OCR paused. Enter your key again to resume.' if stop.is_set() else f'{failures} pages need retry.' if failures else '',document_id))
        except Exception as error:
            checkpoint(resume=False)
            with self.db() as db:db.execute("UPDATE documents SET status='attention',error=? WHERE id=?",(str(error)[:500],document_id))
        finally:
            api_key=None
            with self.lock:self.jobs.pop(document_id,None);self.job_pages.pop(document_id,None)

    def _extract(self, document_id, stop, number, force_ocr, engine='auto'):
        document = self.document(document_id)
        fast_engine=cpu_ocr.automatic_engine() if engine=='auto' and document['language']!='eng' else None
        job=document.get('extraction_job',{}).copy()
        def checkpoint(**changes):
            job.update(changes)
            if stop.is_set() and not getattr(stop,'resume_after_restart',False):job['resume']=False
            with self.db() as db:db.execute('UPDATE documents SET job_json=? WHERE id=?',(json.dumps(job),document_id))
        try:
            import pypdfium2 as pdfium
            from PIL import ImageOps
            with self.db() as db:
                db.execute("UPDATE documents SET status='processing' WHERE id=?", (document_id,))
            for p in ([number] if number else range(1, document['pages'] + 1)):
                if stop.is_set():
                    break
                item = self.page(document_id, p)
                use_vision=engine in {'vision','paddle','layout','absir'} or engine=='auto' and not fast_engine and document['language']!='eng' and vision_available(vision_ocr.provider)
                backend={'absir':absir_ocr, 'layout':layout_ocr, 'paddle':fast_vision_ocr}.get(engine, vision_ocr)
                local_engine=fast_engine or (engine if engine in cpu_ocr.SPECS else None)
                target_engine=backend.model_id if use_vision else cpu_ocr.SPECS[local_engine]['model'] if local_engine else 'tesseract'
                target_revision=backend.revision if use_vision else cpu_ocr.SPECS[local_engine]['revision'] if local_engine else 'sauvola-v1' if 'ara' in document['language'] else ''
                current_engine=item['engine']==target_engine and item['model_revision']==target_revision
                if engine=='auto' and document['language']!='eng':
                    current_engine=current_engine or (item['engine']==absir_ocr.model_id and item['model_revision']==absir_ocr.revision) or (item['engine']==vision_ocr.model_id and item['model_revision']==vision_ocr.revision) or (item['engine']==layout_ocr.model_id and item['model_revision']==layout_ocr.revision) or item['engine']=='Mistral OCR' or (item['engine']==cpu_ocr.CONSENSUS_MODEL and item['model_revision']==cpu_ocr.CONSENSUS_REVISION)
                    if fast_engine:current_engine=current_engine or (item['engine']==cpu_ocr.SPECS[fast_engine]['model'] and item['model_revision']==cpu_ocr.SPECS[fast_engine]['revision'])
                if item['reviewed'] or item['source']=='manual' or item['text']!=item['original_text'] or (not force_ocr and item['source']!='pending' and not item['error'] and (item['source']!='ocr' or current_engine)):
                    checkpoint(skipped=job.get('skipped',0)+1)
                    continue
                # Whole-book upgrades target scan OCR, preserving usable embedded text.
                if force_ocr and number is None and item['source']=='embedded':
                    checkpoint(skipped=job.get('skipped',0)+1)
                    continue
                with self.lock:
                    self.job_pages[document_id] = p
                try:
                    started = time.monotonic()
                    engine_used, model_revision = '', ''
                    positions = []
                    with PDF_LOCK, pdfium.PdfDocument(str(self.path(document_id))) as pdf:
                        with closing(pdf[p - 1]) as leaf:
                            with closing(leaf.get_textpage()) as textpage:
                                text = textpage.get_text_range().replace('\r\n', '\n').strip()
                            source, confidence = 'embedded', None
                            if force_ocr or item['source']=='ocr' and not current_engine or not usable_embedded_text(text):
                                scale = min(300 / 72, 3500 / max(leaf.get_size()))
                                bitmap = leaf.render(scale=scale)
                                try:
                                    # Keep color and paper detail for the vision encoder.
                                    image = bitmap.to_pil().convert('RGB')
                                finally:
                                    bitmap.close()
                                source = 'ocr'
                    if source == 'ocr':
                        try:
                            if stop.is_set():
                                break
                            fast_result=None
                            if not fast_engine and engine=='auto' and use_vision and os.getenv('MIDAD_OCR_CPU_PREFLIGHT','0')=='1' and cpu_ocr.available('paddle-cpu'):
                                try:
                                    first=recognize(image,document['language'])
                                    second=cpu_ocr.recognize(image,'paddle-cpu',document['language'],stop)
                                    if cpu_ocr.agree(first,second):fast_result=(first[0],min(first[1],second[1]))
                                except (RuntimeError,ImportError,subprocess.TimeoutExpired):pass
                            if fast_result:
                                text,confidence=fast_result
                                engine_used,model_revision=cpu_ocr.CONSENSUS_MODEL,cpu_ocr.CONSENSUS_REVISION
                            elif fast_engine:
                                text,confidence=cpu_ocr.recognize(image,fast_engine,document['language'],stop,layout=positions)
                                engine_used,model_revision=cpu_ocr.SPECS[fast_engine]['model'],cpu_ocr.SPECS[fast_engine]['revision']
                            elif use_vision:
                                regional_retry=False
                                baseline_length=len(item['original_text'].strip())
                                if baseline_length<30 and item['source']=='ocr':
                                    with self.db() as db:
                                        baseline_length=max(baseline_length,db.execute('SELECT COALESCE(MAX(length(text)),0) FROM revisions WHERE document_id=? AND page=?',(document_id,p)).fetchone()[0])
                                try:
                                    if backend is layout_ocr:
                                        text,confidence,_=backend.recognize(image,stop=stop,progress=lambda current,total:checkpoint(region={'current':current,'total':total},currentPage=p))
                                    else:text, confidence, _ = backend.recognize(image,stop=stop)
                                except RuntimeError as exc:
                                    if engine=='auto' and backend is vision_ocr and not stop.is_set() and vision_available('paddle'):
                                        # A failed whole-page generation must not leave
                                        # the entire book without text. Retry readable
                                        # regions with the other installed recognizer.
                                        backend=layout_ocr
                                        text,confidence,_=backend.recognize(image,stop=stop,progress=lambda current,total:checkpoint(region={'current':current,'total':total},currentPage=p))
                                        regional_retry=True
                                    elif stop.is_set() or not str(exc).startswith('Vision OCR stopped') or not hasattr(backend,'recognize_regions'):
                                        raise
                                    else:
                                        text, confidence, _ = backend.recognize_regions(image,stop=stop)
                                        regional_retry=True
                                # Compare coverage only, never substitute previous OCR as model input.
                                if len(text.strip())<30:
                                    from PIL import ImageStat
                                    contrast=ImageStat.Stat(image.convert('L')).stddev[0]
                                    if not regional_retry and (baseline_length>80 or contrast>15) and hasattr(backend,'recognize_regions'):
                                        regional, confidence, _ = backend.recognize_regions(image,stop=stop)
                                        if len(regional.strip())>len(text.strip()):text=regional
                                    if baseline_length>80 and len(text.strip())<30:
                                        raise RuntimeError('OCR found too little text compared with the previous extraction. Previous text was kept; this page needs manual review or a different OCR engine.')
                                engine_used, model_revision = backend.model_id, backend.revision
                            elif engine in cpu_ocr.SPECS:
                                text,confidence=cpu_ocr.recognize(image,engine,document['language'],stop,layout=positions)
                                engine_used,model_revision=target_engine,target_revision
                            else:
                                gray = ImageOps.autocontrast(image.convert('L'))
                                try:
                                    text, confidence = recognize(gray, document['language'], layout=positions)
                                finally:
                                    gray.close()
                                engine_used = 'tesseract'
                                model_revision=target_revision
                        finally:
                            image.close()
                        if len(item['original_text'].strip())>80 and len(text.strip())<30:
                            raise RuntimeError('OCR found too little text compared with the previous extraction. Previous text was kept; try another engine or review the page manually.')
                    with self.db() as db:
                        db.execute('BEGIN IMMEDIATE')
                        latest = db.execute('SELECT revision,reviewed FROM pages WHERE document_id=? AND page=?', (document_id, p)).fetchone()
                        if latest['revision'] == item['revision'] and not latest['reviewed'] and item['revision'] > 0:
                            db.execute('INSERT OR REPLACE INTO revisions VALUES(?,?,?,?,?,?)', (document_id, p, item['revision'], item['text'], item['reviewed'], now()))
                        db.execute("UPDATE pages SET text=?,original_text=?,source=?,confidence=?,engine=?,model_revision=?,processing_seconds=?,revision=revision+1,error='',updated_at=? WHERE document_id=? AND page=? AND revision=? AND reviewed=0",
                                   (text, text, source, confidence, engine_used, model_revision, round(time.monotonic()-started,2), now(), document_id, p, item['revision']))
                        if db.execute('SELECT changes()').fetchone()[0]:
                            db.execute('UPDATE pages SET layout_json=? WHERE document_id=? AND page=?',
                                       (json.dumps({'version':1,'engine':engine_used,'spans':positions[:5000],'reviewed':False},ensure_ascii=False),document_id,p))
                    checkpoint(processed=job.get('processed',0)+1,region=None,currentPage=p)
                except Exception as exc:
                    if stop.is_set():
                        break
                    with self.db() as db:
                        db.execute("UPDATE pages SET error=?,updated_at=? WHERE document_id=? AND page=? AND revision=? AND reviewed=0", (str(exc)[:500], now(), document_id, p, item['revision']))
                    checkpoint(failed=job.get('failed',0)+1,region=None,currentPage=p)
                    if use_vision and (backend.model is None if backend is absir_ocr else not vision_available(backend.provider)):
                        break  # Missing model is actionable once; don't fail every remaining page.
            with self.db() as db:
                failures = db.execute("SELECT COUNT(*) FROM pages WHERE document_id=? AND error!=''", (document_id,)).fetchone()[0]
                db.execute('UPDATE documents SET status=?,error=? WHERE id=?', ('paused' if stop.is_set() else 'attention' if failures else 'ready', 'Paused. Resume extraction to continue.' if stop.is_set() else f'{failures} pages need extraction retry.' if failures else '', document_id))
            checkpoint(resume=bool(stop.is_set() and getattr(stop,'resume_after_restart',False)),finishedAt=time.time(),region=None)
        except Exception as exc:
            with self.db() as db:
                db.execute("UPDATE documents SET status='attention',error=? WHERE id=?", (str(exc)[:500], document_id))
        finally:
            with self.lock:
                self.jobs.pop(document_id, None)
                self.job_pages.pop(document_id, None)

    def save_page(self, document_id, number, text, revision, reviewed):
        self.page(document_id, number)
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            item = db.execute('SELECT * FROM pages WHERE document_id=? AND page=?', (document_id, number)).fetchone()
            if item['revision'] != revision:
                raise HTTPException(409, 'Page text changed in another tab or extraction job. Copy your draft and reload before saving.')
            db.execute('INSERT OR REPLACE INTO revisions VALUES(?,?,?,?,?,?)', (document_id, number, revision, item['text'], item['reviewed'], now()))
            db.execute("UPDATE pages SET text=?,reviewed=?,revision=revision+1,error=?,updated_at=?,source=CASE WHEN source='pending' THEN 'manual' ELSE source END WHERE document_id=? AND page=?",
                       (text, int(reviewed), '', now(), document_id, number))
        return self.page(document_id, number)


base_store = DocumentStore()
account_stores = {}
account_store_lock = threading.RLock()

def account_store(account_id):
    if not re.fullmatch(r'[a-f0-9]{32}',account_id):
        raise HTTPException(400,'Invalid account.')
    with account_store_lock:
        if account_id not in account_stores:
            account_stores[account_id]=DocumentStore(base_store.root/'accounts'/account_id)
        return account_stores[account_id]

class ScopedStore:
    def __getattr__(self,name):
        account=current_account.get()
        return getattr(account_store(account['id']) if account else base_store,name)

store = ScopedStore()
router = APIRouter(prefix='/api', tags=['documents'])

def resume_pending_extractions():
    """Resume durable requests on service restart, preserving explicit pauses."""
    if os.getenv('MIDAD_RESUME_OCR','1')!='1':return
    candidates=[base_store]
    folder=base_store.root/'accounts'
    if folder.exists():
        for path in folder.iterdir():
            if not re.fullmatch('[a-f0-9]{32}',path.name) or not (path/'library.sqlite3').exists():continue
            with closing(sqlite3.connect(path/'library.sqlite3')) as db:
                columns={r[1] for r in db.execute('PRAGMA table_info(documents)')}
                pending=db.execute("SELECT 1 FROM documents WHERE json_extract(job_json,'$.resume')=1 LIMIT 1").fetchone() if 'job_json' in columns else db.execute("SELECT 1 FROM documents WHERE status IN ('queued','processing') LIMIT 1").fetchone()
            if pending:candidates.append(account_store(path.name))
    for library in candidates:
        for document in library.listing():
            job=document.get('extraction_job',{})
            if job.get('resume') and job.get('engine')!='mistral':
                library.start(document['id'],page=job.get('page') if job.get('scope')=='page' else None,force_ocr=job.get('force_ocr',False),engine=job.get('engine','auto'))

def stop_extractions_for_restart():
    libraries=[base_store,*list(account_stores.values())]
    # Signal every account before waiting: another account may currently own
    # the shared GPU while the first worker is waiting for it.
    for library in libraries:
        with library.lock:
            for stop in library.jobs.values():stop.resume_after_restart=True;stop.set()
    for library in libraries:
        if library.executor is not None:
            library.executor.shutdown(wait=True)
            library.executor=None


class PageEdit(BaseModel):
    text: str = Field(max_length=100000)
    revision: int = Field(ge=0)
    reviewed: bool = False


class ProcessRequest(BaseModel):
    page: int | None = Field(default=None, ge=1)
    force_ocr: bool = False
    engine: Literal['auto','layout','vision','paddle','absir','tesseract','paddle-cpu','easyocr','easyocr-gpu'] | None = None

class CloudRequest(BaseModel):
    api_key:SecretStr
    consent:bool=False
    force_ocr:bool=False
    page:int | None=Field(default=None,ge=1)

class OCRPreviewRequest(BaseModel):
    page:int=Field(default=1,ge=1,le=100000)
    region:tuple[float,float,float,float] | None = None
    engines:list[Literal['tesseract','paddle-cpu','easyocr','easyocr-gpu','absir']]=Field(default=['tesseract','paddle-cpu','easyocr'],min_length=1,max_length=4)

preview_lock=threading.BoundedSemaphore(1)

@router.get('/library/ocr-engines')
def local_ocr_engines():
    return {'automatic_engine':cpu_ocr.automatic_engine() or 'vision-or-tesseract','engines':[{'id':'tesseract','name':'Tesseract best · CPU','available':bool(tesseract_path())},*[{'id':key,'name':spec['name'],'available':cpu_ocr.available(key)} for key,spec in cpu_ocr.SPECS.items()]]}

@router.post('/documents/{document_id}/ocr-preview')
def preview_ocr(document_id:str,body:OCRPreviewRequest):
    document=store.document(document_id)
    if body.page>document['pages']:raise HTTPException(404,'Page not found.')
    if body.region:
        left,top,right,bottom=body.region
        if not (0 <= left < right <= 1 and 0 <= top < bottom <= 1 and right-left>=.05 and bottom-top>=.05):
            raise HTTPException(400,'Select at least 5% of the page in each direction.')
    if not preview_lock.acquire(blocking=False):raise HTTPException(409,'Another OCR comparison is running. Wait for it to finish.')
    image=None
    try:
        import pypdfium2 as pdfium
        with PDF_LOCK,pdfium.PdfDocument(str(store.path(document_id))) as pdf,closing(pdf[body.page-1]) as leaf:
            bitmap=leaf.render(scale=min(300/72,3500/max(leaf.get_size())))
            try:image=bitmap.to_pil().convert('RGB')
            finally:bitmap.close()
        if body.region:
            box=tuple(round(value * image.size[i%2]) for i,value in enumerate(body.region))
            if min(box[2]-box[0],box[3]-box[1])<16:
                raise HTTPException(400,'Select a larger region.')
            full=image
            image=full.crop(box)
            full.close()
        results=[]
        for engine in dict.fromkeys(body.engines):
            began=time.monotonic()
            try:
                if engine=='absir':
                    text,confidence,_=absir_ocr.recognize(image)
                elif engine=='tesseract':
                    text,confidence=recognize(image,document['language'])
                else:
                    text,confidence=cpu_ocr.recognize(image,engine,document['language'])
                results.append({'engine':engine,'text':text,'confidence':confidence,'seconds':round(time.monotonic()-began,2)})
            except (RuntimeError,ImportError,TimeoutError,subprocess.TimeoutExpired) as error:
                results.append({'engine':engine,'error':str(error)[:300],'seconds':round(time.monotonic()-began,2)})
        return {'page':body.page,'results':results,'saved':False}
    finally:
        if image is not None:image.close()
        preview_lock.release()


class Metadata(BaseModel):
    title: str = Field(min_length=1, max_length=240)


@router.get('/library/backup')
def library_backup():
    """A consistent SQLite snapshot plus the exact originals it references."""
    temporary = tempfile.TemporaryDirectory(prefix='midad-library-backup-')
    directory = Path(temporary.name)
    try:
        with store.lock:
            with store.db() as source, closing(sqlite3.connect(directory / 'library.sqlite3')) as snapshot:
                source.backup(snapshot)
                ids = [r[0] for r in snapshot.execute('SELECT id FROM documents')]
            archive = directory / 'midad-pdf-library.zip'
            with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as output:
                output.write(directory / 'library.sqlite3', 'library.sqlite3')
                for document_id in ids:
                    output.write(store.path(document_id), 'originals/' + document_id + '.pdf')
                output.writestr('RESTORE.txt', 'Midad PDF library backup. Contains original PDFs, page text, correction history and metadata.\nStop the document service. Extract into a NEW folder and set MIDAD_DATA_DIR to that folder before restarting.\nBrowser notes/highlights/progress are separate: export and restore the Settings JSON backup.\n')
        return FileResponse(archive, media_type='application/zip', filename='midad-pdf-library.zip', headers={'Cache-Control':'no-store'}, background=BackgroundTask(temporary.cleanup))
    except Exception:
        temporary.cleanup()
        raise


@router.get('/documents')
def documents():
    return {'documents': store.listing(), 'ocr_available': bool(tesseract_path()) or vision_available() or bool(cpu_ocr.automatic_engine()), 'vision_ocr_available': vision_available(), 'ocr_model': OCR_MODEL_ID, 'max_bytes': MAX_BYTES, 'max_pages': MAX_PAGES}


@router.post('/documents')
async def upload(file: UploadFile = File(...), language: str = Form('ara+eng')):
    temp = store.root / ('.upload-' + uuid.uuid4().hex)
    try:
        size = 0
        with temp.open('wb') as output:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_BYTES:
                    raise HTTPException(413, 'Maximum PDF size is 100 MB.')
                output.write(chunk)
        document, created = await asyncio.to_thread(store.import_pdf, temp, file.filename or 'book.pdf', language)
        if created:
            document = store.start(document['id'])
        return {'document': document, 'duplicate': not created}
    finally:
        temp.unlink(missing_ok=True)
        await file.close()


class BundledRequest(BaseModel):
    extract: bool = True

@router.post('/documents/bundled/{document_id}')
async def bundled(document_id: str, body: BundledRequest | None = None):
    books = {'ajurrumiyya-1866': 'Al-Ajurrumiyyah', 'dimyati-waraqat-1315': 'Al-Dimyati on Al-Waraqat'}
    if document_id not in books:
        raise HTTPException(404, 'Bundled book not found.')
    path = ROOT / 'www/assets/books' / (document_id + '.pdf')
    document, _ = await asyncio.to_thread(store.import_pdf, path, path.name, 'ara+eng', document_id, books[document_id])
    return {'document': store.start(document['id']) if body is None or body.extract else document}

text_layer_gate = threading.BoundedSemaphore(1)

@router.post('/documents/{document_id}/pages/{number}/prepare')
def prepare_page(document_id: str, number: int):
    store.page(document_id,number)
    if not text_layer_gate.acquire(blocking=False):
        raise HTTPException(429, 'Another page is being prepared. Wait a moment, then retry.')
    try: return store.prepare_page(document_id,number)
    finally: text_layer_gate.release()


@router.get('/documents/{document_id}')
def document(document_id: str):
    return store.document(document_id)


@router.get('/documents/{document_id}/file', response_class=FileResponse)
def original(document_id: str):
    item = store.document(document_id)
    return FileResponse(store.path(document_id), media_type='application/pdf', filename=item['filename'], content_disposition_type='inline', headers={'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff'})


@router.get('/documents/{document_id}/thumbnail')
def thumbnail(document_id: str):
    import pypdfium2 as pdfium
    target = store.root / (document_id + '.png')
    original = store.path(document_id)
    if not target.exists():
        with PDF_LOCK, pdfium.PdfDocument(str(original)) as pdf:
            with closing(pdf[0]) as page:
                bitmap = page.render(scale=260 / max(page.get_size()))
                try:
                    bitmap.to_pil().save(target)
                finally:
                    bitmap.close()
    return FileResponse(target, media_type='image/png', headers={'Cache-Control': 'private, max-age=86400'})


@router.post('/documents/{document_id}/process')
def process(document_id: str, body: ProcessRequest):
    return store.start(document_id, body.page, body.force_ocr, body.engine)

@router.post('/documents/{document_id}/cloud-ocr')
def cloud_process(document_id:str,body:CloudRequest):
    if os.getenv('MIDAD_ALLOW_CLOUD_OCR','1')!='1':raise HTTPException(503,'Cloud OCR is disabled in this service configuration.')
    if not current_account.get():raise HTTPException(401,'Sign in before connecting a cloud OCR provider.')
    if not body.consent:raise HTTPException(400,'Explicit approval is required before sending this book to Mistral.')
    key=body.api_key.get_secret_value().strip()
    if not 10<=len(key)<=512 or any(ord(c)<33 or ord(c)>126 for c in key):raise HTTPException(400,'Enter a valid Mistral API key.')
    return store.start(document_id,page=body.page,force_ocr=body.force_ocr,engine='mistral',cloud_key=key)


@router.post('/documents/{document_id}/pause')
def pause(document_id: str):
    store.document(document_id)
    with store.lock:
        if document_id in store.jobs:
            store.jobs[document_id].set()
        with store.db() as db:db.execute("UPDATE documents SET job_json=json_set(job_json,'$.resume',json('false')) WHERE id=?",(document_id,))
    return {'ok': True}

@router.get('/documents/{document_id}/extraction')
def extraction_report(document_id:str):
    document=store.document(document_id)
    with store.db() as db:
        rows=db.execute('SELECT page,source,reviewed,error,engine,processing_seconds,length(text) characters FROM pages WHERE document_id=? ORDER BY page',(document_id,)).fetchall()
    counts={'complete':sum(r['source']!='pending' and not r['error'] for r in rows),'reviewed':sum(bool(r['reviewed']) for r in rows),'failed':sum(bool(r['error']) for r in rows),'pending':sum(r['source']=='pending' and not r['error'] for r in rows)}
    timings=[r['processing_seconds'] for r in rows if r['processing_seconds'] and not r['error']]
    return {'document':document,'counts':counts,'remainingSeconds':round(sum(timings)/len(timings)*counts['pending']) if timings else None,'pages':[dict(r) for r in rows[:300]],'pagePreviewLimit':300}


@router.patch('/documents/{document_id}')
def metadata(document_id: str, body: Metadata):
    store.document(document_id)
    if not body.title.strip():
        raise HTTPException(400, 'Enter a title.')
    with store.db() as db:
        db.execute('UPDATE documents SET title=? WHERE id=?', (body.title.strip(), document_id))
    return store.document(document_id)


@router.delete('/documents/{document_id}')
def delete(document_id: str):
    path = store.path(document_id)
    with store.lock:
        if document_id in store.jobs:
            raise HTTPException(409, 'Pause extraction and wait for it to stop before deleting this book.')
        with store.db() as db:
            db.execute('DELETE FROM revisions WHERE document_id=?', (document_id,))
            db.execute('DELETE FROM documents WHERE id=?', (document_id,))
        path.unlink(missing_ok=True)
        (store.root / (document_id + '.png')).unlink(missing_ok=True)
    return {'ok': True}


@router.get('/documents/{document_id}/pages/{number}')
def page(document_id: str, number: int):
    return store.page(document_id, number)


@router.put('/documents/{document_id}/pages/{number}')
def edit(document_id: str, number: int, body: PageEdit):
    return store.save_page(document_id, number, body.text, body.revision, body.reviewed)


@router.get('/documents/{document_id}/pages/{number}/history')
def history(document_id: str, number: int):
    store.page(document_id, number)
    with store.db() as db:
        return {'revisions': [dict(r) for r in db.execute('SELECT revision,text,reviewed,at FROM revisions WHERE document_id=? AND page=? ORDER BY revision DESC LIMIT 30', (document_id, number))]}


@router.get('/library/search')
def library_search(q:str=Query(default='',max_length=200),mode:Literal['all','any','phrase','prefix']='all',reviewed_only:bool=False,limit:int=Query(default=30,ge=1,le=100),offset:int=Query(default=0,ge=0,le=100000)):
    return book_search.search_pages(store,q,mode,reviewed_only=reviewed_only,limit=limit,offset=offset)


@router.get('/documents/{document_id}/search')
def search(document_id:str,q:str=Query(default='',max_length=200),mode:Literal['all','any','phrase','prefix']='all',reviewed_only:bool=False):
    store.document(document_id)
    return book_search.search_pages(store,q,mode,document_id,reviewed_only,limit=100)


@router.get('/documents/{document_id}/study-passages')
def study_passages(document_id:str,start:int=Query(default=1,ge=1,le=100000),end:int=Query(default=10,ge=1,le=100000),reviewed_only:bool=True):
    item=store.document(document_id)
    if end<start or end-start>=100:raise HTTPException(400,'Choose a range of 1–100 PDF pages.')
    with store.db() as db:
        rows=db.execute("SELECT page,text,reviewed,source FROM pages WHERE document_id=? AND page BETWEEN ? AND ? AND text<>'' AND (?=0 OR reviewed=1) ORDER BY page",(document_id,start,end,int(reviewed_only))).fetchall()
    return {'title':item['title'],'passages':[{'page':r['page'],'text':r['text'][:20000],'reviewed':bool(r['reviewed']),'source':r['source']} for r in rows]}


@router.get('/documents/{document_id}/export')
def export(document_id: str, format: str = 'txt'):
    item = store.document(document_id)
    with store.db() as db:
        pages = [dict(r) for r in db.execute('SELECT * FROM pages WHERE document_id=? ORDER BY page', (document_id,))]
    if format == 'json':
        data = json.dumps({'format': 'midad-document', 'version': 1, 'document': item, 'pages': pages}, ensure_ascii=False, indent=2)
        media, extension = 'application/json', 'json'
    elif format in {'txt', 'md'}:
        data = f"{item['title']}\nOriginal SHA-256: {item['sha256']}\n\n" + '\n\n'.join(
            f"{'## ' if format == 'md' else ''}Page {p['page']} · {p['source']} · {'reviewed' if p['reviewed'] else 'not reviewed'}\n{p['text']}" for p in pages)
        media, extension = 'text/plain; charset=utf-8', format
    else:
        raise HTTPException(400, 'Choose txt, md or json.')
    return Response(data, media_type=media, headers={'Content-Disposition': f'attachment; filename="{document_id}.{extension}"', 'Cache-Control': 'no-store'})
