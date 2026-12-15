"""All real books and a live local-model quiz in a disposable browser/account library."""
import json
import os
import sys
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect
from local_test_service import local_service

config=json.loads((ROOT/'prototype/corpus.json').read_text(encoding='utf-8'))
report={'passed':False,'errors':[]}
with local_service() as (url,data),sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True);context=browser.new_context(viewport={'width':1440,'height':1000})
    page=context.new_page();page.on('pageerror',lambda error:report['errors'].append(str(error)))
    page.goto(url+'/#account');page.locator('#account-register [name=name]').fill('Study Pilot')
    page.locator('#account-register [name=username]').fill('study-pilot');page.locator('#account-register [name=password]').fill('Study pilot test password 125')
    page.locator('#account-register [name=include_existing]').uncheck();page.locator('#account-register button').click()
    expect(page.locator('#account-logout')).to_be_visible(timeout=20000)
    page.goto(url+'/#prototype');expect(page.locator('#corpus-add-all')).to_be_enabled(timeout=20000)
    expect(page.locator('#corpus-books article')).to_have_count(len(config['books']))
    page.locator('#corpus-add-all').click();expect(page.locator('#full-books .edition-card')).to_have_count(len(config['books'])+2,timeout=120000)
    print('PASS: all prepared editions imported into a disposable account',flush=True)
    book=page.locator('.edition-card').filter(has=page.get_by_role('heading',name=config['books'][0]['title'],exact=True))
    href=book.locator('a.btn-dark').first.get_attribute('href');identifier=href.split('/')[1];page.goto(url+'/'+href)
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    page.locator('#pdf-page').fill('2');page.locator('#pdf-jump button').click()
    expect(page.locator('#pdf-workspace')).to_have_attribute('data-page','2',timeout=15000)
    expect(page.locator('#pdf-page-quiz')).to_have_attribute('href','/reading-room/#quiz/riyad/2')
    page.locator('#pdf-read').click()
    for number in [5,6]:
        page.locator('#pdf-page').fill(str(number));page.locator('#pdf-jump button').click()
        expect(page.locator('#pdf-workspace')).to_have_attribute('data-page',str(number),timeout=15000)
        if number==5:page.locator('#pdf-read').click()
    page.locator('#pdf-progress-quiz').click()
    expect(page.locator('#quiz-book-scope')).to_have_value('studied');expect(page.locator('#quiz-generator')).to_have_value('gemma')
    expect(page.locator('#quiz-progress-summary')).to_contain_text('2 pages marked studied')
    page.locator('#quiz-generator').select_option('quotation')
    expect(page.locator('#quiz-book-scope')).to_have_value('studied')
    page.locator('#quiz-count').select_option('3')
    page.locator('#quiz-generate').click()
    expect(page.locator('.quiz-candidate')).to_have_count(3,timeout=20000)
    links=page.locator('.quiz-candidate a').evaluate_all('(links)=>links.map(a=>a.hash)')
    assert {int(link.split('/')[-1]) for link in links}=={2,5},links
    report['quotationScopePassed']=True
    page.locator('#quiz-generator').select_option('gemma')
    page.locator('#quiz-count').select_option('1')
    with page.expect_response(lambda response:'/api/library/ai/progress-quiz' in response.url,timeout=240000) as pending:page.locator('#quiz-generate').click()
    response=pending.value;assert response.status==200,response.text();result=response.json()
    assert response.request.post_data_json['pages']==[2,5]
    assert result['usedPages'] and set(result['usedPages'])<={2,5}
    assert len(result['cards'])==1 and not result['cards'][0]['verified'] and result['cards'][0]['page'] in [2,5]
    expect(page.locator('.quiz-candidate')).to_have_count(1);expect(page.locator('[data-quiz-verified]')).not_to_be_checked()
    page.locator('[data-quiz-verified]').check();page.locator('[data-generated-start]').click()
    page.locator('[data-recall-choice="'+str(result['cards'][0]['answer'])+'"]').click();page.locator('[data-recall-reveal]').click()
    expect(page.locator('.choice-feedback')).to_contain_text('Correct');page.locator('[data-quiz-next]').click()
    expect(page.locator('.quiz-score')).to_contain_text('1 / 1')
    report.update({'booksImported':len(config['books']),'visitedPageExcluded':True,'studiedPages':[2,5],'liveModel':result['model'],'card':result['cards'][0],'quizScored':True})
    page.goto(url+'/#prototype');expect(page.locator('#corpus-books article')).to_have_count(len(config['books']))
    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.screenshot(path=str(ROOT/'artifacts/expanded-prototype-mobile.png'),full_page=True)
    assert not report['errors'],report['errors'];report['passed']=True;browser.close()
(ROOT/'artifacts/expanded-prototype-browser.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('PASS: all real editions, explicit studied-page scope, live local RAG quiz, review gate, scoring and mobile layout',flush=True)
