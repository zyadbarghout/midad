"""User-facing removal, undo, note preservation and optional Gemma study flows."""
import sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect
from local_test_service import local_service
from pdf_fixtures import digital_pdf

with local_service() as (url,data),sync_playwright() as p:
    fixture=data/'Annotation regression.pdf';digital_pdf(fixture)
    browser=p.chromium.launch(channel='chrome',headless=True);context=browser.new_context(viewport={'width':1440,'height':1050},service_workers='block');page=context.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/api/library/ai/status**',lambda r:r.fulfill(json={'available':True,'model':'gemma3:4b','detail':'Test model ready'}))
    page.goto(url+'/#account');page.locator('#account-register [name=name]').fill('Annotation Reader');page.locator('#account-register [name=username]').fill('annotation-reader');page.locator('#account-register [name=password]').fill('Annotation regression password 125');page.locator('#account-register [name=include_existing]').uncheck();page.locator('#account-register button').click();expect(page.locator('#account-logout')).to_be_visible(timeout=20000)
    key=page.evaluate('"midad-account-"+JSON.parse(localStorage.getItem("midad-active-account")).id+"-study-v1"')
    page.goto(url+'/#library');page.locator('.library-upload>summary').click();page.locator('#upload-language').select_option('eng');page.locator('#pdf-upload').set_input_files(str(fixture))
    card=page.locator('.edition-card').filter(has=page.get_by_role('heading',name='Annotation regression',exact=True));expect(card).to_be_visible(timeout=30000);href=card.locator('a.btn').get_attribute('href');book=href.split('/')[1];card.locator('a.btn').click()
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000);expect(page.locator('#extracted-text')).to_contain_text('Midad',timeout=20000)
    state=lambda:page.evaluate('(key)=>JSON.parse(localStorage.getItem(key))',key)
    def select_text(selector):
        page.locator(selector).scroll_into_view_if_needed()
        page.locator(selector).evaluate('''el=>{const n=document.createTreeWalker(el,NodeFilter.SHOW_TEXT).nextNode();const r=document.createRange();r.setStart(n,0);r.setEnd(n,Math.min(12,n.length));const s=getSelection();s.removeAllRanges();s.addRange(r)}''')
        expect(page.locator('.annotation-popover:visible')).to_be_visible()
    select_text('#extracted-text');page.locator('.annotation-popover:visible [data-annotation-save]').click()
    assert page.evaluate('getSelection().isCollapsed')
    text_id=state()['highlights'][0]['id']
    page.locator('.annotation-popover:visible [data-annotation-note]').click();page.locator('#pdf-note').fill('Keep this note when its highlight is removed.');page.locator('#pdf-save-note').click()
    page.locator('#text-highlight-list [data-remove-text-highlight]').click();assert not state()['highlights'];assert len(state()['notes'])==1 and not state()['notes'][0].get('highlightId')
    page.locator('.annotation-popover:visible [data-annotation-undo]').click();assert state()['notes'][0]['highlightId']==text_id
    page.locator('#extracted-text [data-text-highlight]').click();expect(page.locator('.annotation-popover:visible [data-annotation-delete]')).to_have_text('Remove highlight')
    page.locator('.annotation-popover:visible [data-annotation-delete]').click();page.reload();expect(page.locator('#text-highlight-list [data-remove-text-highlight]')).to_have_count(0);assert len(state()['notes'])==1
    print('PASS: extracted-text removal, reopened toolbar, undo, linked notes and persisted deletion',flush=True)
    expect(page.locator('#pdf-word-layer span').first).to_be_attached(timeout=20000);select_text('#pdf-word-layer span')
    page.locator('.annotation-popover:visible [data-ink=yellow]').click();region=state()['highlights'][0]
    page.locator('.annotation-popover:visible [data-annotation-close]').click();page.locator('#pdf-highlights [data-region-highlight]').first.click();expect(page.locator('.annotation-popover:visible [data-annotation-delete]')).to_be_visible()
    page.locator('#pdf-highlights [data-region-highlight]').first.focus();page.keyboard.press('Delete');assert not state()['highlights'];page.locator('.annotation-popover:visible [data-annotation-undo]').click();assert state()['highlights'][0]['id']==region['id']
    page.set_viewport_size({'width':390,'height':844});page.locator('#pdf-highlight-list [data-region-delete]').click();assert not state()['highlights'];assert page.locator('.annotation-popover:visible').evaluate('el=>el.getBoundingClientRect().right<=innerWidth&&el.getBoundingClientRect().left>=0')
    print('PASS: PDF word highlights reopen, keyboard deletion, undo and mobile removal',flush=True)
    question='What does the passage say about knowledge?';quote='Searchable knowledge.'
    def answer(route):
        body=route.request.post_data_json;assert body['document_id']==book and body['reviewed_only']
        route.fulfill(json={'answer':'The passage describes searchable knowledge.','citations':[{'source_id':'S1','quote':quote}],'sources':[{'id':'S1','documentId':book,'page':1,'title':'Annotation regression','reviewed':True,'text':quote}],'model':'gemma3:4b'})
    page.route('**/api/library/ai/ask**',answer);page.locator('.study-ai-panel>summary').click();page.locator('[data-ai-question]').fill(question);page.locator('[data-ai-ask]').click();expect(page.locator('[data-ai-answer]')).to_contain_text(quote);expect(page.locator('[data-ai-answer] a')).to_have_attribute('href','#pdf/'+book+'/1')
    def quiz(route):
        body=route.request.post_data_json;assert body['count']<=10 and body['passages'];source=body['passages'][0]
        route.fulfill(json={'cards':[{'id':'ai-browser-question','type':'choice','front':'Which phrase is quoted?','back':'Knowledge','quote':source['text'][:40],'title':source['title'],'lessonId':source.get('lessonId','ajurr-1'),'verified':False,'createdAt':'2026-10-23T12:00:00Z','choices':['Knowledge','Guesswork','Distraction','Haste'],'answer':0}],'model':'gemma3:4b','usedPassages':1})
    page.route('**/api/library/ai/quiz**',quiz);page.goto(url+'/#review');page.locator('#quiz-generator').select_option('gemma');page.locator('#quiz-generate').click();expect(page.locator('[data-quiz-verified]')).not_to_be_checked();page.locator('[data-generated-draft]').click();assert state()['studyCards'][0]['verified'] is False
    print('PASS: Gemma answer citations and unchecked quiz drafts through provider fixtures',flush=True)
    page.goto(url+'/#read/ajurr-1');select_text('.book-main-text');page.locator('.annotation-popover:visible [data-annotation-save]').click();page.locator('[data-delete-text]').click();assert not state()['highlights'];page.locator('.annotation-popover:visible [data-annotation-undo]').click();assert len(state()['highlights'])==1
    assert not errors,errors
    print('PASS: excerpt removal and undo; no uncaught browser errors',flush=True);browser.close()
