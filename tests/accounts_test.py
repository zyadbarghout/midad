"""Local authentication, document ownership, migration and study conflict isolation."""
import io
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
_temp=tempfile.TemporaryDirectory(prefix='midad-account-test-');os.environ['MIDAD_DATA_DIR']=_temp.name
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from voice_service.app import app
from voice_service import accounts,documents,catalog

class AccountsTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.base=documents.DocumentStore(Path(self.temp.name))
        self.patches=[patch.object(module,'base_store',self.base) for module in [accounts,documents,catalog]]
        for item in self.patches:item.start()
        self.before=set(documents.account_stores);accounts._failures.clear()
        stream=io.BytesIO();writer=PdfWriter();writer.add_blank_page(width=300,height=400);writer.write(stream);self.pdf=stream.getvalue()

    def tearDown(self):
        for key in set(documents.account_stores)-self.before:documents.account_stores.pop(key).executor.shutdown(wait=True)
        for item in self.patches:item.stop()
        self.base.executor.shutdown(wait=True);self.temp.cleanup()

    def register(self,client,name='reader',**extra):
        result=client.post('/api/account/register',json={'username':name,'password':'correct horse 72','name':name,**extra})
        self.assertEqual(result.status_code,200,result.text);return result.json()['user']

    def test_password_hash_session_cookie_and_logout(self):
        client=TestClient(app);user=self.register(client)
        with accounts.db() as db:row=db.execute('SELECT * FROM users').fetchone();self.assertNotEqual(row['password'],'correct horse 72');self.assertTrue(accounts.hmac.compare_digest(accounts.password_hash('correct horse 72',row['salt']),row['password']))
        response=client.post('/api/account/login',json={'username':'reader','password':'correct horse 72'})
        cookie=response.headers['set-cookie'];self.assertIn('HttpOnly',cookie);self.assertIn('SameSite=strict',cookie)
        self.assertEqual(client.get('/api/account/session').json()['user']['id'],user['id'])
        client.post('/api/account/logout');self.assertEqual(client.get('/api/account/study').status_code,401)

    def test_private_libraries_and_study_are_separate(self):
        a,b,anonymous=TestClient(app),TestClient(app),TestClient(app)
        first=self.register(a,'reader-a');second=self.register(b,'reader-b')
        upload=a.post('/api/documents',files={'file':('Private.pdf',self.pdf,'application/pdf')},data={'language':'eng'})
        self.assertEqual(upload.status_code,200,upload.text);document_id=upload.json()['document']['id']
        self.assertEqual(a.get('/api/documents/'+document_id+'/file').content,self.pdf)
        self.assertEqual(b.get('/api/documents/'+document_id+'/file').status_code,404)
        self.assertEqual(anonymous.get('/api/documents/'+document_id+'/file').status_code,401)
        self.assertEqual(b.get('/api/documents').json()['documents'],[])
        self.assertEqual(a.get('/api/documents',headers={'X-Midad-Account':second['id']}).status_code,409)
        self.assertEqual(b.get('/api/documents',params={'account':first['id']}).status_code,409)
        snapshot={'schemaVersion':3,'notes':[],'reads':{},'settings':{},'favorites':{'private':True}}
        self.assertEqual(a.put('/api/account/study',json={'revision':0,'state':snapshot}).json()['revision'],1)
        self.assertEqual(b.get('/api/account/study').json(),{'state':None,'revision':0})
        self.assertEqual(a.put('/api/account/study',json={'revision':0,'state':snapshot}).status_code,409)

    def test_first_account_adopts_a_consistent_library_without_mutating_original(self):
        path=Path(self.temp.name)/'fixture.pdf';path.write_bytes(self.pdf);item,_=self.base.import_pdf(path,'Existing.pdf')
        self.base.save_page(item['id'],1,'A reviewed correction',0,True)
        a=TestClient(app);user=self.register(a,include_existing=True)
        self.assertEqual(a.get('/api/documents/'+item['id']+'/pages/1').json()['text'],'A reviewed correction')
        self.assertEqual(self.base.page(item['id'],1)['text'],'A reviewed correction')
        b=TestClient(app);response=b.post('/api/account/register',json={'username':'reader-b','password':'correct horse 72','name':'Second reader','include_existing':True})
        self.assertEqual(response.status_code,409)
        self.assertEqual(TestClient(app).get('/api/documents').status_code,401)

    def test_invalid_credentials_and_rate_limit(self):
        client=TestClient(app);self.register(client);client.post('/api/account/logout')
        for _ in range(8):self.assertEqual(client.post('/api/account/login',json={'username':'reader','password':'wrong password'}).status_code,401)
        self.assertEqual(client.post('/api/account/login',json={'username':'reader','password':'wrong password'}).status_code,429)
        self.assertEqual(client.get('/api/account/session').json()['user'],None)

    def test_cross_origin_mutations_cannot_use_a_session(self):
        client=TestClient(app);self.register(client)
        self.assertEqual(client.post('/api/account/logout',headers={'Origin':'https://unrelated.example'}).status_code,403)
        self.assertIsNotNone(client.get('/api/account/session').json()['user'])

    def test_cloud_ocr_requires_consent_and_never_persists_the_key(self):
        client=TestClient(app);user=self.register(client);library=documents.account_store(user['id'])
        path=Path(self.temp.name)/'cloud.pdf';writer=PdfWriter()
        for _ in range(3):writer.add_blank_page(width=320,height=420)
        writer.write(path);document,_=library.import_pdf(path,'Cloud fixture.pdf','ara');identifier=document['id']
        library.save_page(identifier,1,'Protected reviewed text.',0,True);key='midad-test-key-not-real'
        with patch('voice_service.cloud_ocr.recognize_batch',return_value=([{'index':0,'markdown':'Second page from provider.'},{'index':1,'markdown':'Third page from provider.'}],'mistral-ocr-test')) as provider:
            self.assertEqual(client.post('/api/documents/'+identifier+'/cloud-ocr',json={'api_key':key,'consent':False}).status_code,400);provider.assert_not_called()
            result=client.post('/api/documents/'+identifier+'/cloud-ocr',json={'api_key':key,'consent':True});self.assertEqual(result.status_code,200,result.text)
            end=time.monotonic()+15
            while identifier in library.jobs and time.monotonic()<end:time.sleep(.05)
            self.assertNotIn(identifier,library.jobs);self.assertEqual(provider.call_count,1)
        self.assertEqual(library.page(identifier,1)['text'],'Protected reviewed text.')
        self.assertEqual(library.page(identifier,2)['text'],'Second page from provider.');self.assertEqual(library.page(identifier,3)['engine'],'Mistral OCR')
        self.assertFalse(library.document(identifier)['extraction_job']['resume']);self.assertNotIn(key,str(library.document(identifier)))
        with library.db() as db:self.assertNotIn(key,str([tuple(r) for r in db.execute('SELECT job_json,source_json FROM documents')]))

if __name__=='__main__':unittest.main()
