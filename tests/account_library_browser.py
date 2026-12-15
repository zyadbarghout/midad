"""Isolated real account service: ownership, PDF import, sync and offline replay."""
import json
import os
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.request
from contextlib import closing
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect

def free_port():
    with socket.socket() as s:s.bind(('127.0.0.1',0));return s.getsockname()[1]

def wait_url(url):
    for _ in range(100):
        try:
            if urllib.request.urlopen(url,timeout=1).status==200:return
        except Exception:time.sleep(.15)
    raise RuntimeError('Test server did not start: '+url)

with tempfile.TemporaryDirectory(prefix='midad-account-browser-') as temporary:
    data=Path(temporary);collection=data/'collection';(collection/'originals').mkdir(parents=True)
    # Use one actual, already verified source PDF without copying the large collection.
    original=ROOT/'.midad-data/collection/library.sqlite3'
    with closing(sqlite3.connect(original)) as source,closing(sqlite3.connect(collection/'library.sqlite3')) as target:
        source.backup(target)
        document_id=source.execute("SELECT id FROM documents WHERE json_extract(source_json,'$.id')='islamhouse-5271'").fetchone()[0]
    shutil.copyfile(original.parent/'originals'/(document_id+'.pdf'),collection/'originals'/(document_id+'.pdf'))
    service_port,web_port=free_port(),free_port();url=f'http://localhost:{web_port}'
    env={**os.environ,'MIDAD_DATA_DIR':str(data),'MIDAD_SERVICE_PORT':str(service_port),'PORT':str(web_port)}
    flags=subprocess.CREATE_NO_WINDOW if os.name=='nt' else 0
    log=(data/'servers.log').open('w',encoding='utf-8')
    service=subprocess.Popen([sys.executable,'-m','uvicorn','voice_service.app:app','--host','127.0.0.1','--port',str(service_port)],cwd=ROOT,env=env,stdout=log,stderr=log,creationflags=flags)
    web=subprocess.Popen([str(ROOT/'.tools/node.exe'),'tools/serve.mjs'],cwd=ROOT,env=env,stdout=log,stderr=log,creationflags=flags)
    try:
        wait_url(f'http://127.0.0.1:{service_port}/health');wait_url(url)
        with sync_playwright() as p:
            browser=p.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required'])
            context=browser.new_context(viewport={'width':1440,'height':1000});page=context.new_page();errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.goto(url+'/#account');expect(page.locator('#account-register')).to_be_visible()
            page.wait_for_function('navigator.serviceWorker.controller!==null',timeout=30000)
            page.evaluate('''async id=>{const c=await caches.open('midad-media-v1');await c.put('/api/documents/'+id+'/file',new Response('Legacy private PDF'));}''',document_id)
            page.locator('#account-register [name=name]').fill('Alice')
            page.locator('#account-register [name=username]').fill('alice')
            page.locator('#account-register [name=password]').fill('A long test password 42')
            page.locator('#account-register [name=include_existing]').uncheck()
            page.locator('#account-register button').click();expect(page.locator('#account-logout')).to_be_visible(timeout=20000)
            alice=page.evaluate('JSON.parse(localStorage.getItem("midad-active-account")).id')
            page.goto(url+'/#discover/collection');expect(page.locator('[data-core-id="nawawi40"]')).to_be_visible(timeout=20000)
            page.locator('[data-core-id="nawawi40"] .catalog-card-info button').click()
            page.locator('#core-add').click()
            expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
            expect(page.locator('#pdf-workspace')).to_have_attribute('data-book',document_id)
            page.locator('#pdf-note').fill('Alice private study note');page.locator('#pdf-save-note').click()
            page.locator('#pdf-bookmark').click()
            page.goto(url+'/#account');page.locator('#account-sync').click()
            page.wait_for_function('''async()=>{const d=await (await fetch('/api/account/study')).json();return d.state?.notes.some(n=>n.text==='Alice private study note')}''')
            page.goto(url+f'/#pdf/{document_id}/1');expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
            expect(page.locator('#pdf-notes')).to_contain_text('Alice private study note')
            page.wait_for_function('navigator.serviceWorker.controller!==null',timeout=30000)
            context.set_offline(True);page.reload()
            expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
            expect(page.locator('#pdf-notes')).to_contain_text('Alice private study note')
            page.locator('#pdf-note').fill('An offline note');page.locator('#pdf-save-note').click()
            context.set_offline(False)
            page.wait_for_function('''async()=>{const d=await (await fetch('/api/account/study')).json();return d.state?.notes.some(n=>n.text==='An offline note')}''')
            print('PASS: real account registration, source PDF import, browser/service study sync and offline reading/notes',flush=True)
            page.goto(url+'/#account');page.locator('#account-logout').click();expect(page.locator('#account-login')).to_be_visible()
            response=page.evaluate('''async id=>(await fetch('/api/documents/'+id+'/file')).status''',document_id)
            assert response==401,response
            response=page.evaluate('''async([id,account])=>(await fetch('/api/documents/'+id+'/file?account='+account)).status''',[document_id,alice])
            assert response==409,response
            page.locator('#account-register [name=name]').fill('Bob')
            page.locator('#account-register [name=username]').fill('bob')
            page.locator('#account-register [name=password]').fill('Another test password 84')
            page.locator('#account-register button').click();expect(page.locator('#account-logout')).to_be_visible()
            bob=page.evaluate('JSON.parse(localStorage.getItem("midad-active-account")).id');assert alice!=bob
            assert page.evaluate('JSON.parse(localStorage.getItem("midad-account-"+JSON.parse(localStorage.getItem("midad-active-account")).id+"-study-v1")).notes.length')==0
            page.goto(url+'/#library');expect(page.locator(f'[data-edition="{document_id}"]')).to_have_count(0)
            assert page.evaluate('''async id=>(await fetch('/api/documents/'+id+'/file')).status''',document_id)==404
            page.goto(url+'/#account');page.locator('#account-logout').click();expect(page.locator('#account-login')).to_be_visible()
            page.locator('#account-login [name=username]').fill('alice');page.locator('#account-login [name=password]').fill('A long test password 42');page.locator('#account-login button').click()
            expect(page.locator('#account-logout')).to_be_visible()
            page.goto(url+f'/#pdf/{document_id}/1');expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
            expect(page.locator('#pdf-notes')).to_contain_text('Alice private study note');expect(page.locator('#pdf-notes')).to_contain_text('An offline note')
            expect(page.locator('#pdf-bookmark')).to_have_attribute('aria-pressed','true')
            print('PASS: sign-out blocks cached private files; second account has separate library/notes; sign-in restores the first',flush=True)
            page.goto(url+'/#discover/collection');expect(page.locator('[data-core-id="nawawi40"]')).to_be_visible()
            page.screenshot(path=str(ROOT/'artifacts/account-collection-desktop.png'),full_page=True)
            for width in [390,320]:
                page.set_viewport_size({'width':width,'height':844});page.goto(url+'/#account');expect(page.locator('#account-logout')).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                if width==390:page.screenshot(path=str(ROOT/'artifacts/account-mobile.png'),full_page=True)
                page.goto(url+'/#discover/collection');expect(page.locator('[data-core-id="nawawi40"]')).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            assert not errors,errors
            second=context.new_page();second.on('pageerror',lambda error:errors.append(str(error)))
            second.goto(url+'/#account');expect(second.locator('#account-logout')).to_be_visible()
            page.goto(url+'/#account');page.locator('#account-logout').click()
            expect(second.locator('#account-login')).to_be_visible(timeout=20000)
            page.locator('#account-login [name=username]').fill('bob');page.locator('#account-login [name=password]').fill('Another test password 84');page.locator('#account-login button').click()
            expect(second.locator('.page-heading h1')).to_have_text('Welcome, Bob.',timeout=20000)
            assert second.evaluate('JSON.parse(localStorage.getItem("midad-account-"+JSON.parse(localStorage.getItem("midad-active-account")).id+"-study-v1")).notes.length')==0
            assert not errors,errors
            print('PASS: account changes also reset other open tabs without mixing study data',flush=True)
            browser.close();print('PASS: account/collection mobile layouts and no uncaught browser errors',flush=True)
    finally:
        import psutil
        for process in [web,service]:
            try:
                children=psutil.Process(process.pid).children(recursive=True)
                for child in reversed(children):child.terminate()
                psutil.wait_procs(children,timeout=10)
            except psutil.NoSuchProcess:pass
            process.terminate()
            try:process.wait(timeout=10)
            except subprocess.TimeoutExpired:process.kill();process.wait()
        log.close()
