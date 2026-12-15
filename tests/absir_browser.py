"""Exercise real GPU OCR through the browser with no user account or saved changes."""
import sys
from pathlib import Path
from local_test_service import local_service

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools/python'))
from playwright.sync_api import sync_playwright,expect

with local_service() as (url,_), sync_playwright() as runtime:
    browser=runtime.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1000})
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(url+'/#pdf/ajurrumiyya-1866/15')
    expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
    page.locator('#pdf-ocr-quality').click()
    page.locator('#ocr-crop').check()
    expect(page.locator('#ocr-region canvas')).to_be_visible()
    for control,value in zip(page.locator('#ocr-region input').all(),['22.5','14','91.5','75']):
        control.fill(value)
    with page.expect_response(lambda r:r.url.endswith('/ocr-preview'),timeout=240000) as pending:
        page.locator('#preview-absir').click()
    response=pending.value
    assert response.ok,response.text()
    assert response.request.post_data_json['region']==[.225,.14,.915,.75]
    data=response.json()
    assert not data['saved'] and len(data['results'][0]['text'])>200,data
    expect(page.locator('#ocr-comparison-results textarea')).to_be_visible()
    row=page.request.get(url+'/api/documents/ajurrumiyya-1866/pages/15').json()
    assert not row['text'] and row['revision']==0
    page.set_viewport_size({'width':320,'height':800})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert not errors,errors
    print('PASS: selected region reached Absir, read-only Arabic result, 320px layout',flush=True)
    browser.close()
