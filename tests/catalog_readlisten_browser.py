"""Live ACO import plus deterministic narration, continuity and layout checks."""
import io
import json
import sys
import os
import wave
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect

URL=os.getenv('MIDAD_TEST_URL','http://localhost:4173')
BOOK='ajurrumiyya-1866'
SOURCE='aub_aco000964'

def ready(page,number=None):
    if number is not None:expect(page.locator('#pdf-workspace')).to_have_attribute('data-page',str(number),timeout=30000)
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)

buffer=io.BytesIO()
with wave.open(buffer,'wb') as output:
    output.setnchannels(1);output.setsampwidth(2);output.setframerate(16000);output.writeframes(b'\x00\x00'*16000*30)
audio=buffer.getvalue()

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required'])
    context=browser.new_context(viewport={'width':1600,'height':1050},service_workers='block')
    page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(URL+'/#discover/collection')
    expect(page.locator('[data-core-id="nawawi40"]')).to_be_visible()
    page.locator('#catalog-starters').click()
    expect(page.locator('.catalog-card')).to_have_count(6)
    page.screenshot(path=str(ROOT/'artifacts/discover-desktop.png'),full_page=True)
    page.locator('#catalog-query').fill('hadith');page.locator('#catalog-search button').click()
    expect(page.locator('#catalog-status')).to_contain_text('matching volumes',timeout=45000)
    expect(page.locator('.catalog-card')).to_have_count(12)
    page.locator('#catalog-next').click();expect(page.locator('#catalog-page')).to_have_text('Page 2',timeout=45000)
    page.locator('#catalog-starters').click();expect(page.locator('.catalog-card')).to_have_count(6)
    page.locator(f'.catalog-card-info [data-catalog-detail="{SOURCE}"]').click()
    expect(page.locator('#catalog-detail')).to_contain_text('24 scan pages',timeout=45000)
    expect(page.locator('#catalog-detail')).to_contain_text('American University of Beirut')
    page.locator('#catalog-quality').select_option('lo')
    page.locator('#catalog-import').click()
    expect(page.locator('#pdf-workspace')).to_be_visible(timeout=90000);ready(page,1)
    imported_id=page.locator('#pdf-workspace').get_attribute('data-book')
    assert imported_id.startswith('doc-')
    page.locator('.pdf-provenance summary').click()
    expect(page.locator('.pdf-provenance')).to_contain_text('American University of Beirut')
    assert page.locator('.pdf-provenance a').get_attribute('href').endswith('/'+SOURCE+'/1')
    # A truly empty recognition result still needs an explicit empty-page state.
    # Real automatic OCR/preparation is covered by pdf_selection_listening_browser.
    empty_prepare=f'**/api/documents/{imported_id}/pages/1/prepare*'
    page.route(empty_prepare,lambda r:r.fulfill(json={'page':1,'text':'','source':'ocr','reviewed':False,'layout':{}}))
    page.locator('#reader-narrate-page').click()
    expect(page.locator('#readalong-status')).to_contain_text('No readable text',timeout=15000)
    page.unroute(empty_prepare)
    print('PASS: live source search/pagination, source metadata, real PDF import and genuine empty-page handling',flush=True)

    page.goto(URL+f'/#pdf/{BOOK}/10');ready(page,10)
    page.locator('[data-workspace-mode="read"]').click()
    expect(page.locator('.pdf-sidebar')).not_to_be_visible()
    page.locator('[data-workspace-mode="listen"]').click()
    expect(page.locator('#listening-dock')).to_be_visible()
    expect(page.locator('#reader-listen-panel')).to_be_visible()
    page.wait_for_function('document.querySelector("#book-audio").readyState>=1')
    page.locator('#dock-play').click();expect(page.locator('#dock-play')).to_have_text('Pause')
    page.evaluate('window.currentRecording=document.querySelector("#book-audio")')
    page.locator('#dock-forward').click()
    assert page.locator('#book-audio').evaluate('a=>a.currentTime')>=30
    page.locator('#pdf-next').click();ready(page,12)
    assert page.evaluate('window.currentRecording===document.querySelector("#book-audio") && !window.currentRecording.paused')
    page.locator('#dock-play').click()
    page.screenshot(path=str(ROOT/'artifacts/read-listen-desktop.png'),full_page=True)
    print('PASS: read/listen/study organization and dock control of the existing continuous recording',flush=True)

    text=' '.join(f'هذه جملة عربية للاختبار رقم {i}، تبقى الكلمات في ترتيبها الأصلي.' for i in range(30))
    def page_text(route):
        number=int(route.request.url.rsplit('/',1)[-1]);value=text if number==10 else 'هذا نص الصفحة التالية لاختبار استمرار القراءة.'
        route.fulfill(status=200,content_type='application/json',body=json.dumps({'page':number,'text':value,'original_text':value,'source':'manual','confidence':None,'reviewed':True,'revision':1,'error':'','engine':'','processing_seconds':0}))
    generated=[]
    def synthesize(route):
        generated.append(route.request.post_data_json['text']);route.fulfill(status=200,content_type='audio/wav',body=audio)
    page.route(f'**/api/documents/{BOOK}/pages/*',page_text)
    page.route('**/v1/tts/synthesize',synthesize)
    page.goto(URL+f'/#pdf/{BOOK}/10');ready(page,10)
    page.locator('#reader-narrate-page').click()
    expect(page.locator('#readalong-status')).to_contain_text('Passage 1 of',timeout=15000)
    page.locator('#tts-player').evaluate('a=>a.pause()')
    count=page.locator('[data-readalong-chunk]').count();assert count>=2
    assert page.locator('[data-readalong-chunk].is-speaking').get_attribute('data-readalong-chunk')=='0'
    page.locator('#readalong-next').check()
    for index in range(1,count):
        page.locator('#tts-player').evaluate('a=>a.dispatchEvent(new Event("ended"))')
        expect(page.locator('#readalong-status')).to_contain_text(f'Passage {index+1} of',timeout=15000)
        page.locator('#tts-player').evaluate('a=>a.pause()')
    assert ' '.join(generated).split()==text.split()
    page.locator('#tts-player').evaluate('a=>a.dispatchEvent(new Event("ended"))')
    ready(page,11)
    expect(page.locator('#readalong-title')).to_have_text('Read & listen · page 11',timeout=15000)
    expect(page.locator('#readalong-status')).to_contain_text('Passage 1 of',timeout=15000)
    page.locator('#tts-player').evaluate('a=>a.pause()')
    page.locator('#readalong-stop').click()
    expect(page.locator('#readalong-status')).to_contain_text('stopped')
    print('PASS: exact text, passage highlighting, sequential narration, optional next page and stop',flush=True)

    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':844})
        page.goto(URL+'/#discover/collection');page.locator('#catalog-starters').click();expect(page.locator('.catalog-card')).to_have_count(6)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if width==390:page.screenshot(path=str(ROOT/'artifacts/discover-mobile.png'),full_page=True)
        page.goto(URL+f'/#pdf/{BOOK}/10');ready(page,10)
        page.locator('[data-workspace-mode="listen"]').click()
        expect(page.locator('#listening-dock')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        dock=page.locator('#listening-dock').bounding_box();assert dock['x']>=0 and dock['x']+dock['width']<=width+1
        if width==390:page.screenshot(path=str(ROOT/'artifacts/read-listen-mobile.png'),full_page=True)
    assert not errors,errors
    print('PASS: 390/320px discover/reader/dock layouts and no uncaught browser errors',flush=True)
    browser.close()
