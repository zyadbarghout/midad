"""Hosted configuration runs in a fresh process, never against real accounts."""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
CHECK=r'''
import io,json,os
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from voice_service.app import app
from voice_service import deployment

def pdf(width):
    out=io.BytesIO();writer=PdfWriter();writer.add_blank_page(width=width,height=400);writer.write(out);return out.getvalue()
with TestClient(app,base_url='https://midad.test') as a,TestClient(app,base_url='https://midad.test') as b:
    assert a.get('/').status_code==200
    # A normal offline-shell fetch exceeds the API rate budget; public files
    # must remain available and leave sign-in usable.
    assert all(a.head('/app.js').status_code==200 for _ in range(200))
    assert a.get('/healthz').json()['ok']
    assert a.get('/api/account/session').json()['registration']=='invite'
    assert a.get('/api/account/session').json()['default_speech_backend']=='device'
    for path in ['/api/documents','/api/library/backup','/api/catalog/collection','/api/speech/health','/health']:
        assert a.get(path).status_code==401,path
    assert a.post('/api/speech/v1/tts/synthesize',json={}).status_code==401
    payload={'username':'alice','name':'Alice','password':'A hosted test password 125'}
    assert a.post('/api/account/register',json=payload).status_code==403
    payload['invite_code']='unicode-invalid-الاختبار'
    assert a.post('/api/account/register',json=payload).status_code==403
    payload['invite_code']=os.environ['MIDAD_SIGNUP_CODE']
    registered=a.post('/api/account/register',json=payload);assert registered.status_code==200,registered.text
    cookie=registered.headers['set-cookie'];assert 'Secure' in cookie and 'HttpOnly' in cookie and 'SameSite=strict' in cookie
    payload.update(username='bob',name='Bob');assert b.post('/api/account/register',json=payload).status_code==200
    deployment.limiter.entries.clear()
    upload=a.post('/api/documents',files={'file':('Private.pdf',pdf(300),'application/pdf')},data={'language':'eng'})
    assert upload.status_code==200,upload.text
    book=upload.json()['document']['id']
    assert b.get('/api/documents/'+book+'/file').status_code==404
    assert b.post('/api/documents/'+book+'/pages/1/prepare').status_code==404
    snapshot={'schemaVersion':3,'notes':[],'reads':{},'settings':{},'drafts':{'private':'Only Alice'}}
    assert a.put('/api/account/study',json={'revision':0,'state':snapshot}).status_code==200
    assert b.get('/api/account/study').json()['state'] is None
    another_device=TestClient(app,base_url='https://midad.test')
    assert another_device.post('/api/account/login',json={'username':'alice','password':payload['password']}).status_code==200
    assert another_device.get('/api/account/study').json()['state']['drafts']['private']=='Only Alice'
    os.environ['MIDAD_LIBRARY_MAX_BOOKS']='1'
    assert a.post('/api/documents',files={'file':('Second.pdf',pdf(320),'application/pdf')}).status_code==413
    assert a.post('/api/account/logout',headers={'Origin':'https://unrelated.test'}).status_code==403
    assert a.get('/api/account/session').json()['user']['username']=='alice'
    assert a.get('/',headers={'Host':'unrelated.test'}).status_code==400
    assert a.get('/docs').status_code==404
    deployment.limiter.entries.clear()
    results=[a.post('/api/speech/v1/tts/synthesize',json={}).status_code for _ in range(7)]
    assert results[:6]==[422]*6 and results[6]==429,results
    assert a.post('/api/account/logout').status_code==200
    assert a.get('/api/documents/'+book+'/file').status_code==401
print('PASS: hosted startup, HTTPS cookies, invitations, source/static delivery, two-device sync, private ownership, quotas, rate limits, origin/host checks and logout.')
'''


class HostedServiceTest(unittest.TestCase):
    def test_hosted_service_contract(self):
        with tempfile.TemporaryDirectory(prefix='midad-hosted-test-') as data:
            env={**os.environ,'MIDAD_DATA_DIR':data,'MIDAD_DEPLOYMENT':'server','MIDAD_PUBLIC_ORIGIN':'https://midad.test','MIDAD_SIGNUP_CODE':'test-invitation-code-with-32-characters','MIDAD_RESUME_OCR':'0'}
            result=subprocess.run([sys.executable,'-c',CHECK],cwd=ROOT,env=env,capture_output=True,text=True,timeout=60)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)

    def test_hosted_service_refuses_missing_tls_origin_or_short_invitation_secret(self):
        for origin,code in [('http://midad.test','x'*32),('https://midad.test','short')]:
            env={**os.environ,'MIDAD_DEPLOYMENT':'server','MIDAD_PUBLIC_ORIGIN':origin,'MIDAD_SIGNUP_CODE':code}
            result=subprocess.run([sys.executable,'-c','from voice_service.deployment import validate; validate()'],cwd=ROOT,env=env,capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
