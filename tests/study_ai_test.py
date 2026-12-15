"""Grounded generation contracts; no downloaded LLM or external requests needed."""
import io,json,os,sys,tempfile,time,unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
_temp=tempfile.TemporaryDirectory(prefix='midad-ai-tests-');os.environ['MIDAD_DATA_DIR']=_temp.name
from fastapi import FastAPI,HTTPException
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from voice_service import documents,study_ai,cpu_ocr,cloud_ocr

class StudyAITest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name);self.store=documents.DocumentStore(self.root/'alice');self.other=documents.DocumentStore(self.root/'bob')
        writer=PdfWriter()
        for _ in range(3):writer.add_blank_page(width=300,height=400)
        writer.write(self.root/'book.pdf');self.doc,_=self.store.import_pdf(self.root/'book.pdf','Reading.pdf','ara')
        self.text='Careful reading builds knowledge through daily review.'
        with self.store.db() as db:
            for number,reviewed in [(1,1),(2,0)]:db.execute("UPDATE pages SET text=?,original_text=?,source='ocr',reviewed=? WHERE document_id=? AND page=?",(self.text,self.text,reviewed,self.doc['id'],number))
        self.patcher=patch.object(documents,'store',self.store);self.patcher.start();app=FastAPI();app.include_router(study_ai.router);self.client=TestClient(app)
    def tearDown(self):
        self.patcher.stop();self.store.executor.shutdown();self.other.executor.shutdown();self.temp.cleanup()
    def test_retrieval_uses_current_account_checked_text_and_corrections(self):
        sources=study_ai.retrieve(self.store,'What builds knowledge?',self.doc['id']);self.assertEqual([s['page'] for s in sources],[1]);self.assertEqual(study_ai.retrieve(self.other,'knowledge'),[])
        self.assertEqual(len(study_ai.retrieve(self.store,'knowledge',reviewed_only=False)),2)
        with self.store.db() as db:db.execute("UPDATE pages SET text='A corrected account of reflection' WHERE page=1")
        self.assertEqual(study_ai.retrieve(self.store,'knowledge'),[])
    def test_no_evidence_does_not_call_a_model(self):
        with patch.object(study_ai,'generate') as model:
            response=self.client.post('/api/library/ai/ask',json={'question':'unrelated astronomy'});self.assertEqual(response.status_code,200);self.assertEqual(response.json()['sources'],[]);model.assert_not_called()

    def test_progress_quiz_retrieves_only_explicit_studied_pages_and_current_account(self):
        with self.store.db() as db:
            db.execute("UPDATE pages SET text='Future astronomy topic on an unstudied page' WHERE page=3")
        result=study_ai.Questions(questions=[study_ai.Question(source_id='S1',quote='through daily review',front='How does knowledge grow?',back='Through daily review.',choices=[])])
        with patch.object(study_ai,'generate',return_value=result) as model:
            response=self.client.post('/api/library/ai/progress-quiz',json={'document_id':self.doc['id'],'pages':[1],'type':'recall'})
        self.assertEqual(response.status_code,200);self.assertEqual(response.json()['usedPages'],[1])
        self.assertNotIn('Future astronomy',model.call_args.args[0]);self.assertFalse(response.json()['cards'][0]['verified'])
        self.assertEqual(response.json()['cards'][0]['page'],1)
        with patch.object(study_ai,'generate') as model:
            response=self.client.post('/api/library/ai/progress-quiz',json={'document_id':self.doc['id'],'pages':[1],'topic':'astronomy'})
            self.assertEqual(response.status_code,400);model.assert_not_called()
        with patch.object(documents,'store',self.other):
            self.assertEqual(self.client.post('/api/library/ai/progress-quiz',json={'document_id':self.doc['id'],'pages':[1]}).status_code,404)

    def test_progress_quiz_rejects_empty_invalid_and_out_of_book_progress(self):
        for pages in [[],[0],[True],[1.5],[100001]]:
            self.assertEqual(self.client.post('/api/library/ai/progress-quiz',json={'document_id':self.doc['id'],'pages':pages}).status_code,422)
        self.assertEqual(self.client.post('/api/library/ai/progress-quiz',json={'document_id':self.doc['id'],'pages':[4]}).status_code,400)
    def test_answers_include_real_page_links_and_verbatim_evidence(self):
        value=study_ai.Answer(answer='Daily review helps.',citations=[study_ai.Citation(source_id='S1',quote='through daily review')])
        with patch.object(study_ai,'generate',return_value=value):response=self.client.post('/api/library/ai/ask',json={'question':'What builds knowledge?'})
        self.assertEqual(response.status_code,200);self.assertEqual(response.json()['sources'][0]['documentId'],self.doc['id']);self.assertEqual(response.json()['sources'][0]['page'],1)
    def test_invented_citations_and_unsourced_answers_are_rejected(self):
        for source,quote in [('S9','through daily review'),('S1','An invented quotation')]:
            with patch.object(study_ai,'generate',return_value=study_ai.Answer(answer='Draft',citations=[study_ai.Citation(source_id=source,quote=quote)])):
                self.assertEqual(self.client.post('/api/library/ai/ask',json={'question':'reading knowledge'}).status_code,502)
        with patch.object(study_ai,'generate',return_value=study_ai.Answer(answer='Unsupported claim',citations=[])):
            response=self.client.post('/api/library/ai/ask',json={'question':'reading knowledge'});self.assertNotIn('Unsupported',response.json()['answer'])
    def test_pdf_line_wraps_are_accepted_and_original_quotation_is_returned(self):
        citation=study_ai.Citation(source_id='S1',quote='Knowledge grows through daily review')
        study_ai.validate_citations([citation],[{'id':'S1','text':'Knowledge grows\nthrough daily review.'}])
        self.assertEqual(citation.quote,'Knowledge grows\nthrough daily review')
    def test_extra_outer_quote_marks_do_not_reject_exact_source_words(self):
        citation=study_ai.Citation(source_id='S1',quote='Readers compare quotations before saving notes.”')
        study_ai.validate_citations([citation],[{'id':'S1','text':'Readers compare quotations before saving notes.'}])
        self.assertEqual(citation.quote,'Readers compare quotations before saving notes.')
    def test_topic_context_preserves_exact_source_and_excludes_remote_matches(self):
        text='تمهيد '*80+'العمل بالنيات '+ 'النية '*30+'خاتمة '*60
        excerpt=study_ai.focus_excerpt(text,'العمل بالنيات')
        self.assertIn(excerpt,text)
        self.assertIn('العمل بالنيات',excerpt)
        self.assertNotIn('خاتمة',excerpt)
        self.assertEqual(study_ai.focus_excerpt(text,''),text)

    def test_arabic_answer_must_come_from_retrieved_text_and_choices_must_differ(self):
        passage='قال الراوي إن العلم اليقيني أساس الفهم.'
        def draft(prompt,schema):
            return schema.model_validate({'questions':[{'front':'أي علم هو أساس الفهم؟',
                'correct_answer':'العلم اليقيني','distractors':['العلمُ اليقيني','الرواية','الوهم']}]})
        body={'passages':[{'text':passage}],'count':1}
        with patch.object(study_ai,'generate',side_effect=draft) as model:
            response=self.client.post('/api/library/ai/quiz',json=body)
            self.assertEqual(response.status_code,502)
            self.assertEqual(model.call_count,2)
        candidates=study_ai.extractive_choices([{'id':'S1','text':passage}])
        self.assertIn('العلم اليقيني',candidates)
        self.assertTrue(all(answer in passage for answer in candidates))

    def test_quiz_drafts_keep_source_and_cannot_be_auto_verified(self):
        result=study_ai.ChoiceQuestions(questions=[study_ai.ChoiceQuestion(source_id='S1',front='What builds knowledge?',correct_answer='Daily review',distractors=['Guesswork','Distraction','Haste'])])
        with patch.object(study_ai,'generate',return_value=result):response=self.client.post('/api/library/ai/quiz',json={'passages':[{'text':self.text,'title':'Reading','pdfId':self.doc['id'],'page':1}],'count':1})
        self.assertEqual(response.status_code,200);card=response.json()['cards'][0];self.assertFalse(card['verified']);self.assertEqual(card['choices'][card['answer']],'daily review');self.assertEqual(card['pdfId'],self.doc['id']);self.assertEqual(card['quote'],self.text)
    def test_quiz_rejects_duplicate_choices_invalid_evidence_and_oversized_requests(self):
        for correct,distractors,source in [('daily review',['daily review']*3,'S1'),('daily review',['daily review.','Two','Three'],'S1'),('daily review',['One','Three','Four'],'S9'),('Guesswork',['One','Three','Four'],'S1'),('build',['One','Three','Four'],'S1')]:
            result=study_ai.ChoiceQuestions(questions=[study_ai.ChoiceQuestion(source_id=source,front='A sample question?',correct_answer=correct,distractors=distractors)])
            with patch.object(study_ai,'generate',return_value=result):self.assertEqual(self.client.post('/api/library/ai/quiz',json={'passages':[{'text':self.text}]}).status_code,502)
        self.assertEqual(self.client.post('/api/library/ai/quiz',json={'passages':[{'text':self.text}],'count':100}).status_code,422)
    def test_recall_generation_preserves_answer_text_without_choices(self):
        result=study_ai.Questions(questions=[study_ai.Question(source_id='S1',quote='through daily review',front='How does knowledge grow?',back='Through daily review.',choices=[])])
        with patch.object(study_ai,'generate',return_value=result):response=self.client.post('/api/library/ai/quiz',json={'passages':[{'text':self.text}],'type':'recall'})
        self.assertEqual(response.status_code,200);card=response.json()['cards'][0];self.assertEqual(card['back'],'Through daily review.');self.assertNotIn('choices',card);self.assertFalse(card['verified'])
    def test_provider_has_bounded_structured_output_and_unloads_the_gpu(self):
        answer={'answer':'A supported answer','citations':[]}
        with patch.object(study_ai,'request_model',return_value={'done':True,'response':json.dumps(answer)}) as request:
            result=study_ai.generate('Question',study_ai.Answer)
        self.assertEqual(result.answer,answer['answer']);body=request.call_args.args[1];self.assertEqual(body['keep_alive'],0);self.assertFalse(body['stream']);self.assertIn('properties',body['format'])
        with patch.object(study_ai,'request_model',return_value={'done':True,'done_reason':'length','response':json.dumps(answer)}):
            with self.assertRaises(HTTPException):study_ai.generate('Question',study_ai.Answer)
    def test_provider_refuses_remote_urls_and_reports_missing_models(self):
        with patch.dict(os.environ,{'MIDAD_OLLAMA_URL':'https://example.com'}),patch.object(study_ai,'build_opener') as network:
            with self.assertRaises(HTTPException):study_ai.request_model('/api/tags')
            network.assert_not_called()
        with patch.object(study_ai,'request_model',side_effect=HTTPException(503,'Install Ollama')):
            result=self.client.get('/api/library/ai/status').json();self.assertFalse(result['available']);self.assertEqual(result['detail'],'Install Ollama')
    def test_auto_uses_one_gpu_engine_and_skips_cpu_and_vision_preflight(self):
        with patch.object(cpu_ocr,'automatic_engine',return_value='easyocr-gpu'),patch.object(cpu_ocr,'recognize',return_value=(self.text,80)) as recognize,patch.object(documents,'recognize',side_effect=AssertionError('No CPU preflight')),patch.object(documents.vision_ocr,'recognize',side_effect=AssertionError('No vision preflight')):
            self.store.start(self.doc['id'],page=3,engine='auto');self.wait();recognize.assert_called_once();self.assertEqual(recognize.call_args.args[1],'easyocr-gpu')
        self.assertEqual(self.store.page(self.doc['id'],3)['engine'],'EasyOCR Arabic CUDA')
    def test_cuda_results_keep_arabic_reading_order_across_detector_fragments(self):
        from contextlib import nullcontext
        from types import SimpleNamespace
        from PIL import Image
        boxes=[([[0,0],[20,0],[20,20],[0,20]],'left',.9),([[50,1],[70,1],[70,21],[50,21]],'right',.9),([[30,40],[50,40],[50,60],[30,60]],'second line',.9)]
        reader=SimpleNamespace(readtext=lambda *args,**kwargs:boxes)
        with patch.object(cpu_ocr,'available',return_value=True),patch.dict(cpu_ocr._engines,{'easyocr-gpu':reader}),patch.object(cpu_ocr.model_memory,'use',return_value=nullcontext()):
            text,_=cpu_ocr.recognize(Image.new('RGB',(80,80),'white'),'easyocr-gpu')
        self.assertEqual(text,'right left\nsecond line')
    def test_sparse_fast_ocr_cannot_erase_a_previous_transcription(self):
        original=self.text*4
        with self.store.db() as db:db.execute("UPDATE pages SET text=?,original_text=? WHERE page=2",(original,original))
        with patch.object(cpu_ocr,'automatic_engine',return_value='easyocr-gpu'),patch.object(cpu_ocr,'recognize',return_value=('Tiny',20)):
            self.store.start(self.doc['id'],page=2,force_ocr=True,engine='auto');self.wait()
        page=self.store.page(self.doc['id'],2);self.assertEqual(page['text'],original);self.assertIn('Previous text was kept',page['error'])
    def test_basic_install_falls_back_to_tesseract_without_neural_models(self):
        with patch.object(cpu_ocr,'automatic_engine',return_value=None),patch.object(documents,'vision_available',return_value=False),patch.object(documents,'recognize',return_value=(self.text,50)),patch.object(documents.vision_ocr,'recognize',side_effect=AssertionError('No vision model installed')):
            self.store.start(self.doc['id'],page=3,engine='auto');self.wait()
        self.assertEqual(self.store.page(self.doc['id'],3)['engine'],'tesseract');self.assertEqual(self.store.page(self.doc['id'],3)['text'],self.text)
    def wait(self):
        deadline=time.monotonic()+10
        while self.doc['id'] in self.store.jobs and time.monotonic()<deadline:time.sleep(.02)
        self.assertNotIn(self.doc['id'],self.store.jobs)
    def test_cloud_page_trial_only_sends_and_updates_the_requested_page(self):
        with patch.object(cloud_ocr,'recognize_batch',return_value=([{'index':0,'markdown':'A cloud page transcription'}],'test-model')) as recognize:
            self.store.start(self.doc['id'],page=2,engine='mistral',cloud_key='not-a-real-key');self.wait()
        self.assertEqual(recognize.call_args.args[2],1);self.assertEqual(self.store.page(self.doc['id'],1)['text'],self.text);self.assertEqual(self.store.page(self.doc['id'],2)['text'],'A cloud page transcription');self.assertEqual(self.store.page(self.doc['id'],3)['source'],'pending')

if __name__=='__main__':unittest.main()
