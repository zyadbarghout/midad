"""Browser checks against real upload, extraction, persistence and OCR endpoints."""
import hashlib
import json
import re
import sys
import os
import tempfile
import time
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools/python'))
sys.path.insert(0,str(ROOT/'tests'))
from playwright.sync_api import sync_playwright,expect
from pdf_fixtures import digital_pdf
from PIL import Image,ImageDraw,ImageFont
from pypdf import PdfReader,PdfWriter
import httpx

URL=os.getenv('MIDAD_TEST_URL','http://localhost:4173')
KEY='midad-prototype-v1'
def open_upload(page):
    if not page.locator('.library-upload').evaluate('element=>element.open'):
        page.locator('.library-upload>summary').click()

with tempfile.TemporaryDirectory() as temp,sync_playwright() as playwright:
    folder=Path(temp);digital=folder/'Midad digital study.pdf';digital_pdf(digital)
    image=Image.new('RGB',(1600,1100),'white');draw=ImageDraw.Draw(image);font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',58)
    draw.text((110,220),'Midad scanned pages',font=font,fill='black');draw.text((110,330),'A library for thoughtful reading.',font=font,fill='black')
    scan=folder/'Midad scanned study.pdf';image.save(scan,'PDF',resolution=150)
    browser=playwright.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required'])
    context=browser.new_context(viewport={'width':1440,'height':1050},accept_downloads=True)
    page=context.new_page();errors=[];page.on('pageerror',lambda error:errors.append(str(error)));page.on('dialog',lambda dialog:dialog.accept())
    created=[]
    try:
        page.goto(URL+'/#library');expect(page.locator('#upload-status')).to_contain_text('ready',timeout=20000)
        open_upload(page);page.locator('#pdf-upload').set_input_files(str(digital))
        card=page.locator('.edition-card').filter(has=page.get_by_role('heading',name='Midad digital study',exact=True))
        expect(card).to_be_visible(timeout=30000)
        target=card.locator('a.btn').get_attribute('href');document_id=target.split('/')[1];created.append(document_id)
        page.locator('#pdf-upload').set_input_files(str(digital));expect(page.locator('#toast')).to_contain_text('Duplicate',timeout=10000)
        card.locator('a.btn').click();expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
        expect(page.locator('#extracted-text')).to_contain_text('Searchable knowledge',timeout=30000)
        expect(page.locator('#extract-book')).to_have_text('Book text extracted',timeout=10000)
        expect(page.locator('#extract-book')).to_be_disabled()
        page.locator('#extracted-text').evaluate("element=>{const range=document.createRange();range.selectNodeContents(element);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);}")
        page.locator('#text-note').click();page.locator('#pdf-note').fill('My note on uploaded text');page.locator('#pdf-save-note').click()
        data=page.evaluate('(key)=>JSON.parse(localStorage.getItem(key))',KEY)
        assert data['notes'][0]['pdfId']==document_id and data['notes'][0]['highlightId']==data['highlights'][0]['id']
        expect(page.locator('#extracted-text mark')).to_have_count(1)
        page.locator('#show-text-editor').click();page.locator('#page-correction').fill('Corrected book text. Knowledge is light.')
        page.locator('#page-reviewed').check();page.reload()
        page.locator('#show-text-editor').click();expect(page.locator('#page-correction')).to_have_value('Corrected book text. Knowledge is light.')
        expect(page.locator('#page-reviewed')).to_be_checked()
        page.locator('#save-page-text').click();expect(page.locator('#correction-status')).to_contain_text('Corrections saved',timeout=10000)
        expect(page.locator('#extraction-status')).to_contain_text('reviewed')
        page.locator('#page-history').click();expect(page.locator('#page-history-list')).to_contain_text('Version')
        page.locator('#show-page-text').click();expect(page.locator('#extracted-text')).to_contain_text('Knowledge is light')
        expect(page.locator('#text-highlight-list')).to_contain_text('text changed')
        page.locator('#page-listen').click();expect(page.locator('#tts-text')).to_have_value('Corrected book text. Knowledge is light.')
        page.get_by_text('Find text & table of contents',exact=True).click();page.locator('#document-query').fill('Knowledge');page.locator('#document-find button').click()
        expect(page.locator('#document-results')).to_contain_text('Page 1',timeout=10000)
        expect(page.locator('#document-outline')).to_contain_text('First chapter')
        page.locator('#extraction-utilities>summary').click()
        with page.expect_download() as download:page.locator('#export-text').click()
        downloaded=download.value;assert 'Knowledge is light' in Path(downloaded.path()).read_text(encoding='utf-8')
        with page.expect_download() as download:page.locator('#export-study').click()
        assert 'My note on uploaded text' in Path(download.value.path()).read_text(encoding='utf-8')
        with httpx.Client(base_url=URL) as api:
            assert hashlib.sha256(api.get('/api/documents/'+document_id+'/file').content).hexdigest()==hashlib.sha256(digital.read_bytes()).hexdigest()
        page.locator('#pdf-offline').click();expect(page.locator('#pdf-download-status')).to_contain_text('saved on this device',timeout=30000)
        page.screenshot(path=str(ROOT/'artifacts/pdf-upload-and-text-desktop.png'),full_page=True)
        page.wait_for_function('!!navigator.serviceWorker.controller',timeout=20000)
        context.set_offline(True);page.reload();expect(page.locator('#extracted-text')).to_contain_text('Knowledge is light',timeout=20000)
        expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
        context.set_offline(False)
        # A stale editor must keep its draft and receive a conflict, never overwrite.
        page.locator('#show-text-editor').click();page.locator('#page-correction').fill('A draft from this tab')
        with httpx.Client(base_url=URL) as api:
            base='/api/documents/'+document_id;item=api.get(base+'/pages/1').json()
            assert api.put(base+'/pages/1',json={'text':'Newer text saved in another tab','revision':item['revision'],'reviewed':True}).status_code==200
        page.locator('#save-page-text').click();expect(page.locator('#correction-status')).to_contain_text('another tab',timeout=10000)
        expect(page.locator('#page-correction')).to_have_value('A draft from this tab')
        page.goto(URL+'/#library');expect(page.locator('#upload-status')).to_contain_text('ready',timeout=15000)
        open_upload(page);page.locator('#upload-language').select_option('eng');page.locator('#pdf-upload').set_input_files(str(scan))
        card=page.locator('.edition-card').filter(has=page.get_by_role('heading',name='Midad scanned study',exact=True));expect(card).to_be_visible(timeout=30000)
        target=card.locator('a.btn').get_attribute('href');created.append(target.split('/')[1]);card.locator('a.btn').click()
        expect(page.locator('#extracted-text')).to_contain_text('Midad scanned pages',timeout=40000)
        expect(page.locator('#extraction-status')).to_contain_text('OCR')
        expect(page.locator('#extraction-status')).to_contain_text('needs review')
        page.set_viewport_size({'width':390,'height':844});page.screenshot(path=str(ROOT/'artifacts/pdf-ocr-mobile.png'),full_page=True)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'Mobile layout overflows'
        # English-only uploads turn in the opposite direction to the Arabic books.
        english=folder/'English direction.pdf';writer=PdfWriter();source=PdfReader(digital)
        for _ in range(4):writer.add_page(source.pages[0])
        writer.write(english)
        page.goto(URL+'/#library');expect(page.locator('#upload-status')).to_contain_text('ready',timeout=15000)
        open_upload(page);page.locator('#upload-language').select_option('eng');page.locator('#pdf-upload').set_input_files(str(english))
        card=page.locator('.edition-card').filter(has=page.get_by_role('heading',name='English direction',exact=True));expect(card).to_be_visible(timeout=30000)
        english_id=card.locator('a.btn').get_attribute('href').split('/')[1];created.append(english_id)
        page.goto(URL+'/#pdf/'+english_id+'/2');expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
        expect(page.locator('#pdf-workspace')).to_have_attribute('data-direction','ltr')
        page.locator('#pdf-stage').focus();page.keyboard.press('ArrowRight')
        expect(page.locator('#pdf-workspace')).to_have_attribute('data-page','3',timeout=15000)
        page.goto(URL+'/#pdf/ajurrumiyya-1866/15');expect(page.locator('#pdf-stage')).to_have_attribute('aria-busy','false',timeout=30000)
        expect(page.locator('#extraction-status')).to_contain_text('OCR',timeout=120000)
        assert len(re.findall('[\u0600-\u06ff]',page.locator('#extracted-text').inner_text()))>50
        assert not errors,errors
        print('Document browser checks passed: real uploads, deduplication, embedded text, scan OCR, correction drafts, reviewed text, stale-edit conflicts, linked highlights and notes, search, outline, exports, immutable originals, offline PDF/text, Arabic historical scan, mobile layout.')
    finally:
        context.close();browser.close()
        with httpx.Client(base_url=URL) as api:
            for document_id in created:
                api.post('/api/documents/'+document_id+'/pause')
                for _ in range(100):
                    response=api.delete('/api/documents/'+document_id)
                    if response.status_code!=409:break
                    time.sleep(.1)
