import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from voice_service.study_corpus import parse_text,words,manifest


class CorpusTextTest(unittest.TestCase):
    def test_metadata_editorial_sections_and_markers_do_not_enter_retrieval(self):
        text='######OpenITI#\n#META# 020.BookTITLE :: not book text\n#META#Header#End#\n### |EDITOR|\n# Publisher introduction PageV01P001\n### | AUTO First chapter\n# First source\n~~page ms001 PageV01P002\n# Second page PageV00P000\n# Unmapped ending'
        segments,quality=parse_text(text)
        self.assertEqual(segments,[{'text':'First chapter First source page','sourceRef':'PageV01P002'},{'text':'Second page','sourceRef':None},{'text':'Unmapped ending','sourceRef':None}])
        self.assertGreater(quality['excludedEditorialCharacters'],0)
        self.assertEqual(quality['unmappedSourceWords'],4)
        self.assertEqual(parse_text('\ufeff'+text)[0],segments)

    def test_empty_damaged_or_ambiguous_source_is_rejected(self):
        for value in ['plain text','######OpenITI#\n#META#Header#End#','######OpenITI#\n#META#Header#End#\n# damaged \ufffd','######OpenITI#\n#META#Header#End#\n#META#Header#End#']:
            with self.assertRaises(ValueError):parse_text(value)

    def test_word_fidelity_keeps_numbers_and_letters_while_normalizing_layout(self):
        self.assertEqual(words('A 12, 34\n\ufefb'),words('A 12 34 \u0644\u0627'))
        self.assertNotEqual(words('A 12, 34'),words('A 34, 12'))

    def test_distinct_study_sources_are_pinned(self):
        data=manifest();self.assertGreater(len(data['books']),20)
        self.assertEqual(len({b['id'] for b in data['books']}),len(data['books']))
        self.assertEqual(len({b['version'] for b in data['books']}),len(data['books']))
        self.assertEqual(len(data['revision']),40)
        for book in data['books']:
            self.assertEqual(len(book['sha256']),64);self.assertEqual(len(book['metadataSha256']),64)
            self.assertNotIn('..',Path(book['path']).parts)
            self.assertGreater(book['upstreamWords'],1500)
            self.assertIn(book['version'],book['path'])

    def test_import_integrity_and_retries_preserve_account_corrections(self):
        from fastapi import FastAPI
        from fastapi.testclient import TestClient
        from pypdf import PdfWriter
        from voice_service import study_corpus
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,{'MIDAD_DATA_DIR':folder}):
            from voice_service import documents
            root=Path(folder);source=root/'corpus';(source/'pdfs').mkdir(parents=True);(source/'pages').mkdir()
            pdf=source/'pdfs/sample.pdf';writer=PdfWriter();writer.add_blank_page(width=400,height=500);writer.write(pdf)
            text=source/'pages/sample.json';text.write_text(json.dumps([{'page':1,'text':'A complete source paragraph for the pilot.','sourceRefs':['PageV01P009']}]))
            config={'revision':'a'*40,'license':'CC BY-NC-SA 4.0','books':[{'id':'sample','title':'Sample','author':'Author','path':'data/author/book/version','version':'version','edition':'Edition'}]}
            report={'id':'sample','pages':1,'pdfSha256':study_corpus.digest(pdf),'textSha256':study_corpus.digest(text)}
            store=documents.DocumentStore(root/'account');app=FastAPI();app.include_router(study_corpus.router);client=TestClient(app)
            try:
                with patch.object(documents,'store',store),patch.object(study_corpus,'corpus_root',return_value=source),patch.object(study_corpus,'manifest',return_value=config),patch.object(study_corpus,'prepared_books',return_value=[report]):
                    result=client.post('/api/library/corpus/sample/import');self.assertEqual(result.status_code,200)
                    identifier=result.json()['document']['id'];page=store.page(identifier,1)
                    self.assertFalse(page['reviewed']);self.assertEqual(page['layout']['sourceRefs'],['PageV01P009'])
                    store.save_page(identifier,1,'My reviewed correction',page['revision'],True)
                    retry=client.post('/api/library/corpus/sample/import');self.assertTrue(retry.json()['duplicate'])
                    self.assertEqual(store.page(identifier,1)['text'],'My reviewed correction')
                    text.write_text('corrupt')
                    self.assertEqual(client.post('/api/library/corpus/sample/import').status_code,503)
            finally:store.executor.shutdown(wait=True)
