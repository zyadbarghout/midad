"""Live local Gemma check on a disposable library, with no user account data."""
import json,os,sys,tempfile,time
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
with tempfile.TemporaryDirectory(prefix='midad-live-ai-') as folder:
    os.environ['MIDAD_DATA_DIR']=folder
    from pypdf import PdfWriter
    from voice_service import documents,study_ai
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    writer=PdfWriter()
    for _ in range(2):writer.add_blank_page(width=300,height=400)
    path=Path(folder)/'sample.pdf';writer.write(path)
    store=documents.base_store;item,_=store.import_pdf(path,'Reading practice.pdf','eng')
    source='Knowledge grows through careful reading and daily review. Readers should compare quotations with the original source before saving notes. The library preserves books so learners can return to the same passage.'
    store.save_page(item['id'],1,source,0,True)
    arabic='القراءة اليومية ومراجعة النص تساعدان على تثبيت العلم. يجب مقارنة الاقتباس بالكتاب قبل حفظ الملاحظات.'
    store.save_page(item['id'],2,arabic,0,True)
    app=FastAPI();app.include_router(study_ai.router);client=TestClient(app)
    result={'model':study_ai.model_name(),'source':source,'arabicSource':arabic}
    validator=study_ai.validate_citations
    def capture(citations,sources):
        result.setdefault('generatedEvidence',[]).append({'citations':[c.model_dump() for c in citations],'sources':sources})
        return validator(citations,sources)
    capture_patch=patch.object(study_ai,'validate_citations',side_effect=capture);capture_patch.start()
    try:
        requests=[('ask',{'question':'What should readers do before saving notes?','document_id':item['id'],'reviewed_only':True}),('quiz',{'passages':[{'text':source,'title':'Reading practice','pdfId':item['id'],'page':1}],'count':2,'type':'choice'}),('ask-arabic',{'question':'ماذا يجب فعله قبل حفظ الملاحظات؟','document_id':item['id'],'reviewed_only':True}),('quiz-arabic',{'passages':[{'text':arabic,'title':'مراجعة القراءة','pdfId':item['id'],'page':2}],'count':1,'type':'choice'})]
        for label,body in requests:
            route=label.split('-')[0]
            started=time.monotonic();response=client.post('/api/library/ai/'+route,json=body);seconds=round(time.monotonic()-started,2)
            result[label]={'status':response.status_code,'seconds':seconds,'response':response.json()};print(json.dumps({'route':label,'status':response.status_code,'seconds':seconds}),flush=True)
            response.raise_for_status()
            if route=='ask':assert response.json()['citations'],'Expected source evidence for the answer.'
            else:assert response.json()['cards'] and all(not c['verified'] for c in response.json()['cards'])
        result['passed']=True
    finally:
        capture_patch.stop()
        store.executor.shutdown(wait=True)
        output=ROOT/'artifacts/study-ai-live.json';output.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print('PASS: actual local Gemma answer and unchecked quiz drafts with validated source evidence.',flush=True)
