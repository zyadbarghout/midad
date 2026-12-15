"""Real-browser regression checks. Requires Python 3.10+, Playwright and Chrome.

Run the web server first, then: py -3.12 tests/browser_smoke.py
Optional local dependency: pip install --target .tools/python playwright
"""
import argparse
import json
import sys
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.tools' / 'python'))
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://localhost:4173')
parser.add_argument('--channel', default='chrome')
args = parser.parse_args()
URL = args.url.rstrip('/')
KEY = 'midad-prototype-v1'
ARTIFACTS = ROOT / 'artifacts'
ARTIFACTS.mkdir(exist_ok=True)


def stored(page):
    return page.evaluate('(key) => JSON.parse(localStorage.getItem(key))', KEY)


def go(page, route, selector):
    page.goto(URL + '/#' + route)
    expect(page.locator(selector).first).to_be_visible()


def rendered(page):
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy', 'false', timeout=30000)
    expect(page.locator('#pdf-canvas')).to_be_visible()
    assert page.locator('#pdf-canvas').evaluate('c => c.width > 100 && c.height > 100')


with sync_playwright() as p:
    browser = p.chromium.launch(channel=args.channel, headless=True, args=['--autoplay-policy=no-user-gesture-required'])
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('dialog', lambda dialog: dialog.accept())
    go(page, 'home', '.hero')
    page.evaluate('navigator.serviceWorker.ready')
    page.wait_for_function('navigator.serviceWorker.controller !== null')

    # Both real PDFs, navigation, zoom, notes, editing and bookmarks.
    for edition, target in [('ajurrumiyya-1866', 10), ('dimyati-waraqat-1315', 5)]:
        go(page, f'pdf/{edition}/{target}', '#pdf-workspace')
        rendered(page)
    go(page, 'pdf/ajurrumiyya-1866/10', '#pdf-workspace')
    rendered(page)
    old_width = page.locator('#pdf-canvas').evaluate('c => c.width')
    page.locator('#pdf-zoom').select_option('1.5')
    page.wait_for_function('(w) => document.querySelector("#pdf-canvas").width > w', arg=old_width)
    page.locator('#pdf-zoom').select_option('1')
    page.locator('#pdf-note').fill('A PDF draft')
    page.reload()
    rendered(page)
    expect(page.locator('#pdf-note')).to_have_value('A PDF draft')
    page.locator('#pdf-save-note').click()
    expect(page.locator('#pdf-notes .note-card')).to_have_count(1)
    page.locator('[data-pdf-edit]').click()
    page.locator('#pdf-note').fill('Edited PDF note')
    page.locator('#pdf-next').click()
    expect(page.locator('#pdf-workspace')).to_have_attribute('data-page', '12')
    page.locator('#pdf-prev').click()
    expect(page.locator('#pdf-workspace')).to_have_attribute('data-page', '10')
    expect(page.locator('#pdf-note')).to_have_value('Edited PDF note')
    expect(page.locator('#pdf-save-note')).to_have_text('Update note')
    page.locator('#pdf-save-note').click()
    expect(page.locator('#pdf-notes .note-card')).to_have_count(1)
    expect(page.locator('#pdf-notes')).to_contain_text('Edited PDF note')
    page.locator('#pdf-bookmark').click()
    page.locator('#pdf-read').click()
    page.reload()
    rendered(page)
    expect(page.locator('#pdf-bookmark')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#pdf-read')).to_have_text('✓ Studied today')
    print('PASS: PDFs, zoom, navigation, draft recovery, note edits and bookmarks')

    # Actual audio playback, seek/resume and seek-to-start persistence.
    page.wait_for_function('document.querySelector("#book-audio").readyState >= 1')
    page.evaluate('document.querySelector("#book-audio").currentTime = 65')
    page.evaluate('document.querySelector("#book-audio").play()')
    page.wait_for_function('document.querySelector("#book-audio").currentTime > 65.1')
    page.evaluate('document.querySelector("#book-audio").pause()')
    page.reload()
    page.wait_for_function('document.querySelector("#book-audio")?.currentTime >= 65')
    page.evaluate('document.querySelector("#book-audio").currentTime = 0')
    page.evaluate('document.querySelector("#book-audio").dispatchEvent(new Event("pause"))')
    assert stored(page)['audioProgress']['ajurr-a1']['time'] == 0
    print('PASS: recorded audio playback, seeking, resuming and reset')

    go(page, 'stats', '.book-study')
    expect(page.locator('.book-study').first).to_contain_text('1 of 38 pages studied')
    expect(page.locator('.stat-card').first).to_contain_text('1 PDF pages · 0 excerpts')

    # Notebook edit drafts survive rerenders without consuming a new-note draft.
    go(page, 'notes', '#notebook-input')
    page.locator('#notebook-input').fill('Original general note')
    page.locator('[data-action="save-notebook"]').click()
    page.locator('#notebook-input').fill('Independent new-note draft')
    page.locator('[data-action="edit-note"]').first.click()
    page.locator('#notebook-input').fill('Edited general note')
    page.locator('#note-lesson').select_option('ajurr-1')
    go(page, 'settings', '#speech-endpoint')
    page.locator('[data-action="toggle-dark"]').click()
    go(page, 'notes', '#notebook-input')
    expect(page.locator('#notebook-input')).to_have_value('Edited general note')
    expect(page.locator('#note-lesson')).to_have_value('ajurr-1')
    page.locator('[data-action="save-notebook"]').click()
    expect(page.locator('#notebook-input')).to_have_value('Independent new-note draft')
    assert len(stored(page)['notes']) == 2
    print('PASS: notebook edit preservation and separate new-note drafts; PDF progress')

    # Restore replaces cached drafts; actual export is a valid round trip.
    go(page, 'settings', '#restore-file')
    backup = stored(page)
    backup['drafts']['notebook'] = 'Draft from restored backup'
    page.locator('#restore-file').set_input_files({'name': 'backup.json', 'mimeType': 'application/json', 'buffer': json.dumps({'format': 'midad-backup', 'version': 2, 'state': backup}).encode()})
    expect(page.locator('#toast')).to_have_text('Backup restored successfully.')
    go(page, 'notes', '#notebook-input')
    expect(page.locator('#notebook-input')).to_have_value('Draft from restored backup')
    go(page, 'settings', '#restore-file')
    with page.expect_download() as download:
        page.locator('[data-action="export-data"]').click()
    exported = json.loads(Path(download.value.path()).read_text(encoding='utf-8'))
    assert exported['state']['drafts']['notebook'] == 'Draft from restored backup'
    page.locator('#restore-file').set_input_files({'name': 'bad.json', 'mimeType': 'application/json', 'buffer': b'{"no":"backup"}'})
    expect(page.locator('#toast')).to_contain_text('not a Midad')
    assert stored(page)['drafts']['notebook'] == 'Draft from restored backup'
    print('PASS: validated import/export and restored drafts replace cached drafts')

    # Quizzes unlock from excerpts, preserve source visits and persist scores.
    go(page, 'read/ajurr-1', '#note-input')
    page.locator('[data-action="mark-read"]').click()
    go(page, 'review', '.review-card')
    page.locator('[data-action="start-quiz"][data-id="daily"]').click()
    expect(page.locator('.quiz-panel')).to_be_visible()
    page.locator('.quiz-footer a').click()
    expect(page.locator('.resume-quiz')).to_be_visible()
    page.locator('.resume-quiz').click()
    for _ in range(2):
        page.locator('[data-action="choose-answer"]').first.click()
        page.locator('[data-action="submit-answer"]').click()
        expect(page.locator('.answer-explanation')).to_be_visible()
        page.locator('[data-action="next-question"]').click()
    expect(page.locator('.result-page')).to_be_visible()
    assert stored(page)['quizHistory'][-1]['total'] == 2
    go(page, 'home', '.hero')
    expect(page.locator('.resume-quiz')).to_have_count(0)
    print('PASS: excerpt quizzes, source visits, scoring and scheduling')

    # Real quota failure preserves text through navigation and never claims save.
    page.evaluate('() => {window.realSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function(){throw new DOMException("Full", "QuotaExceededError")}}')
    go(page, 'read/ajurr-1', '#note-input')
    page.locator('#note-input').fill('Unsaved excerpt draft')
    page.locator('[data-action="save-note"]').click()
    expect(page.locator('#storage-status')).to_be_visible()
    expect(page.locator('#note-input')).to_have_value('Unsaved excerpt draft')
    go(page, 'notes', '#notebook-input')
    go(page, 'read/ajurr-1', '#note-input')
    expect(page.locator('#note-input')).to_have_value('Unsaved excerpt draft')
    go(page, 'pdf/ajurrumiyya-1866/10', '#pdf-note')
    page.locator('#pdf-note').fill('Unsaved PDF draft')
    go(page, 'notes', '#notebook-input')
    go(page, 'pdf/ajurrumiyya-1866/10', '#pdf-note')
    expect(page.locator('#pdf-note')).to_have_value('Unsaved PDF draft')
    page.evaluate('() => {Storage.prototype.setItem = window.realSetItem}')
    page.locator('#pdf-save-note').click()
    expect(page.locator('#pdf-notes')).to_contain_text('Unsaved PDF draft')
    print('PASS: storage failure retains excerpt and PDF drafts through navigation')

    # Explicit offline downloads, real service-worker reload and audio ranges.
    page.locator('#pdf-offline').click()
    expect(page.locator('#pdf-offline')).to_have_text('Book saved offline', timeout=30000)
    page.locator('#study-listen-tab').click()
    page.locator('#audio-offline').click()
    expect(page.locator('#audio-offline')).to_have_text('Audio saved offline', timeout=30000)
    context.set_offline(True)
    page.reload()
    rendered(page)
    assert page.evaluate('''async () => {const r=await fetch('./assets/audio/ajurrumiyya-1.mp3',{headers:{Range:'bytes=100-199'}});return r.status===206&&(await r.arrayBuffer()).byteLength===100}''')
    page.wait_for_function('document.querySelector("#book-audio").readyState >= 1')
    page.evaluate('document.querySelector("#book-audio").currentTime = 120')
    page.evaluate('document.querySelector("#book-audio").play()')
    page.wait_for_function('document.querySelector("#book-audio").currentTime > 120.1')
    page.evaluate('document.querySelector("#book-audio").pause()')
    go(page, 'review', '.review-card')
    context.set_offline(False)
    print('PASS: offline PDF rendering, excerpt review, audio playback and range seeking')

    # Responsive screens; screenshots use test-only browser data.
    for width in [1440, 390, 320]:
        page.set_viewport_size({'width': width, 'height': 900})
        for route, selector in [('home', '.hero'), ('library', '.edition-card'), ('pdf/ajurrumiyya-1866/10', '#pdf-workspace'), ('excerpts', '#book-search'), ('read/ajurr-1', '#note-input'), ('notes', '#notebook-input'), ('review', '.review-card'), ('stats', '.book-study'), ('settings', '#restore-file')]:
            go(page, route, selector)
            assert not page.evaluate('document.documentElement.scrollWidth > innerWidth'), (width, route, 'horizontal overflow')
        if width in [1440, 390]:
            go(page, 'home', '.hero')
            page.screenshot(path=str(ARTIFACTS / f'prototype-{width}.png'), full_page=True)
            go(page, 'pdf/ajurrumiyya-1866/10', '#pdf-workspace')
            rendered(page)
            page.screenshot(path=str(ARTIFACTS / f'reader-{width}.png'), full_page=True)
    assert not errors, errors
    print('PASS: desktop, 390px and 320px layouts; no uncaught browser errors')
    context.close()
    browser.close()
    print('All browser smoke checks passed.')
