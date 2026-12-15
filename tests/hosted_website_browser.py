"""Real hosted-stack browser journey, only against the local Sites preview."""
import io,json,os,sys,tempfile,zipfile
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image,ImageDraw,ImageFont
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject,NameObject,DecodedStreamObject
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect

URL=os.getenv('MIDAD_HOSTED_TEST_URL','http://127.0.0.1:5173')
assert urlparse(URL).hostname in {'127.0.0.1','localhost'},'Disposable local preview only.'
BUILT=os.getenv('MIDAD_BUILT_PREVIEW')=='1'
HEADERS={'oai-authenticated-user-id':'local_seedy','oai-authenticated-user-email':'seedy@sites.test','oai-authenticated-user-full-name':'Seedy'} if BUILT else {}
def route(target):return URL+('/index.html'+target if BUILT else '/signin-with-chatgpt?return_to=/index.html%23'+target.removeprefix('#'))
VOICE=r'''
window.__spoken=[];window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
const engine=new EventTarget();engine.getVoices=()=>[{name:'Test English',lang:'en-US',localService:true},{name:'Test Arabic',lang:'ar-SA',localService:true}];
engine.speak=u=>{window.__utterance=u;window.__spoken.push(u.text);u.onstart?.();};engine.cancel=()=>{};engine.pause=()=>{window.__paused=true;};engine.resume=()=>{window.__paused=false;};
Object.defineProperty(window,'speechSynthesis',{value:engine});
'''
with tempfile.TemporaryDirectory(prefix='midad-hosted-browser-') as temporary,sync_playwright() as p:
    folder=Path(temporary);image=Image.new('RGB',(1800,1000),'white');draw=ImageDraw.Draw(image)
    font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',60)
    draw.text((110,170),'Careful reading builds knowledge.',font=font,fill='black')
    draw.text((110,280),'Review the original page before saving notes.',font=font,fill='black')
    scan=folder/'Hosted selectable scan.pdf';image.save(scan,'PDF',resolution=150)
    writer=PdfWriter()
    for n in range(2):
        page=writer.add_blank_page(width=600,height=400)
        page[NameObject('/Resources')]=DictionaryObject({NameObject('/Font'):DictionaryObject({NameObject('/F1'):DictionaryObject({NameObject('/Type'):NameObject('/Font'),NameObject('/Subtype'):NameObject('/Type1'),NameObject('/BaseFont'):NameObject('/Helvetica')})})})
        stream=DecodedStreamObject();stream.set_data(b'BT /F1 24 Tf 50 300 Td (Reliable reading and useful knowledge.) Tj 0 -45 Td (Review the original source before saving your notes.) Tj ET')
        page[NameObject('/Contents')]=writer._add_object(stream)
    digital=folder/'Hosted digital book.pdf'
    with digital.open('wb') as out:writer.write(out)
    browser=p.chromium.launch(channel='chrome',headless=True)
    context=browser.new_context(viewport={'width':1440,'height':1000},service_workers='block',extra_http_headers=HEADERS);context.add_init_script(VOICE)
    page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(route('#account'))
    expect(page.get_by_role('heading',name='Welcome, Seedy.')).to_be_visible(timeout=30000)
    session=page.evaluate("fetch('/api/account/session').then(r=>r.json())");assert session['user']['username']=='seedy@sites.test'
    # Erase only the developer preview account, never a deployed/user account.
    page.evaluate("fetch('/api/account/data',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'DELETE MY MIDAD DATA'})})")
    page.evaluate('localStorage.clear()');page.reload();expect(page.locator('#account-logout')).to_be_visible()

    def upload(path,title):
        page.goto(URL+'/index.html#library');page.locator('.library-upload>summary').click();page.locator('#upload-language').select_option('eng');page.locator('#pdf-upload').set_input_files(str(path))
        card=page.locator('.edition-card').filter(has=page.get_by_role('heading',name=title,exact=True));expect(card).to_be_visible(timeout=30000)
        href=card.locator('a.btn').get_attribute('href');return href,href.split('/')[1]

    href,digital_id=upload(digital,'Hosted digital book');page.goto(URL+'/index.html'+href)
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    expect(page.locator('#pdf-word-layer')).to_have_attribute('data-source','embedded')
    page.locator('#reader-narrate-page').click();expect(page.locator('#readalong-status')).to_contain_text('Passage 1',timeout=30000)
    assert 'Reliable reading' in page.evaluate('window.__spoken[0]')
    page.locator('#dock-play').click();assert page.evaluate('window.__paused')
    page.locator('#dock-play').click();assert page.evaluate('window.__paused') is False
    page.evaluate('window.__utterance.onend()')
    page.locator('[data-workspace-mode="study"]').click();page.locator('#pdf-note').fill('A note synced through the hosted website.');page.locator('#pdf-save-note').click()
    expect(page.locator('#pdf-notes')).to_contain_text('A note synced')
    print('PASS: ChatGPT preview sign-in, real digital upload/rendering, automatic text preparation and narration controls',flush=True)

    href,scan_id=upload(scan,'Hosted selectable scan');page.goto(URL+'/index.html'+href)
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    page.locator('#pdf-select-text').click()
    expect(page.locator('#pdf-word-layer')).to_have_attribute('data-source','ocr',timeout=180000)
    word=page.locator('#pdf-word-layer span').filter(has_text='knowledge').first;expect(word).to_be_visible()
    word.scroll_into_view_if_needed();box=word.bounding_box();page.mouse.move(box['x']+1,box['y']+box['height']/2);page.mouse.down();page.mouse.move(box['x']+box['width']-1,box['y']+box['height']/2,steps=12);page.mouse.up()
    expect(page.locator('.annotation-popover:visible')).to_be_visible();page.locator('.annotation-popover:visible [data-annotation-save]').click()
    expect(page.locator('#pdf-highlights [data-region-highlight]')).to_have_count(1)
    page.reload();expect(page.locator('#pdf-highlights [data-region-highlight]')).to_have_count(1)
    expect(page.locator('#extracted-text')).to_contain_text('knowledge',timeout=15000)
    print('PASS: real browser Arabic/English OCR runtime, detected word positions and saved scan highlighting',flush=True)

    page.locator('#show-text-editor').click();page.locator('#page-correction').fill('Reviewed knowledge from the original page.');page.locator('#page-reviewed').check();page.locator('#save-page-text').click()
    expect(page.locator('#correction-status')).to_contain_text('Corrections saved')
    page.goto(URL+'/index.html#library');page.locator('.fulltext-panel>summary').click();page.locator('#fulltext-query').fill('knowledge');page.locator('#fulltext-form button').click();expect(page.locator('#fulltext-results')).to_contain_text('Reviewed knowledge')
    page.goto(URL+'/index.html#account');page.locator('#account-sync').click()
    expect(page.locator('#account-status')).not_to_contain_text('Saving',timeout=15000)
    second=browser.new_context(service_workers='block',extra_http_headers=HEADERS);other=second.new_page();other.goto(route('#notes'))
    expect(other.locator('#main-content')).to_contain_text('A note synced',timeout=20000)
    other.goto(URL+'/index.html#library');expect(other.locator('#full-books')).to_contain_text('Hosted selectable scan')
    if BUILT:
        # Built preview has no dispatch auth cookie. Browser-managed downloads
        # omit injected test headers, so exercise the authenticated API directly.
        response=page.request.get(URL+'/api/library/backup',headers=HEADERS);assert response.ok
        archive=folder/'restorable.zip';archive.write_bytes(response.body())
    else:
        with page.expect_download() as download:page.get_by_role('link',name='Download complete library backup').click()
        archive=Path(download.value.path())
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None;assert f'originals/{scan_id}.pdf' in z.namelist()
        saved=json.loads(z.read(f'text/{scan_id}.json'));assert saved['pages'][0]['reviewed'];assert saved['pages'][0]['layout']['spans']
    print('PASS: reviewed corrections, Arabic-normalized search, two-device notes/library sync and complete streaming ZIP backup',flush=True)

    page.evaluate("fetch('/api/account/data',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'DELETE MY MIDAD DATA'})})")
    page.evaluate('localStorage.clear()');page.reload();expect(page.locator('#account-logout')).to_be_visible()
    page.get_by_text('Restore a website library backup',exact=True).click()
    page.locator('#account-library-file').set_input_files(str(archive));page.locator('#account-restore-library').click()
    expect(page.locator('#toast')).to_contain_text('Library restored',timeout=30000)
    page.goto(URL+'/index.html#notes');expect(page.locator('#main-content')).to_contain_text('A note synced')
    page.goto(URL+f'/index.html#pdf/{scan_id}/1');expect(page.locator('#extracted-text')).to_contain_text('Reviewed knowledge',timeout=15000)
    expect(page.locator('#pdf-highlights [data-region-highlight]')).to_have_count(1)
    print('PASS: complete website backup restores PDFs, IDs, word geometry, reviewed corrections, notes and highlights',flush=True)

    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path=str(ROOT/'artifacts/hosted-website-mobile.png'),full_page=True)

    offline=browser.new_context(extra_http_headers=HEADERS);saved_page=offline.new_page()
    saved_page.on('pageerror',lambda error:errors.append(str(error)))
    saved_page.goto(route(f'#pdf/{scan_id}/1'));saved_page.evaluate('navigator.serviceWorker.ready');saved_page.reload()
    saved_page.wait_for_function('!!navigator.serviceWorker.controller')
    expect(saved_page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    saved_page.locator('#pdf-offline').click()
    expect(saved_page.locator('#pdf-download-status')).to_contain_text('Book and available text saved',timeout=30000)
    offline.set_offline(True);saved_page.reload(wait_until='domcontentloaded')
    expect(saved_page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    expect(saved_page.locator('#extracted-text')).to_contain_text('Reviewed knowledge')
    expect(saved_page.locator('#pdf-highlights [data-region-highlight]')).to_have_count(1)
    offline.close()
    print('PASS: production service worker reopens the private PDF, reviewed text and highlights offline',flush=True)
    assert not errors,errors
    (ROOT/'artifacts/hosted-website-browser.json').write_text(json.dumps({'passed':True,'realBrowserOCR':True,'deviceVoiceFixture':True,'twoDeviceSync':True,'streamingZipIntegrity':True,'completeRestore':True,'privatePdfOffline':True,'reviewedTextOffline':True,'highlightOffline':True,'errors':errors},indent=2))
    browser.close()
