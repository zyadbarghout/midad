"""Exercise an actual edition, with optional local PDF for deterministic testing."""
import json, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1]
scans=json.loads((ROOT/'reading-room/scans.json').read_text('utf8'))
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    for width in ([1179,390] if '--fixture' in sys.argv else [1179]):
        page=browser.new_page(viewport={'width':width,'height':848})
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('console',lambda msg:print(msg.text[:240],flush=True) if msg.type=='error' else None)
        if '--fixture' in sys.argv:
            page.route(scans['muwatta']['url'],lambda r:r.fulfill(
                path=ROOT/'.tools/print-source/muwatta_ocr.pdf',content_type='application/pdf',
                headers={'Access-Control-Allow-Origin':'*'}))
        page.goto(base+'#read/muwatta/1')
        expect(page.locator('#number')).to_have_value('5')
        expect(page.locator('.textLayer')).to_contain_text('الرحمن',timeout=65000)
        print(width,'active selection layer',page.locator('#loading').inner_text(),flush=True)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('.textLayer span').filter(has_text='وقوت الصلاة').last.evaluate("""el=>{
          const r=document.createRange();r.selectNodeContents(el);
          const s=getSelection();s.removeAllRanges();s.addRange(r)
        }""")
        page.locator('#highlight').click()
        expect(page.locator('#marks')).to_contain_text('وقوت الصلاة')
        page.locator('#area').click()
        page.locator('#leaf').evaluate("el=>el.scrollIntoView({block:'start'})")
        box=page.locator('#leaf').bounding_box()
        x=box['x']+box['width']*.45
        y=box['y']+box['height']*.47
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+75,y+23,steps=6)
        page.mouse.up()
        expect(page.locator('.mark-row')).to_have_count(2)
        page.locator('#note').fill('ملاحظة على الصورة')
        page.locator('#larger').click()
        expect(page.locator('#fit')).to_have_text('125٪')
        page.locator('#fit').click()
        page.locator('#focus').click()
        expect(page.locator('aside')).to_be_hidden()
        page.locator('#focus').click()
        expect(page.locator('#surface canvas')).to_be_visible(timeout=210000)
        expect(page.locator('.ink i').first).to_be_visible()
        print(width,'PDF rendered',page.locator('#loading').inner_text(),flush=True)
        page.locator('#jump a').last.click()
        expect(page.locator('#number')).to_have_value('6')
        expect(page.locator('#surface canvas')).to_be_visible(timeout=30000)
        page.locator('#jump a').first.click()
        expect(page.locator('#number')).to_have_value('5')
        expect(page.locator('.mark-row')).to_have_count(2)
        expect(page.locator('#note')).to_have_value('ملاحظة على الصورة')
        page.locator('button[data-erase]').last.click()
        page.goto(base+'#notes')
        expect(page.locator('#room')).to_contain_text('وقوت الصلاة')
        expect(page.locator('#room')).to_contain_text('ملاحظة على الصورة')
        assert not errors,errors
        print('Passed scan and annotation checks',width,flush=True)
        page.close()
    browser.close()