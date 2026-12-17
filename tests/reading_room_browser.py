"""Run against tools/preview-room.py or pass a deployed URL as the first argument."""
import sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4319/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    for width in [1366,390]:
        page=browser.new_page(viewport={'width':width,'height':930})
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('console',lambda msg:print(msg.text[:170]) if msg.type=='error' else None)
        page.goto(base)
        expect(page.locator('.volume')).to_have_count(24)
        expect(page.locator('.volume').first).to_have_attribute('href','#scan/riyad/27')
        page.goto(base+'#study/riyad/1')
        expect(page.locator('#leaf canvas')).to_be_visible(timeout=22000)
        expect(page.locator('.textLayer')).to_contain_text('الرحمن')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if (ROOT/'.tools').exists():page.screenshot(path=str(ROOT/f'.tools/leaf-{width}.png'))
        page.locator('#larger').click()
        expect(page.locator('#fit')).to_have_text('125٪')
        page.locator('#fit').click()
        page.locator('#mode').click()
        expect(page.locator('#text')).to_be_visible()
        page.locator('#mode').click()
        page.locator('#note').fill('ملاحظة شخصية')
        page.locator('#study').click()
        page.reload()
        expect(page.locator('#note')).to_have_value('ملاحظة شخصية')
        expect(page.locator('#study')).to_have_attribute('aria-pressed','true')
        page.locator('aside a[href="#quiz/riyad/1"]').click()
        for i in range(3):
            expect(page.locator('.quiz h2')).to_contain_text('؟')
            expect(page.locator('#evidence')).to_be_hidden()
            page.locator('#draft').fill('جواب للتجربة')
            page.locator('#reveal').click()
            expect(page.locator('#evidence .excerpt')).to_be_visible()
            page.locator('#review' if i==0 else '#got').click()
        expect(page.locator('h1')).to_contain_text('2 من 3')
        page.locator('#missed').click()
        expect(page.locator('.quiz')).to_contain_text('1 من 1')
        page.locator('#reveal').click()
        page.locator('#got').click()
        expect(page.locator('h1')).to_contain_text('1 من 1')
        expect(page.locator('#missed')).to_have_count(0)
        page.goto(base+'#words/riyad/1')
        for i in range(4):
            expect(page.locator('.answers button')).to_have_count(4)
            page.locator('.answers button').first.click()
            expect(page.locator('#feedback mark')).to_be_visible()
            page.locator('#continue').click()
        expect(page.locator('h1')).to_contain_text('نتيجتك')
        if page.locator('#missed').count():
            page.locator('#missed').click()
            expect(page.locator('.quiz')).to_contain_text('مراجعة الأخطاء')
        page.goto(base+'#topic/riyad')
        page.locator('#scope').select_option('studied')
        page.locator('#term').fill('zzzz')
        page.locator('#retrieve button').click()
        expect(page.locator('#message')).to_contain_text('لم نجد')
        page.locator('#term').fill('القلوب')
        page.locator('#retrieve button').click()
        expect(page.locator('.quiz .excerpt')).to_contain_text('القلوب')
        page.goto(base+'#study/alfiyya/25')
        expect(page.locator('.textLayer')).to_contain_text('البررة',timeout=20000)
        assert not errors,errors
        print('Passed browser checks at width',width,flush=True)
        page.close()
    browser.close()
