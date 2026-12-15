"""Real OCR positions, immutable PDFs and protected corrected transcripts."""
import hashlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from PIL import Image, ImageDraw, ImageFont
from voice_service.documents import DocumentStore
from voice_service.text_layout import detector_spans, span


class TextLayoutTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name)
        self.store=DocumentStore(self.root/'data')
        image=Image.new('RGB',(1500,700),'white')
        font_path='C:/Windows/Fonts/arial.ttf' if Path('C:/Windows/Fonts/arial.ttf').exists() else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
        font=ImageFont.truetype(font_path,60)
        draw=ImageDraw.Draw(image)
        draw.text((100,180),'Careful reading builds knowledge.',font=font,fill='black')
        draw.text((100,280),'Review the original page before saving notes.',font=font,fill='black')
        self.path=self.root/'Scan.pdf';image.save(self.path,'PDF',resolution=150)
        self.doc,_=self.store.import_pdf(self.path,'Scan.pdf','eng')

    def tearDown(self):
        self.store.executor.shutdown(wait=True);self.temp.cleanup()

    def test_real_scan_gets_bounded_word_positions_without_changing_pdf(self):
        before=hashlib.sha256(self.store.path(self.doc['id']).read_bytes()).hexdigest()
        result=self.store.prepare_page(self.doc['id'],1)
        self.assertIn('knowledge',result['text'])
        words=result['layout']['spans'];self.assertGreater(len(words),8)
        for word in words:
            r=word['rect'];self.assertTrue(0<=r['x']<r['x']+r['w']<=1.000001)
            self.assertTrue(0<=r['y']<r['y']+r['h']<=1.000001)
        self.assertEqual(hashlib.sha256(self.store.path(self.doc['id']).read_bytes()).hexdigest(),before)
        with patch('voice_service.documents.recognize',side_effect=AssertionError('Saved geometry should be reused')):
            self.assertEqual(self.store.prepare_page(self.doc['id'],1)['layout'],result['layout'])

    def test_building_geometry_cannot_overwrite_reviewed_text_or_revision(self):
        self.store.save_page(self.doc['id'],1,'A carefully corrected transcription.',0,True)
        result=self.store.prepare_page(self.doc['id'],1)
        self.assertEqual(result['text'],'A carefully corrected transcription.')
        self.assertTrue(result['reviewed']);self.assertEqual(result['revision'],1)
        self.assertGreater(len(result['layout']['spans']),8)

    def test_rtl_fragments_keep_detected_boxes_and_logical_reading_order(self):
        boxes=[([[0,0],[20,0],[20,10],[0,10]],'يسار',.8),([[50,0],[80,0],[80,10],[50,10]],'يمين',.9)]
        result=detector_spans(boxes,100,100)
        self.assertEqual([r['text'] for r in result],['يمين','يسار'])
        self.assertEqual(result[0]['rect']['x'],.5)
        self.assertIsNone(span('bad',float('nan'),0,1,1,100,100))
