"""One real full scan through the job queue and correction guard in a temporary library."""
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch
from fastapi import HTTPException

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))

with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {'MIDAD_DATA_DIR':folder,'MIDAD_RESUME_OCR':'0'}):
    from voice_service.documents import base_store as library, ProcessRequest, absir_ocr
    scan = ROOT/'www/assets/books/ajurrumiyya-1866.pdf'
    document,_ = library.import_pdf(scan,scan.name,'ara')
    doc = document['id']
    args = ProcessRequest(page=15,engine='absir',force_ocr=True).model_dump()
    library.start(doc, **args)
    library.executor.shutdown(wait=True)
    row = library.page(doc,15)
    assert row['engine']==absir_ocr.model_id and row['text'] and not row['error'],row['error']
    assert not row['reviewed'] and row['confidence'] is None
    library.save_page(doc,15,'A reviewer correction',row['revision'],True)
    try:
        library.start(doc, **args)
    except HTTPException as error:
        assert error.status_code==409
    else:
        raise AssertionError('The reviewed page was not protected')
    assert library.page(doc,15)['text']=='A reviewer correction'
    report = {key:row[key] for key in ['page','engine','model_revision','processing_seconds','source','text','reviewed','confidence']}
    report.update(file=scan.name,protectedCorrection=True,accuracy='Unscored full page, including decorative material.')
    (ROOT/'artifacts/absir-full-page.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
    print('PASS: full scan extraction and protected correction',len(row['text']),row['processing_seconds'])
