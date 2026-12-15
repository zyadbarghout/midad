"""Real account UI: generated quizzes, offline continuation and cross-book FTS."""
import sys,json,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect
from local_test_service import local_service
from pdf_fixtures import digital_pdf

with local_service() as (url,data),sync_playwright() as p:
    fixture=data/'Search and quiz.pdf';digital_pdf(fixture)
    browser=p.chromium.launch(channel='chrome',headless=True);context=browser.new_context(viewport={'width':1440,'height':1050});page=context.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto(url+'/#account');page.locator('#account-register [name=name]').fill('Quiz Reader');page.locator('#account-register [name=username]').fill('quiz-reader');page.locator('#account-register [name=password]').fill('Quiz and search test 125');page.locator('#account-register [name=include_existing]').uncheck();page.locator('#account-register button').click();expect(page.locator('#account-logout')).to_be_visible(timeout=20000)
    page.goto(url+'/#library');page.locator('.library-upload>summary').click();page.locator('#upload-language').select_option('eng');page.locator('#pdf-upload').set_input_files(str(fixture))
    card=page.locator('.edition-card').filter(has=page.get_by_role('heading',name='Search and quiz',exact=True));expect(card).to_be_visible(timeout=30000)
    href=card.locator('a.btn').get_attribute('href');book=href.split('/')[1]
    page.wait_for_function('''async id=>(await(await fetch('/api/documents/'+id+'/extraction')).json()).counts.complete===1''',arg=book,timeout=20000)
    page.locator('.fulltext-panel>summary').click();page.locator('#fulltext-query').fill('knowledge Midad');page.locator('#fulltext-form button').click()
    expect(page.locator('#fulltext-status')).to_contain_text('1 matching pages');expect(page.locator('#fulltext-results')).to_contain_text('Searchable knowledge')
    page.locator('#fulltext-mode').select_option('phrase');page.locator('#fulltext-form button').click();expect(page.locator('#fulltext-status')).to_contain_text('0 matching pages')
    page.locator('#fulltext-query').fill('Searchable know');page.locator('#fulltext-mode').select_option('prefix');page.locator('#fulltext-form button').click();expect(page.locator('#fulltext-status')).to_contain_text('1 matching pages')
    print('PASS: account-wide full-text search supports all words, phrases, prefixes and original page links',flush=True)
    page.goto(url+'/#review');page.locator('#quiz-generate').click();expect(page.locator('.quiz-candidate')).to_have_count(6)
    page.locator('[data-generated-start]').click();expect(page.locator('.recall-card')).to_contain_text('QUIZ')
    # Answer one incorrectly, reload after checking, then finish the rest correctly.
    state=page.evaluate('''()=>JSON.parse(localStorage.getItem('midad-account-'+JSON.parse(localStorage.getItem('midad-active-account')).id+'-study-v1'))''')
    first=next(c for c in state['studyCards'] if c['id']==state['recallSession']['ids'][0]);wrong=(first['answer']+1)%len(first['choices'])
    page.locator(f'[data-recall-choice="{wrong}"]').click();page.locator('[data-recall-reveal]').click();expect(page.locator('.choice-feedback')).to_contain_text('Incorrect')
    page.wait_for_function('navigator.serviceWorker.controller!==null',timeout=30000);context.set_offline(True);page.reload();expect(page.locator('.choice-feedback')).to_contain_text('Incorrect');page.locator('[data-quiz-next]').click()
    while page.locator('[data-recall-choice]').count():
        state=page.evaluate('''()=>JSON.parse(localStorage.getItem('midad-account-'+JSON.parse(localStorage.getItem('midad-active-account')).id+'-study-v1'))''');session=state['recallSession'];current=next(c for c in state['studyCards'] if c['id']==session['ids'][session['index']])
        page.locator(f'[data-recall-choice="{current["answer"]}"]').click();page.locator('[data-recall-reveal]').click();page.locator('[data-quiz-next]').click()
    expect(page.locator('.quiz-score')).to_have_text('5 / 6 correct · 83%');page.locator('[data-quiz-retry]').click();expect(page.locator('.quiz-progress')).to_have_attribute('max','1')
    page.locator(f'[data-recall-choice="{first["answer"]}"]').click();page.locator('[data-recall-reveal]').click();page.locator('[data-quiz-next]').click();expect(page.locator('.quiz-score')).to_have_text('1 / 1 correct · 100%')
    context.set_offline(False);page.wait_for_function('''async()=>{const d=await(await fetch('/api/account/study')).json();return d.state?.quizHistory?.length===2&&d.state?.recallSession?.mode==='quiz'}''',timeout=20000)
    page.screenshot(path=str(ROOT/'artifacts/generated-quiz-results.png'),full_page=True)
    print('PASS: generated Arabic quiz grades answers, resumes offline, records results, retries misses and syncs to account',flush=True)
    page.goto(url+href);expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    # Supply a longer checked passage while exercising the reader's actual source context.
    page.evaluate('''async id=>{const p=await(await fetch('/api/documents/'+id+'/pages/1')).json();await fetch('/api/documents/'+id+'/pages/1',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'A good study habit begins with careful reading of the original passage. Review the source and return to difficult words before testing your memory.',revision:p.revision,reviewed:true})})}''',book)
    page.locator('#pdf-build-quiz').click();dialog=page.locator('.passage-quiz-dialog');expect(dialog).to_be_visible();dialog.locator('#quiz-generate').click();expect(dialog.locator('.quiz-candidate')).to_have_count(2)
    for checkbox in dialog.locator('[data-quiz-verified]').all():checkbox.check()
    dialog.locator('[data-generated-start]').click();expect(page.locator('.recall-card')).to_be_visible();page.locator('[data-recall-choice]').first.click();page.locator('[data-recall-reveal]').click();expect(page.locator('.recall-source-link')).to_have_attribute('href',f'#pdf/{book}/1')
    # Exercise the real read-only comparison API with Tesseract; other engine availability is tested separately.
    before=page.request.get(url+f'/api/documents/{book}/pages/1').json()
    result=page.request.post(url+f'/api/documents/{book}/ocr-preview',data={'page':1,'engines':['tesseract']},timeout=30000).json();assert result['saved'] is False;assert 'Midad' in result['results'][0]['text']
    assert page.request.get(url+f'/api/documents/{book}/pages/1').json()==before
    print('PASS: reader-generated quiz preserves PDF reference; real Tesseract comparison leaves checked text unchanged',flush=True)
    page.goto(url+href);expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    page.locator('#pdf-offline').click();expect(page.locator('#pdf-offline')).to_have_text('Book saved offline',timeout=30000);expect(page.locator('#pdf-offline')).to_be_enabled()
    context.set_offline(True);page.goto(url+'/#library');page.locator('.fulltext-panel>summary').click();page.locator('#fulltext-query').fill('careful reading');page.locator('#fulltext-form button').click();expect(page.locator('#fulltext-status')).to_contain_text('1 matching pages');expect(page.locator('#fulltext-status')).to_contain_text('offline search')
    page.goto(url+'/#review');page.locator('#quiz-source').select_option('book:'+book);page.locator('#quiz-through').fill('1');page.locator('#quiz-generate').click();expect(page.locator('.quiz-candidate')).to_have_count(2)
    context.set_offline(False);print('PASS: saved book text supports cross-book search and page-range quiz generation offline',flush=True)
    page.goto(url+'/#discover');page.locator('#catalog-query').fill('Ghazali');page.locator('#catalog-field').select_option('author');page.locator('#catalog-provider').select_option('all');page.locator('#catalog-search button').click();expect(page.locator('#catalog-status')).to_contain_text('NYU ACO + Open Library',timeout=60000);assert page.locator('.catalog-card').count()>0
    print('PASS: live federated author search combines both external catalogs',flush=True)
    for width in (390,320):
        page.set_viewport_size({'width':width,'height':844});page.goto(url+'/#review');expect(page.locator('#quiz-builder-form')).to_be_visible();page.locator('#quiz-generate').click();expect(page.locator('.quiz-candidate')).to_have_count(6);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if width==390:page.screenshot(path=str(ROOT/'artifacts/quiz-builder-mobile.png'),full_page=True)
    assert not errors,errors;browser.close();print('PASS: generated quiz layouts fit 320px and 390px without browser errors',flush=True)
