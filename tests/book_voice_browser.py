"""Book annotations and real VoiceTut end-to-end checks; requires both servers."""
import sys, json, argparse, re, os, time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools'/'python'))
from playwright.sync_api import sync_playwright, expect

URL=os.getenv('MIDAD_TEST_URL','http://localhost:4173').rstrip('/')
KEY='midad-prototype-v1'
parser=argparse.ArgumentParser()
parser.add_argument('--backend',choices=['space','local'],default='local')
parser.add_argument('--fresh',action='store_true',help='Generate unique test text instead of reusing a cached WAV.')
args=parser.parse_args()
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required'])
    context=browser.new_context(viewport={'width':1600,'height':1100},accept_downloads=True)
    page=context.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto(URL+'/#pdf/ajurrumiyya-1866/10')
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    expect(page.locator('#pdf-companion')).to_be_visible()
    # Highlight real scan coordinates, link a note, and check resize/reload.
    page.locator('#pdf-highlight-mode').click()
    rect=page.locator('#pdf-highlights').bounding_box()
    start=(rect['x']+rect['width']*.17,rect['y']+rect['height']*.58)
    end=(rect['x']+rect['width']*.76,rect['y']+rect['height']*.63)
    page.mouse.move(*start);page.mouse.down();page.mouse.move(*end,steps=8);page.mouse.up()
    expect(page.locator('.scan-highlight')).to_have_count(1)
    expect(page.locator('#pdf-note-anchor')).to_be_visible()
    page.locator('#pdf-note').fill('A note attached to the original highlighted region')
    page.locator('#pdf-save-note').click()
    saved=page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',KEY)
    assert saved['notes'][0]['highlightId']==saved['highlights'][0]['id']
    page.reload();expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    expect(page.locator('.scan-highlight')).to_have_count(1)
    page.locator('#pdf-stage').focus();page.keyboard.press('ArrowLeft')
    expect(page.locator('#pdf-workspace')).to_have_attribute('data-page','12')
    page.locator('#pdf-stage').focus();page.keyboard.press('ArrowRight')
    expect(page.locator('#pdf-workspace')).to_have_attribute('data-page','10')
    expect(page.locator('.scan-highlight')).to_have_count(1)
    page.locator('#book-single-mode').click()
    expect(page.locator('.companion-leaf')).not_to_be_visible()
    page.locator('#book-spread-mode').click()
    expect(page.locator('.companion-leaf')).to_be_visible()
    print('PASS: two-page scans, page turns, region highlights and linked note persistence',flush=True)

    page.goto(URL+'/#read/ajurr-1')
    expect(page.locator('.book-main-text')).to_be_visible()
    page.locator('.book-main-text').evaluate('''el=>{const r=document.createRange();r.setStart(el.firstChild,0);r.setEnd(el.firstChild,21);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));}''')
    expect(page.locator('#selection-tools')).to_be_visible()
    page.locator('#highlight-and-note').click()
    expect(page.locator('.text-highlight')).to_have_count(1)
    page.locator('#note-input').fill('This note is tied to the selected Arabic words')
    page.locator('[data-action="save-note"]').click()
    expect(page.locator('.text-highlight')).to_have_count(1)
    expect(page.locator('.notes-inline')).to_contain_text('selected Arabic words')
    page.reload();expect(page.locator('.text-highlight')).to_have_count(1)
    assert len(page.evaluate('(k)=>JSON.parse(localStorage.getItem(k)).highlights',KEY))==2
    print('PASS: selected Arabic text highlights, linked notes and reload',flush=True)
    page.wait_for_function('getComputedStyle(document.querySelector(".page-turn-surface")).opacity === "1"')
    page.screenshot(path=str(ROOT/'artifacts'/'text-highlights-desktop.png'),full_page=True)

    # Actual external model generation via the local service, not a stub.
    test_text='وأقسام الكلام ثلاثة: اسم وفعل وحرف.'
    if args.fresh:test_text+=' اختبار جديد '+str(int(time.time()))+'.'
    page.locator('#tts-text').fill(test_text)
    page.locator('#tts-backend').select_option(args.backend)
    started=time.monotonic();page.locator('#tts-generate').click()
    page.wait_for_function('''() => !document.querySelector('#tts-player').hidden || (!document.querySelector('#tts-generate').disabled && /quota|unreachable|could not|missing|failed/i.test(document.querySelector('#tts-status').textContent))''',timeout=300000)
    assert page.locator('#tts-player').is_visible(),page.locator('#tts-status').text_content()
    page.wait_for_function('document.querySelector("#tts-player").duration>1',timeout=30000)
    assert page.locator('#tts-player').evaluate('a=>a.duration')>1
    page.locator('#tts-player').evaluate('a=>a.pause()')
    with page.expect_download() as event:page.locator('#tts-download').click()
    wav=Path(event.value.path()).read_bytes()
    assert wav[:4]==b'RIFF' and wav[8:12]==b'WAVE' and len(wav)>10000
    (ROOT/'artifacts'/'voicetut-sample.wav').write_bytes(wav)
    (ROOT/'artifacts'/'pdf-online-speech.json').write_text(json.dumps({'fresh':args.fresh,'backend':args.backend,'seconds':round(time.monotonic()-started,2),'wavBytes':len(wav),'text':test_text},ensure_ascii=False,indent=2),encoding='utf-8')
    print('PASS: real VoiceTut synthesis, browser playback and WAV download',flush=True)

    # Replay the exact generated text with the network unavailable.
    context.set_offline(True)
    page.locator('#tts-generate').click()
    expect(page.locator('#tts-status')).to_have_text('Playing saved VoiceTut audio.',timeout=10000)
    page.locator('#tts-player').evaluate('a=>a.pause()')
    context.set_offline(False)
    print('PASS: generated VoiceTut audio replays offline',flush=True)

    # Backups include both highlight types and their note links.
    page.goto(URL+'/#settings');expect(page.locator('#restore-file')).to_be_visible()
    with page.expect_download() as backup_event:page.locator('[data-action="export-data"]').click()
    backup=json.loads(Path(backup_event.value.path()).read_text(encoding='utf-8'))
    assert backup['version']==3 and len(backup['state']['highlights'])==2
    page.locator('#restore-file').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
    expect(page.locator('#toast')).to_have_text('Backup restored successfully.')
    page.locator('#check-voice').click()
    expect(page.locator('#voice-health')).to_contain_text(re.compile('reachable|ready',re.I),timeout=10000)
    print('PASS: highlight backup restoration and speech health check',flush=True)

    # Responsive annotation geometry and a clean visual preview.
    page.goto(URL+'/#pdf/ajurrumiyya-1866/10')
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    page.screenshot(path=str(ROOT/'artifacts'/'book-spread-desktop.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    expect(page.locator('.companion-leaf')).not_to_be_visible()
    expect(page.locator('.scan-highlight')).to_have_count(1)
    assert not page.evaluate('document.documentElement.scrollWidth>innerWidth')
    page.screenshot(path=str(ROOT/'artifacts'/'book-highlight-mobile.png'),full_page=True)
    assert not errors,errors
    print('All new book/VoiceTut browser checks passed.',flush=True)
    browser.close()
