"""Real UI: native PDF selection, annotation editing, book OCR, review and live search."""
import sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect
from local_test_service import local_service
from pdf_fixtures import digital_pdf
from pypdf import PdfReader,PdfWriter
from PIL import Image,ImageDraw,ImageFont

with local_service() as (url,data),sync_playwright() as p:
    original=data/'single.pdf';digital_pdf(original)
    image=Image.new('RGB',(1600,1100),'white');draw=ImageDraw.Draw(image);font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',58)
    draw.text((110,220),'Midad scanned pages',font=font,fill='black');draw.text((110,330),'A library for thoughtful reading.',font=font,fill='black')
    scan=data/'scan.pdf';image.save(scan,'PDF',resolution=150)
    fixture=data/'Whole book workflow.pdf';writer=PdfWriter()
    writer.add_page(PdfReader(original).pages[0]);writer.add_page(PdfReader(scan).pages[0]);writer.add_page(PdfReader(original).pages[0]);writer.write(fixture)
    browser=p.chromium.launch(channel='chrome',headless=True);context=browser.new_context(viewport={'width':1440,'height':1050});page=context.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto(url+'/#account');page.locator('#account-register [name=name]').fill('Workflow Reader');page.locator('#account-register [name=username]').fill('workflow-reader');page.locator('#account-register [name=password]').fill('Workflow test password 125');page.locator('#account-register [name=include_existing]').uncheck();page.locator('#account-register button').click();expect(page.locator('#account-logout')).to_be_visible(timeout=20000)
    key=page.evaluate('"midad-account-"+JSON.parse(localStorage.getItem("midad-active-account")).id+"-study-v1"')
    page.goto(url+'/#library');page.locator('.library-upload>summary').click();page.locator('#upload-language').select_option('eng');page.locator('#pdf-upload').set_input_files(str(fixture))
    card=page.locator('.edition-card').filter(has=page.get_by_role('heading',name='Whole book workflow',exact=True));expect(card).to_be_visible(timeout=30000)
    href=card.locator('a.btn').get_attribute('href');book=href.split('/')[1];card.locator('a.btn').click();expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    page.wait_for_function('''async id=>{const d=await(await fetch('/api/documents/'+id+'/extraction')).json();return !d.document.job_active&&d.counts.complete===3}''',arg=book,timeout=45000)
    page.reload();expect(page.locator('#ocr-job-metrics')).to_contain_text('3 / 3 extracted',timeout=20000)
    data_pages=page.evaluate('''async id=>Promise.all([1,2,3].map(async n=>(await fetch('/api/documents/'+id+'/pages/'+n)).json()))''',book)
    assert all(v['text'].strip() for v in data_pages);assert data_pages[1]['source']=='ocr'
    page.locator('#extraction-utilities').evaluate('el=>el.open=true');page.locator('.cloud-ocr-panel>summary').click()
    expect(page.locator('#cloud-ocr-start')).to_be_disabled();page.locator('#cloud-ocr-key').fill('midad-test-key-not-real');expect(page.locator('#cloud-ocr-start')).to_be_disabled()
    cloud_requests=[]
    def reject_cloud(route):
        cloud_requests.append(route.request.post_data_json)
        route.fulfill(status=400,content_type='application/json',body=json.dumps({'detail':'Test provider response; no external call was made.'}))
    page.route('**/api/documents/**/cloud-ocr**',reject_cloud);page.locator('#cloud-ocr-consent').check();page.locator('#cloud-ocr-start').click();expect(page.locator('#cloud-ocr-status')).to_contain_text('no external call')
    assert cloud_requests[0]['consent'] is True
    assert 'midad-test-key-not-real' not in page.evaluate('JSON.stringify({...localStorage})')
    page.locator('#cloud-ocr-key').fill('');page.locator('#cloud-ocr-consent').uncheck();page.locator('#extraction-utilities').evaluate('el=>el.open=false')
    print('PASS: one upload extracts every page of a mixed three-page book, including a real scan',flush=True)
    expect(page.locator('#pdf-word-layer span').first).to_be_attached(timeout=20000)
    span=page.locator('#pdf-word-layer span').first;span.scroll_into_view_if_needed();bounds=span.bounding_box()
    page.mouse.move(bounds['x']+2,bounds['y']+bounds['height']/2);page.mouse.down();page.mouse.move(bounds['x']+min(120,bounds['width']-3),bounds['y']+bounds['height']/2,steps=12);page.mouse.up()
    assert page.evaluate('getSelection().toString().length')>2
    expect(page.locator('#pdf-workspace')).to_have_attribute('data-page','1')
    page.evaluate('getSelection().removeAllRanges()')
    page.locator('#pdf-word-layer').evaluate('''el=>{const span=Array.from(el.querySelectorAll('span')).find(s=>s.textContent.length>12);const r=document.createRange();r.setStart(span.firstChild,0);r.setEnd(span.firstChild,12);const s=getSelection();s.removeAllRanges();s.addRange(r)}''')
    popover=page.locator('.annotation-popover:visible');expect(popover).to_be_visible();popover.locator('[data-ink=green]').click();popover.locator('[data-annotation-style]').select_option('underline');popover.locator('[data-annotation-opacity]').fill('65');popover.locator('[data-annotation-opacity]').dispatch_event('change')
    state=page.evaluate('(key)=>JSON.parse(localStorage.getItem(key))',key);h=state['highlights'][0];assert h['kind']=='region' and h['rects'] and h['quote'];assert h['color']=='green' and h['style']=='underline' and h['opacity']==.65
    assert len(state['highlights'])==1
    page.screenshot(path=str(ROOT/'artifacts/annotation-options-upgrade.png'),full_page=True)
    page.evaluate('getSelection().removeAllRanges()')
    page.locator('[data-region-highlight="'+h['id']+'"]').first.click()
    popover.locator('[data-annotation-card]').click();expect(page.locator('#study-card-form')).to_be_visible()
    form=page.locator('#study-card-form');form.locator('[name=front]').fill('What phrase did you select from this page?');form.locator('[name=verified]').check();form.get_by_role('button',name='Save card',exact=True).click();expect(page.locator('.card-editor')).to_have_count(0)
    print('PASS: native PDF word selection, floating colors/underline/opacity and source-linked card capture',flush=True)
    page.evaluate('getSelection().removeAllRanges()');page.locator('#pdf-highlight-mode').click();bounds=page.locator('#pdf-highlights').bounding_box();x,y=bounds['x']+bounds['width']*.25,bounds['y']+bounds['height']*.3
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+80,y+30,steps=12);page.mouse.up()
    popover=page.locator('.annotation-popover:visible');popover.locator('[data-annotation-close]').click();expect(page.locator('#pdf-highlight-mode')).to_have_attribute('aria-pressed','false')
    state=page.evaluate('(key)=>JSON.parse(localStorage.getItem(key))',key);region=next(h for h in state['highlights'] if not h.get('rects'));mark=page.locator('[data-region-highlight="'+region['id']+'"]').first;box=mark.bounding_box()
    page.mouse.move(box['x']+10,box['y']+10);page.mouse.down();page.mouse.move(box['x']+40,box['y']+30,steps=10);page.mouse.up()
    changed=page.evaluate('([key,id])=>JSON.parse(localStorage.getItem(key)).highlights.find(h=>h.id===id)',[key,region['id']]);assert changed['rect']['x']>region['rect']['x']
    page.locator('.annotation-popover:visible [data-annotation-undo]').click()
    restored=page.evaluate('([key,id])=>JSON.parse(localStorage.getItem(key)).highlights.find(h=>h.id===id)',[key,region['id']]);assert restored['rect']==region['rect']
    print('PASS: smooth scan-area creation, moving and undo preserve annotation geometry',flush=True)
    page.goto(url+'/#review');expect(page.locator('[data-recall-start=due]')).to_be_enabled();page.locator('[data-recall-start=due]').click();expect(page.locator('.recall-card')).to_be_visible()
    page.locator('[data-recall-reveal]').click();page.reload();expect(page.locator('.recall-answer')).to_be_visible();page.locator('[data-rating=again]').click();expect(page.locator('[data-recall-end]')).to_be_visible();page.locator('[data-recall-end]').click()
    expect(page.locator('[data-recall-start=due]')).to_be_disabled();page.locator('[data-card-new]').click();form=page.locator('#study-card-form');form.locator('[name=type]').select_option('choice');form.locator('[name=front]').fill('Which option matches your checked source?');form.locator('[name=back]').fill('The checked source says knowledge.');form.locator('[name=choices]').fill('Knowledge\nGuesswork\nDistraction');form.locator('[name=answer]').fill('1');form.locator('[name=verified]').check();form.get_by_role('button',name='Save card',exact=True).click()
    page.locator('[data-recall-start=due]').click();page.locator('[data-recall-choice="0"]').click();page.locator('[data-recall-reveal]').click();expect(page.locator('.choice-feedback')).to_contain_text('Correct');page.locator('[data-rating=good]').click();page.locator('[data-recall-end]').click()
    page.locator('[data-action=start-quiz][data-id=practice]').click();expect(page.locator('.quiz-page h1')).to_contain_text('Question 1');page.locator('[data-action=choose-answer]').first.click();page.locator('[data-action=submit-answer]').click();page.reload();expect(page.locator('.answer-explanation')).to_be_visible();page.locator('[data-action=next-question]').click();expect(page.locator('.quiz-page h1')).to_contain_text('Question 2')
    page.wait_for_function('navigator.serviceWorker.controller!==null',timeout=30000)
    context.set_offline(True);page.reload();expect(page.locator('.quiz-page h1')).to_contain_text('Question 2',timeout=20000)
    context.set_offline(False)
    page.wait_for_function('''async()=>{const data=await(await fetch('/api/account/study')).json();return data.state?.studyCards.length===2&&data.state?.quizSession?.index===1}''')
    print('PASS: recall ratings and due scheduling, custom multiple-choice quizzes, source links and reload-safe sessions',flush=True)
    page.goto(url+'/#library');page.locator('#library-online-query').fill('hadith');page.locator('#library-online-search button').click();expect(page.locator('#catalog-status')).to_contain_text('matching volumes',timeout=45000)
    expect(page.locator('.catalog-card')).to_have_count(12);total=int(page.locator('#catalog-status').inner_text().split(' matching')[0].replace(',',''));assert total>31
    page.locator('#catalog-next').click();expect(page.locator('#catalog-page')).to_have_text('Page 2',timeout=45000)
    page.locator('#catalog-provider').select_option('openlibrary');expect(page.locator('#catalog-status')).to_contain_text('from Open Library',timeout=45000)
    page.screenshot(path=str(ROOT/'artifacts/online-catalog-upgrade.png'),full_page=True)
    print('PASS: library-to-live external API search, results beyond local books, pagination and Open Library provider',flush=True)
    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':844});page.goto(url+'/#review');expect(page.locator('.review-workbench')).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if width==390:page.screenshot(path=str(ROOT/'artifacts/review-room-upgrade-mobile.png'),full_page=True)
    page.goto(url+href);expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    page.locator('#pdf-word-layer').evaluate('''el=>{const span=Array.from(el.querySelectorAll('span')).find(s=>s.textContent.length>12);const r=document.createRange();r.setStart(span.firstChild,0);r.setEnd(span.firstChild,12);const s=getSelection();s.removeAllRanges();s.addRange(r)}''')
    expect(page.locator('.annotation-popover:visible')).to_be_visible()
    assert page.locator('.annotation-popover:visible').evaluate('el=>el.getBoundingClientRect().right<=innerWidth&&el.getBoundingClientRect().left>=0')
    assert not errors,errors
    browser.close();print('PASS: mobile review layouts and no uncaught browser errors',flush=True)
