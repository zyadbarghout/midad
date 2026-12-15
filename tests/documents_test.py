"""Real PDF ingestion / OCR, correction conflicts, resume and original integrity."""
import hashlib
import io
import json
import os
import tempfile
import time
import threading
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

# Importing the app must never touch a user's running library during tests.
_api_directory=tempfile.TemporaryDirectory(prefix='midad-api-test-')
os.environ['MIDAD_DATA_DIR']=_api_directory.name

from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
from voice_service.documents import DocumentStore, normalize, tesseract_path, OCR_MODEL_ID
from voice_service.app import app


def digital_pdf(path):
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject({NameObject('/Type'):NameObject('/Font'), NameObject('/Subtype'):NameObject('/Type1'), NameObject('/BaseFont'):NameObject('/Helvetica')})
    page[NameObject('/Resources')] = DictionaryObject({NameObject('/Font'):DictionaryObject({NameObject('/F1'):writer._add_object(font)})})
    stream=DecodedStreamObject();stream.set_data(b'BT /F1 20 Tf 50 700 Td (Midad digital PDF sample. Searchable knowledge.) Tj ET')
    page[NameObject('/Contents')] = writer._add_object(stream)
    writer.add_outline_item('First chapter',0)
    writer.write(path)


def wait(store, document_id):
    end=time.monotonic()+60
    while document_id in store.jobs and time.monotonic()<end:
        time.sleep(.05)
    if document_id in store.jobs:
        raise AssertionError('Extraction exceeded test timeout')


class DocumentsTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name)
        self.store=DocumentStore(self.root/'store')
        self.digital=self.root/'digital.pdf';digital_pdf(self.digital)

    def tearDown(self):
        self.store.executor.shutdown(wait=True)
        self.temp.cleanup()

    def test_whole_book_job_counts_every_page_and_persists_scope(self):
        writer=PdfWriter()
        for _ in range(4):writer.add_blank_page(width=320,height=420)
        path=self.root/'four-pages.pdf';writer.write(path);item,_=self.store.import_pdf(path,'Four pages.pdf','ara')
        self.store.save_page(item['id'],1,'A checked manual transcription',0,True)
        with patch('voice_service.documents.layout_ocr.recognize',return_value=('Actual recognized text from a scan region.',None,1.0)) as recognize:
            self.store.start(item['id'],engine='layout');wait(self.store,item['id'])
            self.assertEqual(recognize.call_count,3)
        document=self.store.document(item['id']);job=document['extraction_job']
        self.assertEqual(job['scope'],'book');self.assertEqual(job['processed'],3);self.assertEqual(job['skipped'],1);self.assertFalse(job['resume']);self.assertEqual(document['done'],4)
        self.assertEqual(self.store.page(item['id'],1)['text'],'A checked manual transcription')
        reopened=DocumentStore(self.store.root)
        try:self.assertEqual(reopened.document(item['id'])['extraction_job'],job)
        finally:reopened.executor.shutdown(wait=True)

    def test_whole_book_failures_are_reported_without_losing_other_pages(self):
        writer=PdfWriter()
        for _ in range(3):writer.add_blank_page(width=320,height=420)
        path=self.root/'mixed-results.pdf';writer.write(path);item,_=self.store.import_pdf(path,'Results.pdf','ara')
        # Simulate a working backend with one bad page even on a machine
        # without the optional model weights. A missing backend stops the job.
        with patch('voice_service.documents.vision_available',return_value=True),patch('voice_service.documents.layout_ocr.recognize',side_effect=[('First page text.',None,1),RuntimeError('Unreadable scan'),('Third page text.',None,1)]):
            self.store.start(item['id'],engine='layout');wait(self.store,item['id'])
        document=self.store.document(item['id']);self.assertEqual(document['status'],'attention');self.assertEqual(document['extraction_job']['processed'],2);self.assertEqual(document['extraction_job']['failed'],1)
        self.assertTrue(self.store.page(item['id'],2)['error']);self.assertEqual(self.store.page(item['id'],3)['text'],'Third page text.')

    def test_automatic_local_ocr_falls_back_to_regions_when_whole_page_generation_fails(self):
        writer=PdfWriter();writer.add_blank_page(width=320,height=420);path=self.root/'fallback.pdf';writer.write(path)
        item,_=self.store.import_pdf(path,'Fallback.pdf','ara')
        with patch('voice_service.cpu_ocr.automatic_engine',return_value=None),patch('voice_service.documents.vision_ocr.recognize',side_effect=RuntimeError('Vision OCR stopped before completing this page')),patch('voice_service.documents.layout_ocr.recognize',return_value=('Recognized local fallback text.',None,1)),patch('voice_service.documents.vision_available',return_value=True):
            self.store.start(item['id'],engine='auto');wait(self.store,item['id'])
        page=self.store.page(item['id'],1);self.assertEqual(page['text'],'Recognized local fallback text.');self.assertIn('text-region',page['engine']);self.assertEqual(page['error'],'')

    def test_broken_pdf_character_maps_trigger_ocr_instead_of_becoming_searchable_garbage(self):
        from voice_service.documents import usable_embedded_text
        self.assertFalse(usable_embedded_text('\ufffd'*30));self.assertFalse(usable_embedded_text('\ue000'*30));self.assertFalse(usable_embedded_text('(cid:23) (cid:42) (cid:99)'))
        self.assertTrue(usable_embedded_text('A useful printed passage.'));self.assertTrue(usable_embedded_text('هذا نص عربي قابل للقراءة'))

    def test_restart_resumes_a_persisted_whole_book_request(self):
        from voice_service import documents
        item,_=self.store.import_pdf(self.digital,'Restart.pdf','eng')
        with self.store.db() as db:db.execute("UPDATE documents SET status='processing',job_json=? WHERE id=?",(json.dumps({'resume':True,'scope':'book','engine':'auto'}),item['id']))
        reopened=DocumentStore(self.store.root)
        try:
            self.assertEqual(reopened.document(item['id'])['status'],'paused')
            with patch.object(documents,'base_store',reopened),patch.dict(os.environ,{'MIDAD_RESUME_OCR':'1'}):documents.resume_pending_extractions();wait(reopened,item['id'])
            self.assertEqual(reopened.document(item['id'])['done'],1);self.assertEqual(reopened.page(item['id'],1)['source'],'embedded')
        finally:reopened.executor.shutdown(wait=True)

    def test_explicit_pauses_and_cloud_jobs_are_not_automatically_resubmitted(self):
        from voice_service import documents
        item,_=self.store.import_pdf(self.digital,'Paused.pdf','eng')
        for job in [{'resume':False,'scope':'book','engine':'auto'},{'resume':True,'scope':'book','engine':'mistral'}]:
            with self.store.db() as db:db.execute("UPDATE documents SET status='paused',job_json=? WHERE id=?",(json.dumps(job),item['id']))
            with patch.object(documents,'base_store',self.store),patch.object(self.store,'start') as start,patch.dict(os.environ,{'MIDAD_RESUME_OCR':'1'}):documents.resume_pending_extractions();start.assert_not_called()

    def test_digital_extraction_dedup_outline_and_immutable_original(self):
        item,created=self.store.import_pdf(self.digital,'../../suspicious.pdf')
        self.assertTrue(created);self.assertEqual(item['outline'][0]['page'],1)
        duplicate,created=self.store.import_pdf(self.digital,'renamed.pdf')
        self.assertFalse(created);self.assertEqual(item['id'],duplicate['id'])
        self.store.start(item['id']);wait(self.store,item['id'])
        page=self.store.page(item['id'],1)
        self.assertEqual(page['source'],'embedded');self.assertIn('Searchable knowledge',page['text'])
        edited=self.store.save_page(item['id'],1,'Corrected text',page['revision'],True)
        self.assertEqual(edited['text'],'Corrected text');self.assertTrue(edited['reviewed'])
        self.assertEqual(hashlib.sha256(self.store.path(item['id']).read_bytes()).hexdigest(),item['sha256'])
        with self.assertRaises(HTTPException) as conflict:
            self.store.save_page(item['id'],1,'Stale edit',page['revision'],False)
        self.assertEqual(conflict.exception.status_code,409)

        with self.assertRaises(HTTPException):self.store.start(item['id'],page=1,force_ocr=True)
        self.store.start(item['id']);wait(self.store,item['id'])
        self.assertEqual(self.store.page(item['id'],1)['text'],'Corrected text')
        with self.store.db() as db:self.assertEqual(db.execute('SELECT COUNT(*) FROM revisions').fetchone()[0],1)

    def test_conflicting_fixed_id_keeps_original_pdf_and_saved_text(self):
        item,_=self.store.import_pdf(self.digital,'Original.pdf',fixed_id='ajurrumiyya-1866')
        self.store.save_page(item['id'],1,'Checked transcription',0,True)
        other=self.root/'different.pdf';writer=PdfWriter();writer.add_blank_page(width=320,height=420);writer.write(other)
        with self.assertRaises(HTTPException) as conflict:
            self.store.import_pdf(other,'Different.pdf',fixed_id=item['id'])
        self.assertEqual(conflict.exception.status_code,409)
        self.assertEqual(self.store.path(item['id']).read_bytes(),self.digital.read_bytes())
        self.assertEqual(self.store.page(item['id'],1)['text'],'Checked transcription')

    def test_vision_upgrade_preserves_corrections_history_and_embedded_text(self):
        item,_=self.store.import_pdf(self.digital,'upgrade.pdf','ara')
        self.store.start(item['id']);wait(self.store,item['id'])
        with patch('voice_service.documents.vision_ocr.recognize',return_value=('Better Arabic scan text with complete coverage',None,1.5)) as vision:
            self.store.start(item['id'],force_ocr=True,engine='vision');wait(self.store,item['id'])
            vision.assert_not_called()  # Whole-book upgrades keep embedded PDF text.
            self.store.start(item['id'],page=1,force_ocr=True,engine='vision');wait(self.store,item['id'])
            result=self.store.page(item['id'],1)
            self.assertEqual(result['engine'],OCR_MODEL_ID);self.assertIsNone(result['confidence'])
            self.assertEqual(result['text'],'Better Arabic scan text with complete coverage');self.assertTrue(result['model_revision'])
        with self.store.db() as db:
            self.assertIn('Searchable knowledge',db.execute('SELECT text FROM revisions WHERE document_id=? AND page=1 ORDER BY revision DESC',(item['id'],)).fetchone()[0])
        self.store.save_page(item['id'],1,'Unreviewed manual correction',result['revision'],False)
        with patch('voice_service.documents.vision_ocr.recognize') as vision:
            self.store.start(item['id'],force_ocr=True,engine='vision');wait(self.store,item['id'])
            vision.assert_not_called()
            with self.assertRaises(HTTPException):self.store.start(item['id'],page=1,force_ocr=True)
        self.assertEqual(self.store.page(item['id'],1)['text'],'Unreviewed manual correction')

    def test_failed_vision_retry_keeps_previous_text(self):
        item,_=self.store.import_pdf(self.digital,'failure.pdf','ara')
        self.store.start(item['id']);wait(self.store,item['id'])
        original=self.store.page(item['id'],1)
        with patch('voice_service.documents.vision_ocr.recognize',side_effect=RuntimeError('Vision OCR stopped before completing this page')):
            self.store.start(item['id'],page=1,force_ocr=True,engine='vision');wait(self.store,item['id'])
        result=self.store.page(item['id'],1)
        self.assertEqual(result['text'],original['text']);self.assertEqual(result['revision'],original['revision'])
        self.assertIn('stopped before completing',result['error'])

    def test_paused_upgrade_resumes_old_ocr_and_keeps_completed_new_pages(self):
        writer=PdfWriter();writer.append(self.digital);writer.append(self.digital)
        path=self.root/'two.pdf';writer.write(path)
        item,_=self.store.import_pdf(path,'two.pdf','ara')
        with self.store.db() as db:
            db.execute("UPDATE pages SET source='ocr',text='Old OCR',original_text='Old OCR',engine='tesseract',revision=1 WHERE document_id=?",(item['id'],))
        calls=[]
        def recognition(image,**kwargs):
            calls.append(True)
            if len(calls)==1:self.store.jobs[item['id']].set()
            return ('Upgraded page transcription number '+str(len(calls)),None,1.0)
        with patch('voice_service.documents.vision_ocr.recognize',side_effect=recognition):
            self.store.start(item['id'],force_ocr=True,engine='vision');wait(self.store,item['id'])
            self.assertEqual(self.store.document(item['id'])['status'],'paused')
            self.assertEqual(self.store.page(item['id'],1)['text'],'Upgraded page transcription number 1')
            self.assertEqual(self.store.page(item['id'],2)['engine'],'tesseract')
            self.store.start(item['id']);wait(self.store,item['id'])
        self.assertEqual(len(calls),2)
        self.assertEqual(self.store.page(item['id'],1)['text'],'Upgraded page transcription number 1')
        self.assertEqual(self.store.page(item['id'],2)['text'],'Upgraded page transcription number 2')
        self.assertEqual(self.store.document(item['id'])['ocr_engine'],'vision')
        self.assertEqual(self.store.document(item['id'])['status'],'ready')

    def test_live_job_remains_active_if_another_store_runs_restart_recovery(self):
        item,_=self.store.import_pdf(self.digital,'live.pdf','ara')
        entered,release=threading.Event(),threading.Event()
        def recognition(image,**kwargs):
            entered.set();release.wait(10)
            return ('Live job completed with a full transcription',None,1)
        with patch('voice_service.documents.vision_ocr.recognize',side_effect=recognition):
            self.store.start(item['id'],page=1,force_ocr=True,engine='vision')
            self.assertTrue(entered.wait(5))
            other=DocumentStore(self.store.root)
            try:
                live=self.store.document(item['id'])
                self.assertTrue(live['job_active']);self.assertEqual(live['status'],'processing')
            finally:
                release.set();other.executor.shutdown(wait=True)
            wait(self.store,item['id'])
        self.assertEqual(self.store.page(item['id'],1)['text'],'Live job completed with a full transcription')
        self.assertFalse(self.store.document(item['id'])['job_active'])

    def test_short_vision_result_retries_regions_and_preserves_text_if_still_incomplete(self):
        item,_=self.store.import_pdf(self.digital,'regions.pdf','ara')
        old='Previous OCR with many words. '*10
        with self.store.db() as db:
            db.execute("UPDATE pages SET source='ocr',text=?,original_text=?,engine='tesseract',revision=1 WHERE document_id=?",(old,old,item['id']))
        with patch('voice_service.documents.vision_ocr.recognize',return_value=('X',None,1)),patch('voice_service.documents.vision_ocr.recognize_regions',return_value=('X',None,1)) as regional:
            self.store.start(item['id'],page=1,force_ocr=True,engine='vision');wait(self.store,item['id'])
            regional.assert_called_once()
        self.assertEqual(self.store.page(item['id'],1)['text'],old)
        self.assertIn('too little text',self.store.page(item['id'],1)['error'])
        recovered='Recovered text from the two separate image regions.'
        with patch('voice_service.documents.vision_ocr.recognize',return_value=('X',None,1)),patch('voice_service.documents.vision_ocr.recognize_regions',return_value=(recovered,None,1)):
            self.store.start(item['id'],page=1,force_ocr=True,engine='vision');wait(self.store,item['id'])
        self.assertEqual(self.store.page(item['id'],1)['text'],recovered)
        self.assertFalse(self.store.page(item['id'],1)['error'])

    def test_long_vision_job_does_not_block_another_digital_book(self):
        first,_=self.store.import_pdf(self.digital,'long.pdf','ara')
        writer=PdfWriter();writer.append(self.digital);writer.add_metadata({'/Title':'Independent digital book'})
        path=self.root/'other.pdf';writer.write(path)
        second,_=self.store.import_pdf(path,'other.pdf','eng')
        entered,release=threading.Event(),threading.Event()
        def recognition(image,**kwargs):
            entered.set();release.wait(10)
            return ('Complete transcription of the long running page.',None,1)
        with patch('voice_service.documents.vision_ocr.recognize',side_effect=recognition):
            self.store.start(first['id'],page=1,force_ocr=True,engine='vision')
            self.assertTrue(entered.wait(5))
            try:
                self.store.start(second['id'])
                deadline=time.monotonic()+3
                while second['id'] in self.store.jobs and time.monotonic()<deadline:time.sleep(.03)
                self.assertNotIn(second['id'],self.store.jobs,'Digital extraction must not wait for the GPU book')
                self.assertIn('Searchable knowledge',self.store.page(second['id'],1)['text'])
                self.assertTrue(self.store.document(first['id'])['job_active'])
            finally:
                release.set()
            wait(self.store,first['id'])

    @unittest.skipUnless(tesseract_path(),'Install local OCR to run real scanned PDF check')
    def test_real_scanned_pdf_ocr(self):
        image=Image.new('RGB',(1600,1100),'white');draw=ImageDraw.Draw(image)
        font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',58)
        draw.text((110,220),'Midad scanned document',fill='black',font=font)
        draw.text((110,330),'Reading and taking notes.',fill='black',font=font)
        scan=self.root/'scan.pdf';image.save(scan,'PDF',resolution=150)
        item,_=self.store.import_pdf(scan,'scan.pdf','eng');self.store.start(item['id']);wait(self.store,item['id'])
        page=self.store.page(item['id'],1)
        self.assertEqual(page['source'],'ocr');self.assertIn('Midad scanned document',page['text']);self.assertGreater(page['confidence'],80)

    def test_invalid_encrypted_and_bad_paths(self):
        bad=self.root/'bad.pdf';bad.write_text('not a pdf')
        with self.assertRaises(HTTPException):self.store.import_pdf(bad,'bad.pdf')
        writer=PdfWriter();writer.add_blank_page(width=100,height=100);writer.encrypt('secret');encrypted=self.root/'locked.pdf';writer.write(encrypted)
        with self.assertRaises(HTTPException) as error:self.store.import_pdf(encrypted,'locked.pdf')
        self.assertIn('Password',error.exception.detail)
        with self.assertRaises(HTTPException):self.store.path('../outside')
        with self.assertRaises(HTTPException):self.store.import_pdf(self.digital,'book.pdf','invalid')

    def test_restart_marks_interrupted_work_resumable(self):
        item,_=self.store.import_pdf(self.digital,'book.pdf')
        with self.store.db() as db:db.execute("UPDATE documents SET status='processing' WHERE id=?",(item['id'],))
        recovered=DocumentStore(self.store.root)
        try:
            self.assertEqual(recovered.document(item['id'])['status'],'paused')
            recovered.start(item['id']);wait(recovered,item['id'])
            self.assertEqual(recovered.document(item['id'])['done'],1)
        finally:recovered.executor.shutdown()

    def test_api_upload_edit_search_export_ranges_and_origin(self):
        with patch('voice_service.documents.store',self.store),TestClient(app) as client:
            response=client.post('/api/documents',files={'file':('sample.pdf',self.digital.read_bytes(),'application/pdf')},data={'language':'eng'})
            self.assertEqual(response.status_code,200,response.text);item=response.json()['document'];base='/api/documents/'+item['id'];wait(self.store,item['id'])
            self.assertTrue(client.post('/api/documents',files={'file':('copy.pdf',self.digital.read_bytes())}).json()['duplicate'])
            page=client.get(base+'/pages/1').json()
            saved=client.put(base+'/pages/1',json={'revision':page['revision'],'text':'إِنَّ العِلْمَ نُورٌ','reviewed':True})
            self.assertEqual(saved.status_code,200)
            self.assertEqual(len(client.get(base+'/search',params={'q':'العلم نور'}).json()['results']),1)
            self.assertIn('إِنَّ',client.get(base+'/export?format=txt').text)
            self.assertEqual(client.get(base+'/export?format=json').json()['pages'][0]['reviewed'],1)
            self.assertEqual(len(client.get(base+'/pages/1/history').json()['revisions']),1)
            original=client.get(base+'/file',headers={'Range':'bytes=0-4'})
            self.assertEqual(original.status_code,206);self.assertEqual(original.content,b'%PDF-')
            self.assertEqual(client.get(base+'/thumbnail').status_code,200)
            backup=client.get('/api/library/backup')
            self.assertEqual(backup.status_code,200)
            with zipfile.ZipFile(io.BytesIO(backup.content)) as archive:
                self.assertIn('library.sqlite3',archive.namelist())
                self.assertEqual(archive.read('originals/'+item['id']+'.pdf'),self.digital.read_bytes())
                self.assertIsNone(archive.testzip())
            self.assertEqual(client.patch(base,json={'title':'New title'}).status_code,200)
            self.assertEqual(client.delete(base,headers={'Origin':'https://untrusted.example'}).status_code,403)
            self.assertEqual(client.delete(base).status_code,200)
            self.assertEqual(client.get(base+'/file').status_code,404)

    def test_arabic_search_ignores_diacritics_and_alef_variants(self):
        self.assertEqual(normalize('إِنَّ العِلْمَ نُورٌ'),normalize('ان العلم نور'))


if __name__=='__main__':unittest.main()
