"""Real scanned-PDF selection/OCR and page preparation; device voice is a fixture."""
import json
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect
from local_test_service import local_service

with local_service() as (url,data),sync_playwright() as p:
    image=Image.new('RGB',(1500,900),'white');draw=ImageDraw.Draw(image)
    font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',55)
    draw.text((100,160),'Careful reading builds knowledge.',font=font,fill='black')
    draw.text((100,260),'Review the original page before saving notes.',font=font,fill='black')
    fixture=data/'Selectable scan.pdf';image.save(fixture,'PDF',resolution=150)
    browser=p.chromium.launch(channel='chrome',headless=True)
    context=browser.new_context(viewport={'width':1440,'height':1000},service_workers='block')
    context.add_init_script('''
      window.__spoken=[];
      window.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
      const engine=new EventTarget();
      engine.getVoices=()=>[{lang:'en-US',name:'Test English',localService:true},{lang:'ar-SA',name:'Test Arabic',localService:true}];
      engine.speak=u=>{window.__utterance=u;window.__spoken.push(u.text);u.onstart?.();};
      engine.cancel=()=>{};engine.pause=()=>{window.__paused=true;};engine.resume=()=>{window.__paused=false;};
      Object.defineProperty(window,'speechSynthesis',{value:engine});
    ''')
    page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url+'/#account')
    page.locator('#account-register [name=name]').fill('PDF Reader');page.locator('#account-register [name=username]').fill('pdf-reader')
    page.locator('#account-register [name=password]').fill('PDF reader test password 125');page.locator('#account-register [name=include_existing]').uncheck()
    page.locator('#account-register button').click();expect(page.locator('#account-logout')).to_be_visible(timeout=20000)
    account=page.evaluate('JSON.parse(localStorage.getItem("midad-active-account")).id')
    page.goto(url+'/#library');page.locator('.library-upload>summary').click();page.locator('#upload-language').select_option('eng')
    page.locator('#pdf-upload').set_input_files(str(fixture))
    card=page.locator('.edition-card').filter(has=page.get_by_role('heading',name='Selectable scan',exact=True))
    expect(card).to_be_visible(timeout=30000);href=card.locator('a.btn').get_attribute('href');book=href.split('/')[1]
    page.wait_for_function('''async id=>(await(await fetch('/api/documents/'+id+'/pages/1')).json()).layout?.spans?.length>5''',arg=book)
    page.goto(url+href);expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    try:expect(page.locator('#pdf-word-layer')).to_have_attribute('data-source','ocr',timeout=15000)
    except Exception:
        print('TEXT LAYER DIAGNOSTIC',page.locator('#pdf-word-status').inner_text(),errors,flush=True)
        print(page.evaluate('''async id=>{const data=await(await fetch('/api/documents/'+id+'/pages/1')).json();return {id,keys:Object.keys(data),source:data.source,spans:data.layout?.spans?.length}}''',book),flush=True)
        print(page.evaluate('''()=>({book:document.querySelector('#pdf-workspace').dataset.book,page:document.querySelector('#pdf-workspace').dataset.page,canvas:document.querySelector('#pdf-canvas').dataset.page})'''),flush=True)
        raise
    expect(page.locator('#pdf-word-status')).to_contain_text('recognized words')
    word=page.locator('#pdf-word-layer span').filter(has_text='knowledge').first
    word.scroll_into_view_if_needed();box=word.bounding_box()
    page.mouse.move(box['x']+1,box['y']+box['height']/2);page.mouse.down()
    page.mouse.move(box['x']+box['width']-1,box['y']+box['height']/2,steps=12);page.mouse.up()
    expect(page.locator('.annotation-popover:visible')).to_be_visible()
    page.locator('.annotation-popover:visible [data-annotation-save]').click()
    expect(page.locator('#pdf-highlights [data-region-highlight]')).to_have_count(1)
    state=page.evaluate('id=>JSON.parse(localStorage.getItem("midad-account-"+id+"-study-v1"))',account)
    assert 'knowledge' in state['highlights'][0]['quote'].lower(),state['highlights']
    rect=state['highlights'][0]['rect'];assert 0<=rect['x']<rect['x']+rect['w']<=1.000001
    page.reload();expect(page.locator('#pdf-highlights [data-region-highlight]')).to_have_count(1)
    print('PASS: real scan OCR positions support mouse word selection and persistent PDF highlights',flush=True)

    # Reset only this disposable fixture so Listen must recognize its page itself.
    with closing(sqlite3.connect(data/'accounts'/account/'library.sqlite3')) as db:
        db.execute("UPDATE pages SET text='',original_text='',source='pending',layout_json='{}',revision=0 WHERE document_id=?",(book,))
        db.commit()
    page.reload();expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    page.locator('#reader-voice-mode').select_option('device')
    page.locator('#reader-narrate-page').click()
    expect(page.locator('#readalong-status')).to_contain_text('Passage 1',timeout=30000)
    assert 'knowledge' in page.evaluate('window.__spoken[0]').lower()
    page.locator('#dock-play').click();assert page.evaluate('window.__paused')
    page.locator('#dock-play').click();assert page.evaluate('window.__paused') is False
    page.evaluate('window.__utterance.onend()');expect(page.locator('#readalong-status')).to_contain_text('complete')
    print('PASS: Listen prepares an unextracted page and device narration pauses/resumes/completes',flush=True)

    page.locator('#reader-voice-mode').select_option('local')
    page.route('**/api/speech/v1/tts/synthesize',lambda r:r.fulfill(status=503,json={'detail':'The test speech service is busy. Try a device voice.'}))
    page.locator('#reader-narrate-page').click()
    expect(page.locator('#readalong-status')).to_contain_text('test speech service is busy',timeout=15000)
    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path=str(ROOT/'artifacts/pdf-selection-listening-mobile.png'),full_page=True)
    assert not errors,errors
    (ROOT/'artifacts/pdf-selection-listening.json').write_text(json.dumps({'passed':True,'realScanOCR':True,'deviceVoiceFixture':True,'errors':errors},indent=2),encoding='utf-8')
    browser.close();print('PASS: useful speech errors, phone layout and no uncaught browser errors',flush=True)
