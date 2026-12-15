"""Bounded, page-mapped cloud contracts. No real API key or network request."""
import io,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from pypdf import PdfReader,PdfWriter
from voice_service import cloud_ocr

class CloudOCRTest(unittest.TestCase):
    def test_batches_only_include_selected_pages_and_keep_order(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'book.pdf';writer=PdfWriter()
            for _ in range(25):writer.add_blank_page(width=300,height=400)
            writer.write(path);chunks=list(cloud_ocr.batches(path,[1,3,5,8,10],max_pages=2))
            self.assertEqual([v[0] for v in chunks],[[1,3],[5,8],[10]]);self.assertEqual([len(PdfReader(io.BytesIO(v[1])).pages) for v in chunks],[2,2,1])

    def test_response_must_match_every_page_before_any_save(self):
        for data in [{'pages':[{'index':0,'markdown':'one'}]},{'pages':[{'index':0,'markdown':'one'},{'index':0,'markdown':'duplicate'}]}]:
            with patch.object(cloud_ocr,'build_opener') as opener:
                opener.return_value.open.return_value=io.BytesIO(json.dumps(data).encode())
                with self.assertRaises(RuntimeError):cloud_ocr.recognize_batch(b'%PDF-fixture','fake-key',2)

    def test_key_goes_only_to_fixed_tls_endpoint_and_not_payload(self):
        with patch.object(cloud_ocr,'build_opener') as opener:
            opener.return_value.open.return_value=io.BytesIO(json.dumps({'model':'test-model','pages':[{'index':0,'markdown':'one'}]}).encode())
            cloud_ocr.recognize_batch(b'%PDF-fixture','fake-provider-key',1);request=opener.return_value.open.call_args.args[0]
            self.assertEqual(request.full_url,'https://api.mistral.ai/v1/ocr');self.assertEqual(request.headers['Authorization'],'Bearer fake-provider-key')
            self.assertNotIn(b'fake-provider-key',request.data);self.assertTrue(json.loads(request.data)['document']['document_url'].startswith('data:application/pdf;base64,'))

if __name__=='__main__':unittest.main()
