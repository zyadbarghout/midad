import json,os,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
_root=tempfile.TemporaryDirectory(prefix='midad-search-tests-');os.environ['MIDAD_DATA_DIR']=_root.name
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from voice_service import documents,book_search,catalog

class SearchQuizTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name)
        self.store=documents.DocumentStore(self.root/'alice');self.other=documents.DocumentStore(self.root/'bob')
        writer=PdfWriter()
        for _ in range(3):writer.add_blank_page(width=300,height=400)
        writer.write(self.root/'source.pdf');self.doc,_=self.store.import_pdf(self.root/'source.pdf','source.pdf','ara')
        with self.store.db() as db:
            for page,text in [(1,'الأَرْبَعُون النَّوَوِيَّة إلى يحيى كتاب الحديث'),(2,'A long introduction. '*100+'Knowledge follows careful reading and daily review.'),(3,'Daily reading builds knowledge.')]:
                db.execute("UPDATE pages SET text=?,original_text=?,reviewed=?,source='embedded' WHERE document_id=? AND page=?",(text,text,int(page==1),self.doc['id'],page))
        self.patched=patch.object(documents,'store',self.store);self.patched.start();app=FastAPI();app.include_router(documents.router);self.client=TestClient(app)
    def tearDown(self):
        self.patched.stop();self.store.executor.shutdown();self.other.executor.shutdown();self.temp.cleanup()
    def test_arabic_normalization_boolean_phrase_prefix_and_literal_queries(self):
        find=lambda q,mode='all':book_search.search_pages(self.store,q,mode)
        self.assertEqual(find('الاربعون النووية')['total'],1);self.assertEqual(find('الي يحيي')['total'],1)
        self.assertEqual(find('knowledge reading')['total'],2)
        self.assertEqual(find('knowledge reading','phrase')['total'],0)
        self.assertEqual(find('careful reading','phrase')['total'],1)
        self.assertEqual(find('know read','prefix')['total'],2)
        self.assertEqual(find('missing careful','any')['total'],1)
        self.assertEqual(find('*:* OR ) "')['total'],0)
    def test_corrections_deletions_and_search_context_refresh_without_rebuilding_library(self):
        result=book_search.search_pages(self.store,'Knowledge follows');self.assertEqual(result['total'],1)
        self.assertIn('Knowledge follows',result['results'][0]['excerpt']);self.assertTrue(result['results'][0]['excerpt'].startswith('…'))
        with self.store.db() as db:db.execute("UPDATE pages SET text='A newly corrected transcription' WHERE document_id=? AND page=2",(self.doc['id'],))
        self.assertEqual(book_search.search_pages(self.store,'careful')['total'],0)
        self.assertEqual(book_search.search_pages(self.store,'corrected')['total'],1)
        with self.store.db() as db:db.execute('DELETE FROM pages WHERE document_id=? AND page=2',(self.doc['id'],))
        self.assertEqual(book_search.search_pages(self.store,'corrected')['total'],0)
    def test_account_separation_and_checked_filters(self):
        self.assertEqual(book_search.search_pages(self.other,'الاربعون')['total'],0)
        self.assertEqual(book_search.search_pages(self.store,'reading',reviewed_only=True)['total'],0)
        response=self.client.get('/api/library/search',params={'q':'reading','limit':1,'offset':1});self.assertEqual(response.status_code,200);self.assertEqual(len(response.json()['results']),1)
        self.assertEqual(self.client.get('/api/library/search?limit=10000').status_code,422)
    def test_book_quiz_passages_preserve_page_numbers_and_default_to_checked_text(self):
        url=f"/api/documents/{self.doc['id']}/study-passages"
        result=self.client.get(url).json();self.assertEqual([p['page'] for p in result['passages']],[1])
        result=self.client.get(url,params={'start':2,'end':3,'reviewed_only':'false'}).json();self.assertEqual([p['page'] for p in result['passages']],[2,3])
        self.assertEqual(self.client.get(url+'?start=1&end=101').status_code,400)
    def test_preview_ocr_never_changes_reviewed_text_or_revisions(self):
        before=self.store.page(self.doc['id'],1)
        with patch.object(documents,'recognize',return_value=('Preview, not a replacement',55)),patch.object(documents.cpu_ocr,'recognize',return_value=('Another independent preview',70)):
            response=self.client.post(f"/api/documents/{self.doc['id']}/ocr-preview",json={'page':1})
        self.assertEqual(response.status_code,200);self.assertFalse(response.json()['saved']);self.assertEqual(len(response.json()['results']),3)
        self.assertEqual(self.store.page(self.doc['id'],1),before)
    def test_absir_crop_is_bounded_and_never_replaces_page(self):
        before=self.store.page(self.doc['id'],1)
        url=f"/api/documents/{self.doc['id']}/ocr-preview"
        with patch.object(documents.absir_ocr,'recognize',return_value=('نص',None,1)) as model:
            for region in [[0,0,1.1,1],[.5,.2,.3,.9],[0,0,.01,1]]:
                self.assertEqual(self.client.post(url,json={'engines':['absir'],'region':region}).status_code,400)
            model.assert_not_called()
            result=self.client.post(url,json={'engines':['absir'],'region':[0,.25,.5,.75]})
            self.assertEqual(result.status_code,200)
            self.assertEqual(result.json()['results'][0]['text'],'نص')
            self.assertEqual(model.call_args.args[0].width,625)
        self.assertEqual(self.store.page(self.doc['id'],1),before)

    def test_absir_preprocessing_and_plain_text(self):
        from voice_service.absir_ocr import plain_text, prepare
        from PIL import Image
        self.assertEqual(plain_text('<p>كتاب <strong>واحد</strong></p><p>ثان &amp; آخر</p>'),'كتاب واحد\nثان & آخر')
        with Image.new('RGB',(800,1200)) as source,prepare(source) as image:
            self.assertEqual(image.size,(1365,2048))
            self.assertEqual(source.size,(800,1200))

    def test_cpu_agreement_requires_coverage_confidence_and_matching_word_order(self):
        from voice_service.cpu_ocr import agree,reading_order
        text='Read the complete original passage carefully before reviewing the answers'
        self.assertTrue(agree((text,92),(text,96)))
        self.assertFalse(agree((text,70),(text,96)))
        self.assertFalse(agree((text,92),('Read the complete original passage',96)))
        self.assertFalse(agree((text,92),(' '.join(reversed(text.split())),96)))
        boxes=[([[0,0],[20,0],[20,20],[0,20]],'left',.9),([[50,1],[70,1],[70,21],[50,21]],'right',.9),([[30,40],[50,40],[50,60],[30,60]],'second line',.9)]
        self.assertEqual(reading_order(boxes),['right left','second line'])
        self.assertEqual(reading_order(boxes,rtl=False),['left right','second line'])
    def test_automatic_ocr_uses_agreeing_cpu_text_without_loading_a_vision_model(self):
        import time
        text='Read the complete original passage carefully before reviewing the answers'
        with patch.dict(os.environ,{'MIDAD_OCR_CPU_PREFLIGHT':'1'}),patch.object(documents,'vision_available',return_value=True),patch.object(documents,'recognize',return_value=(text,92)),patch.object(documents.cpu_ocr,'available',return_value=True),patch.object(documents.cpu_ocr,'recognize',return_value=(text,96)),patch.object(documents.vision_ocr,'recognize',side_effect=AssertionError('Vision must not run')) as vision:
            self.store.start(self.doc['id'],page=2,force_ocr=True,engine='auto')
            deadline=time.monotonic()+10
            while self.doc['id'] in self.store.jobs and time.monotonic()<deadline:time.sleep(.02)
            page=self.store.page(self.doc['id'],2)
            self.assertEqual(page['text'],text);self.assertEqual(page['engine'],documents.cpu_ocr.CONSENSUS_MODEL);vision.assert_not_called()
    def test_cpu_only_auto_falls_back_to_easyocr_without_a_cuda_dependency(self):
        import time
        with patch.dict(os.environ,{'MIDAD_OCR_DEVICE':'cpu','MIDAD_OCR_CPU_PREFLIGHT':'0'}),patch.object(documents.cpu_ocr,'available',return_value=True),patch.object(documents.cpu_ocr,'recognize',return_value=('Independent CPU text from the complete scanned page',45)),patch.object(documents.vision_ocr,'recognize',side_effect=AssertionError('CUDA must not be required')):
            self.store.start(self.doc['id'],page=2,force_ocr=True,engine='auto');deadline=time.monotonic()+10
            while self.doc['id'] in self.store.jobs and time.monotonic()<deadline:time.sleep(.02)
            page=self.store.page(self.doc['id'],2);self.assertEqual(page['engine'],'EasyOCR Arabic');self.assertIn('Independent CPU',page['text'])
    def test_restart_signals_all_account_workers_before_waiting_for_shared_gpu(self):
        import threading
        from types import SimpleNamespace
        flags=[threading.Event(),threading.Event()]
        class Executor:
            def shutdown(inner,wait):self.assertTrue(all(flag.is_set() for flag in flags))
        libraries=[SimpleNamespace(lock=threading.RLock(),jobs={'book':flag},executor=Executor()) for flag in flags]
        with patch.object(documents,'base_store',libraries[0]),patch.object(documents,'account_stores',{'other':libraries[1]}):documents.stop_extractions_for_restart()
        self.assertTrue(all(flag.resume_after_restart for flag in flags));self.assertTrue(all(l.executor is None for l in libraries))
    def test_federation_retains_results_when_one_source_fails(self):
        from fastapi import HTTPException
        def provider(url):
            if 'openlibrary' in url:raise HTTPException(503,'Unavailable')
            return {'numFound':1,'docs':[{'ss_identifier':'aub_aco000964','ss_title':'Hadith'}]}
        with patch.object(catalog,'store',self.store),patch.object(catalog,'provider_json',side_effect=provider):
            result=catalog.search('Hadith',1,'all','title','phrase')
        self.assertEqual(len(result['items']),1);self.assertEqual(result['warnings'][0]['provider'],'openlibrary')

if __name__=='__main__':unittest.main()
