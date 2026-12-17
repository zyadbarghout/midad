"""Regression test for the reader feedback on Riyad, printed leaf 30."""
import json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1]
scan=json.loads((ROOT/'reading-room/scans.json').read_text('utf8'))['riyad']
url=base+'#scan/riyad/'+('35' if '--35' in sys.argv else '30')

def exercise(browser,width):
    mobile=width<600
    page=browser.new_page(viewport={'width':width,'height':848},has_touch=mobile)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('console',lambda msg:print(msg.text[:170],flush=True) if msg.type=='error' else None)
    if '--fixture' in sys.argv:
        page.route(scan['url'],lambda r:r.fulfill(path=ROOT/'.tools/print-source/riyad_ocr.pdf',
            content_type='application/pdf',headers={'Access-Control-Allow-Origin':'*'}))
    page.set_default_timeout(10000)
    def snap(name):
        if '--screens' in sys.argv:page.screenshot(path=ROOT/f'.tools/{name}{width}.png')
    def drag(x,y,end_x,end_y):
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(end_x,end_y,steps=6)
        page.mouse.up()
    def click(selector):
        loc=page.locator(selector)
        if mobile:loc.tap()
        else:loc.click()
    def move(selector,x,y):
        box=page.locator(selector).bounding_box()
        a=box['x']+box['width']/2
        b=box['y']+box['height']/2
        drag(a,b,a+x,b+y)
    def fit():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    def ready():
        page.locator('#surface canvas').wait_for(timeout=200000)
        page.locator('#surface .textLayer span').first.wait_for()
    page.goto(url)
    try:
        ready()
        snap('reader')
        fit()
        expect(page.locator('#highlight')).to_be_enabled()
        click('[data-color=mint]')
        click('#highlight')
        expect(page.locator('#highlight')).to_have_attribute('aria-pressed','true')
        positions=page.locator('.textLayer span').evaluate_all("""els=>els.map(el=>{
          const {x,y,width,height}=el.getBoundingClientRect();
          return [x+width/2,y+height/2,el.textContent,width]
        }).filter(r=>r[3]>8&&r[1]<innerHeight-30)""")
        a=positions[5]
        if mobile:page.touchscreen.tap(a[0],a[1])
        else:drag(a[0],a[1],positions[10][0],positions[10][1])
        expect(page.locator('.mark-row')).to_have_count(1)
        expect(page.locator('.mark-row')).to_contain_text(a[2].strip())
        assert page.locator('#ink [data-tint=mint]').count()>=1
        if not mobile:expect(page.locator('.mark-row')).to_contain_text(positions[10][2].strip())
        click('#highlight')
        click('[data-color=gold]')
        click('#pin')
        leaf=page.locator('#leaf').bounding_box()
        point=(leaf['x']+leaf['width']*.85,leaf['y']+leaf['height']*.19)
        if mobile:page.touchscreen.tap(*point)
        else:page.mouse.click(*point)
        text=page.locator('.page-note textarea')
        expect(text).to_be_focused()
        text.fill('مراجعة حديث النية')
        size=page.locator('.page-note').bounding_box()
        move('.page-note .resize',-23,31)
        moved=page.locator('.page-note').bounding_box()
        assert moved['width']>size['width']+15 and moved['height']>size['height']+20,(size,moved)
        move('.page-note .move',-18,24)
        pos=page.locator('.page-note').bounding_box()
        assert pos['x']<moved['x']-10 and pos['y']>moved['y']+18,(pos,moved)
        pos['y']-=page.locator('#leaf').bounding_box()['y']
        snap('note')
        click('.page-note .toggle')
        expect(text).to_be_hidden()
        move('.page-note .toggle',-30,38)
        expect(text).to_be_hidden()
        pos['x']-=30
        pos['y']+=38
        page.reload()
        ready()
        expect(text).to_be_hidden()
        click('.page-note .toggle')
        expect(text).to_have_value('مراجعة حديث النية')
        after=page.locator('.page-note').bounding_box()
        after['y']-=page.locator('#leaf').bounding_box()['y']
        assert all(abs(pos[k]-after[k])<3 for k in pos),(pos,after)
        click('#larger')
        expect(text).to_have_value('مراجعة حديث النية')
        click('#fit')
        click('.page-note .delete')
        expect(text).to_have_count(0)
        click('#undo')
        expect(text).to_have_value('مراجعة حديث النية')
        click('#jump a:last-child')
        expect(page.locator('.turning')).to_be_visible(timeout=1600)
        expect(page.locator('.turn-clip')).to_have_count(1)
        ready()
        snap('turn')
        expect(page.locator('.turning')).to_have_count(0)
        expect(page.locator('.page-note')).to_have_count(0)
        page.emulate_media(reduced_motion='reduce')
        click('#jump a:first-child')
        expect(page.locator('.turning')).to_have_count(0)
        ready()
        expect(text).to_have_value('مراجعة حديث النية')
        fit()
        page.goto(base+'#notes')
        expect(page.locator('#room')).to_contain_text('مراجعة حديث النية')
        assert not errors,errors
        print('Passed highlighter, sticky notes, persistence, turn and motion preference',width,flush=True)
    except Exception:
        snap('fail')
        print(errors,flush=True)
        raise
    finally:
        page.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    for width in ([390,1179] if '--fixture' in sys.argv else [1179]):exercise(browser,width)
    browser.close()