"""Reader UX regressions: stable viewport, real curved turns, persistent players.

Uses actual PDFs/recordings. A recorded WAV fixture isolates player lifecycle
from model availability; real inference has its own book_voice_browser suite.
"""
import sys
import os
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect

URL=os.getenv('MIDAD_TEST_URL','http://localhost:4173')

def ready(page,number=None):
    if number is not None:expect(page.locator('#pdf-workspace')).to_have_attribute('data-page',str(number),timeout=20000)
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)


with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required'])
    context=browser.new_context(viewport={'width':1600,'height':1050},record_video_dir=str(ROOT/'artifacts/reader-ux-video'),record_video_size={'width':1600,'height':1050})
    page=context.new_page();errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(URL+'/#pdf/ajurrumiyya-1866/10');ready(page,10)
    page.evaluate('''() => {window.readerNode=document.querySelector('#pdf-stage');window.audioNode=document.querySelector('#book-audio');window.layoutNode=document.querySelector('.layout');}''')
    page.locator('#pdf-note').fill('Draft kept while turning the book')
    page.locator('#pdf-zoom').select_option('1.25')
    page.wait_for_function('parseFloat(document.querySelector("#pdf-canvas").style.width)>500')
    page.evaluate('''() => {scrollTo({top:240,behavior:"instant"});document.querySelector('#pdf-stage').scrollTop=45;}''')
    bounds=page.locator('#pdf-stage').bounding_box();pan_x=bounds['x']+150;pan_y=max(150,bounds['y']+110)
    page.mouse.move(pan_x,pan_y);page.mouse.down();page.mouse.move(pan_x-70,pan_y-10,steps=5);page.mouse.up()
    expect(page.locator('#pdf-workspace')).to_have_attribute('data-page','10')
    assert page.locator('#pdf-stage').evaluate('el=>el.scrollLeft')>0,'Zoomed drag must pan without turning'
    before=page.evaluate('({window:scrollY,stage:document.querySelector("#pdf-stage").scrollTop})')
    page.locator('#pdf-next').click();page.locator('.page-curl').wait_for();page.wait_for_timeout(220)
    expect(page.locator('.book-spread')).to_have_attribute('data-pages','12,13')
    during=page.evaluate('''() => ['pdf-canvas','pdf-companion'].map(id=>document.getElementById(id).toDataURL())''')
    page.screenshot(path=str(ROOT/'artifacts/reader-0.7-turn.png'))
    ready(page,12)
    after_pixels=page.evaluate('''() => ['pdf-canvas','pdf-companion'].map(id=>document.getElementById(id).toDataURL())''')
    assert during==after_pixels,'Both new leaves must be revealed during the turn, without holding an old page'
    expect(page.locator('#pdf-canvas')).to_have_attribute('data-page','12')
    expect(page.locator('#pdf-companion')).to_have_attribute('data-page','13')
    after=page.evaluate('({window:scrollY,stage:document.querySelector("#pdf-stage").scrollTop})')
    assert abs(before['window']-after['window'])<=1,(before,after)
    assert abs(before['stage']-after['stage'])<=1,(before,after)
    assert page.evaluate('window.readerNode===document.querySelector("#pdf-stage") && window.layoutNode===document.querySelector(".layout")')
    expect(page.locator('#pdf-zoom')).to_have_value('1.25')
    page.locator('#pdf-prev').click();ready(page,10)
    expect(page.locator('#pdf-note')).to_have_value('Draft kept while turning the book')
    # Browser history uses the same mounted reader and viewport too.
    before=page.evaluate('scrollY');page.go_back();ready(page,12)
    assert abs(page.evaluate('scrollY')-before)<=1
    page.go_forward();ready(page,10)
    print('PASS: stable reader DOM, window/inner scroll, zoom, note drafts and browser history',flush=True)

    # Focusing the facing page keeps the physical spread and annotates that page.
    page.locator('#pdf-zoom').select_option('fit')
    page.locator('#companion-page').click();ready(page,11)
    expect(page.locator('.book-spread')).to_have_class(__import__('re').compile('primary-on-left'))
    expect(page.locator('#page-readout')).to_have_text('Pages 10–11 of 38')
    expect(page.locator('#pdf-notes-title')).to_have_text('Notes on page 11')
    expect(page.locator('.page-curl')).to_have_count(0)
    page.locator('#pdf-stage').focus();page.keyboard.press('ArrowLeft');ready(page,12)
    page.keyboard.press('ArrowRight');ready(page,10)
    print('PASS: real spread boundaries, facing-page annotation and keyboard turns',flush=True)

    page.locator('#study-listen-tab').click();expect(page.locator('#reader-listen-panel')).to_be_visible()
    page.wait_for_function('document.querySelector("#book-audio").readyState>=1')
    page.locator('#book-audio').evaluate('a=>{a.currentTime=20;a.volume=0;return a.play();}')
    page.evaluate('scrollTo({top:220,behavior:"instant"})');before=page.evaluate('scrollY')
    page.locator('#pdf-next').click();ready(page,12)
    assert page.evaluate('window.audioNode===document.querySelector("#book-audio") && !window.audioNode.paused && window.audioNode.currentTime>20')
    assert abs(page.evaluate('scrollY')-before)<=1
    page.locator('#book-audio').evaluate('a=>a.pause()')
    fixture=(ROOT/'artifacts/voicetut-sample.wav').read_bytes()
    page.route('**/v1/tts/synthesize',lambda route:route.fulfill(status=200,content_type='audio/wav',body=fixture))
    page.locator('#tts-text').fill('نص لاختبار استمرار مشغل الصوت أثناء تقليب الصفحات')
    page.locator('#tts-generate').click();expect(page.locator('#tts-player')).to_be_visible(timeout=15000)
    page.evaluate('window.speechNode=document.querySelector("#tts-player");window.speechSource=window.speechNode.src;')
    page.locator('#pdf-next').click();ready(page,14)
    assert page.evaluate('window.speechNode===document.querySelector("#tts-player") && window.speechNode.src===window.speechSource')
    expect(page.locator('#tts-text')).to_have_value('نص لاختبار استمرار مشغل الصوت أثناء تقليب الصفحات')
    page.locator('#tts-player').evaluate('a=>a.pause()')
    print('PASS: recordings and generated-voice player survive page turns',flush=True)

    # Advanced controls stay out of the way; text editor/size survive turns.
    page.locator('#show-text-editor').click();page.locator('#page-correction').fill('A correction draft stays on its own page')
    page.locator('#text-size-larger').click()
    page.evaluate('scrollTo({top:230,behavior:"instant"})');page.locator('#pdf-next').click();ready(page,16)
    expect(page.locator('#page-text-editor')).to_be_visible()
    expect(page.locator('#extraction-utilities')).not_to_have_attribute('open','')
    page.locator('#pdf-prev').click();ready(page,14)
    expect(page.locator('#page-correction')).to_have_value('A correction draft stays on its own page')
    assert page.locator('#extracted-text').evaluate('el=>parseFloat(el.style.fontSize)')==27
    page.locator('#show-page-text').click()

    page.evaluate('scrollTo({top:230,behavior:"instant"})');page.locator('#reader-focus').click()
    expect(page.locator('body')).to_have_class(__import__('re').compile('reader-focus'))
    expect(page.locator('.sidebar')).not_to_be_visible();assert page.evaluate('scrollY')==0
    page.wait_for_timeout(400);page.screenshot(path=str(ROOT/'artifacts/reader-0.6-focus-desktop.png'))
    page.locator('#pdf-next').click();ready(page,16);assert page.evaluate('scrollY')==0
    page.keyboard.press('Escape');expect(page.locator('.sidebar')).to_be_visible()
    page.locator('#study-notes-tab').click();page.locator('#pdf-note').fill('typing f must not enter focus')
    page.locator('#pdf-note').press('f');assert not page.locator('body').evaluate('el=>el.classList.contains("reader-focus")')
    print('PASS: focus/escape, typing-safe shortcuts and persistent correction view/reading size',flush=True)

    # Mobile reading has one page, explicit unavailable spread mode and no overflow.
    page.set_viewport_size({'width':390,'height':844});page.locator('#pdf-zoom').select_option('fit')
    page.wait_for_timeout(400);expect(page.locator('.companion-leaf')).not_to_be_visible()
    expect(page.locator('#book-spread-mode')).to_be_disabled()
    page.evaluate('scrollTo({top:240,behavior:"instant"})');before=page.evaluate('scrollY')
    page.locator('#pdf-next').click();ready(page,17);assert abs(page.evaluate('scrollY')-before)<=1
    expect(page.locator('#book-single-mode')).to_have_attribute('aria-pressed','true')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.locator('#reader-focus').click();page.wait_for_timeout(400);page.screenshot(path=str(ROOT/'artifacts/reader-0.6-mobile.png'))
    page.keyboard.press('Escape')
    page.set_viewport_size({'width':320,'height':740});page.wait_for_timeout(300)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    assert not errors,errors
    print('PASS: 390/320px layout, preserved mobile scroll and single-page navigation',flush=True)
    page.locator('#extraction-utilities').evaluate('el=>el.open=true')
    expect(page.locator('#ocr-engine')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'Advanced OCR controls must fit a narrow screen'
    context.close();page.video.save_as(str(ROOT/'artifacts/reader-0.6-test-recording.webm'))

    reduced=browser.new_context(viewport={'width':1440,'height':1000},reduced_motion='reduce')
    page=reduced.new_page();pending=[]
    page.route('**/assets/books/ajurrumiyya-1866.pdf',lambda route:pending.append(route))
    page.goto(URL+'/#pdf/ajurrumiyya-1866/10');expect(page.locator('#pdf-workspace')).to_be_visible()
    expect(page.locator('#pdf-next')).to_be_disabled()
    for _ in range(50):
        if pending:break
        page.wait_for_timeout(50)
    assert pending,'PDF request should be paused by the test'
    page.evaluate('location.hash="pdf/ajurrumiyya-1866/12"');page.wait_for_timeout(50)
    for request in pending:request.continue_()
    page.unroute('**/assets/books/ajurrumiyya-1866.pdf');ready(page,12)
    page.evaluate('location.hash="pdf/ajurrumiyya-1866/10"');ready(page,10)
    page.evaluate('''() => {window.curls=0;new MutationObserver(items=>items.forEach(item=>item.addedNodes.forEach(node=>{if(node.classList?.contains('page-curl'))window.curls++;}))).observe(document.querySelector('.book-spread'),{childList:true});scrollTo({top:200,behavior:"instant"});}''')
    page.locator('#pdf-next').click();ready(page,12)
    assert page.evaluate('window.curls')==0
    assert abs(page.evaluate('scrollY')-200)<=1
    reduced.close();browser.close()
    print('PASS: reduced motion changes pages without a curl or viewport jump',flush=True)
    print('All reader experience checks passed.',flush=True)
