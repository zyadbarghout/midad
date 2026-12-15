"""Explicit, per-job Mistral OCR. Keys stay in memory and are never persisted."""
import base64,io,json
from urllib.request import Request,HTTPRedirectHandler,build_opener
from urllib.error import HTTPError,URLError
from pypdf import PdfReader,PdfWriter

ENDPOINT='https://api.mistral.ai/v1/ocr'
MODEL='mistral-ocr-latest'
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):raise RuntimeError('The OCR provider redirected the request; no credentials were forwarded.')

def batches(path,numbers,max_pages=20,max_bytes=35*1024*1024):
    reader=PdfReader(str(path),strict=False)
    def build(values):
        writer=PdfWriter()
        for page in values:writer.add_page(reader.pages[page-1])
        buffer=io.BytesIO();writer.write(buffer);data=buffer.getvalue()
        if len(data)>max_bytes:
            if len(values)==1:raise RuntimeError('A single PDF page exceeds the cloud batch limit. Use local OCR or a smaller source scan.')
            half=len(values)//2;yield from build(values[:half]);yield from build(values[half:])
        else:yield values,data
    for start in range(0,len(numbers),max_pages):yield from build(numbers[start:start+max_pages])

def recognize_batch(pdf,api_key,count):
    body=json.dumps({'model':MODEL,'document':{'type':'document_url','document_url':'data:application/pdf;base64,'+base64.b64encode(pdf).decode('ascii')},'include_image_base64':False}).encode()
    request=Request(ENDPOINT,data=body,headers={'Authorization':'Bearer '+api_key,'Content-Type':'application/json','Accept':'application/json'})
    try:
        with build_opener(NoRedirect()).open(request,timeout=150) as response:raw=response.read(32*1024*1024+1)
    except HTTPError as error:
        if error.code in (401,403):raise RuntimeError('Mistral rejected the API key. Enter a valid key; previous page text is unchanged.') from None
        if error.code==429:raise RuntimeError('Mistral rate or credit limit reached. Check your provider account and retry.') from None
        raise RuntimeError(f'Mistral OCR returned HTTP {error.code}. The batch can be retried.') from None
    except (URLError,TimeoutError,OSError):raise RuntimeError('The cloud OCR connection failed. Previous text is retained; check the provider before retrying a timed-out batch.') from None
    if len(raw)>32*1024*1024:raise RuntimeError('The cloud OCR response exceeds the response limit.')
    try:
        result=json.loads(raw);pages=result['pages']
        if len(pages)!=count or {p['index'] for p in pages}!=set(range(count)) or any(not isinstance(p.get('markdown'),str) for p in pages):raise ValueError()
        return sorted(pages,key=lambda p:p['index']),str(result.get('model',MODEL))[:120]
    except (ValueError,TypeError,KeyError):raise RuntimeError('Cloud OCR returned an incomplete or mismatched page set. No pages from this batch were saved.') from None
