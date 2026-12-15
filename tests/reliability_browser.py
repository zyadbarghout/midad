"""Service outage, custom-port narration and layout checks on a disposable library.

503/401 responses are fixtures; no speech or cloud provider is called.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.tools/python'))
from playwright.sync_api import sync_playwright, expect
from local_test_service import local_service
from pdf_fixtures import digital_pdf

report = {'passed': False, 'widths': [1440, 390, 320], 'routes': [], 'errors': []}
with local_service() as (url, data), sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    # CacheStorage remains real. Blocking the worker lets fixtures represent an
    # unreachable backend while the web server itself is still available.
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, service_workers='block')
    page = context.new_page()
    page.on('pageerror', lambda error: report['errors'].append(str(error)))
    page.goto(url + '/#settings')
    page.locator('#check-voice').click()
    expect(page.locator('#voice-health')).to_contain_text('reachable', timeout=10000)
    health = page.request.get(url + '/api/speech/health')
    assert health.ok and health.json()['ok']
    assert page.request.get(url + '/api/speech/v1/tts/voices').json()['voices']
    # Invalid input verifies the complete POST proxy without starting inference.
    assert page.request.post(url + '/api/speech/v1/tts/synthesize', data={}).status == 422
    print('PASS: speech health, voices and validation work on a custom app/service port', flush=True)

    for width in report['widths']:
        page.set_viewport_size({'width': width, 'height': 900})
        for route in ['home', 'library', 'discover', 'account', 'review', 'cards', 'notes', 'stats', 'settings',
                      'pdf/ajurrumiyya-1866/10', 'pdf/missing/1', 'read/missing', 'book/missing', 'not-a-route']:
            page.goto(url + '/#' + route)
            expect(page.locator('#main-content')).to_be_visible()
            if route.startswith('pdf/ajurr'):
                expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy', 'false', timeout=30000)
            overflow = page.evaluate('document.documentElement.scrollWidth - innerWidth')
            assert overflow <= 1, (width, route, overflow)
            report['routes'].append({'width': width, 'route': route, 'overflow': overflow})
    page.goto(url + '/#home')
    page.locator('.skip-link').focus()
    page.keyboard.press('Enter')
    assert page.evaluate('document.activeElement.id') == 'main-content'
    assert page.evaluate('location.hash') == '#home'
    print('PASS: 42 route/viewport combinations, missing-page handling and keyboard skip link', flush=True)

    blocked_context = browser.new_context()
    blocked_page = blocked_context.new_page()
    blocked_page.on('pageerror', lambda error: report['errors'].append(str(error)))
    blocked_page.add_init_script('''for (const key of ['getItem', 'setItem', 'removeItem'])
      Storage.prototype[key] = function() { throw new DOMException('Storage disabled for test', 'SecurityError'); };''')
    blocked_page.goto(url + '/#home')
    expect(blocked_page.locator('.hero')).to_be_visible()
    expect(blocked_page.locator('#storage-status')).to_be_visible()
    expect(blocked_page.locator('#storage-status')).to_contain_text('Saved data could not be loaded')
    blocked_page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=30000)
    blocked_context.close()
    print('PASS: blocked browser storage shows the reader and recovery warning instead of a blank page', flush=True)

    fixture = data / 'Reliability book.pdf'
    digital_pdf(fixture)
    page.set_viewport_size({'width': 1440, 'height': 1000})
    page.goto(url + '/#account')
    page.locator('#account-register [name=name]').fill('Reliability Reader')
    page.locator('#account-register [name=username]').fill('reliability-reader')
    page.locator('#account-register [name=password]').fill('Reliability test password 125')
    page.locator('#account-register [name=include_existing]').uncheck()
    page.locator('#account-register button').click()
    expect(page.locator('#account-logout')).to_be_visible(timeout=20000)
    page.goto(url + '/#library')
    page.locator('.library-upload>summary').click()
    page.locator('#upload-language').select_option('eng')
    page.locator('#pdf-upload').set_input_files(str(fixture))
    card = page.locator('.edition-card').filter(has=page.get_by_role('heading', name='Reliability book', exact=True))
    expect(card).to_be_visible(timeout=30000)
    href = card.locator('a.btn').get_attribute('href')
    book = href.split('/')[1]
    page.wait_for_function('''async id => (await (await fetch('/api/documents/'+id+'/extraction')).json()).counts.complete === 1''', arg=book)
    page.evaluate('''async id => {
      const old = await (await fetch('/api/documents/'+id+'/pages/1')).json();
      const response = await fetch('/api/documents/'+id+'/pages/1', {method:'PUT', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text:'Careful reading of the original passage helps students compare quotations before saving notes. Daily review and thoughtful study strengthen knowledge and memory.', revision:old.revision, reviewed:true})});
      if (!response.ok) throw Error('Fixture correction failed');
    }''', book)
    page.goto(url + href)
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy', 'false', timeout=30000)
    page.locator('#pdf-offline').click()
    expect(page.locator('#pdf-offline')).to_have_text('Book saved offline', timeout=30000)

    status = {'code': 503}
    def unavailable(route):
        route.fulfill(status=status['code'], json={'detail': 'Sign in again.' if status['code'] == 401 else 'Document service unavailable.'})
    page.route('**/api/library/search?**', unavailable)
    page.route('**/api/documents/*/study-passages?**', unavailable)
    page.goto(url + '/#library')
    page.locator('.fulltext-panel>summary').click()
    page.locator('#fulltext-query').fill('careful reading')
    page.locator('#fulltext-form button').click()
    expect(page.locator('#fulltext-status')).to_contain_text('1 matching pages')
    expect(page.locator('#fulltext-status')).to_contain_text('offline search')
    page.goto(url + '/#review')
    page.locator('#quiz-source').select_option('book:' + book)
    page.locator('#quiz-through').fill('1')
    page.locator('#quiz-generate').click()
    expect(page.locator('.quiz-candidate').first).to_be_visible()
    print('PASS: saved text supports search and book quizzes when the service returns 503', flush=True)

    status['code'] = 401
    page.locator('#quiz-generate').click()
    expect(page.locator('#quiz-builder-status')).to_contain_text('Sign in again.')
    page.goto(url + '/#library')
    page.locator('.fulltext-panel>summary').click()
    page.locator('#fulltext-query').fill('careful reading')
    page.locator('#fulltext-form button').click()
    expect(page.locator('#fulltext-status')).to_contain_text('Sign in again.')
    expect(page.locator('#fulltext-results a')).to_have_count(0)
    assert not report['errors'], report['errors']
    report['passed'] = True
    browser.close()
    print('PASS: authorization errors remain visible; no fallback bypasses sign-in', flush=True)

(ROOT / 'artifacts/codebase-review-reliability.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
