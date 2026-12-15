"""Provider contracts, bounded downloads, provenance and deduplicated imports."""
import io
import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
_temp=tempfile.TemporaryDirectory(prefix='midad-catalog-api-test-')
os.environ['MIDAD_DATA_DIR']=_temp.name
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from voice_service import catalog
from voice_service.documents import DocumentStore
from voice_service.app import app

BOOK='aub_aco000964'


def metadata():
    def field(value):return {'value':value}
    return {'identifier':BOOK,'type':'book','title':'Bayquniyyah commentary','metadata':{
        'collection':field([{'code':'aco'}]),'rights':field('The source identifies this scan as public domain.'),
        'author':field(['Compiler']),'partner':field([{'name':'University Library'}]),'subject':field([{'name':'Hadith -- Terminology'}]),
        'page_count':field('1'),'publication_date_text':field('1929'),'publisher':field(['Historical publisher']),
        'pdf_file':field({'lo':{'uri':f'http://mc.dlib.nyu.edu/files/books/{BOOK}/{BOOK}_lo.pdf','filesize':1000}})}}


class Download(io.BytesIO):
    def __init__(self,body,length=None):super().__init__(body);self.headers={'Content-Length':str(length if length is not None else len(body))}


class CatalogTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name);self.store=DocumentStore(self.root/'library')
        self.store_patch=patch.object(catalog,'store',self.store);self.store_patch.start()
        path=self.root/'fixture.pdf';writer=PdfWriter();writer.add_blank_page(width=300,height=400);writer.write(path);self.pdf=path.read_bytes()

    def tearDown(self):
        self.store_patch.stop();self.store.executor.shutdown(wait=True);self.temp.cleanup()

    def test_search_stays_in_aco_and_treats_query_as_literal_words(self):
        with patch.object(catalog,'provider_json',return_value={'numFound':0,'docs':[]}) as request:
            result=TestClient(app).get('/api/catalog/search',params={'q':'Hadith OR *:*','page':2})
            self.assertEqual(result.status_code,200)
            from urllib.parse import parse_qs,urlsplit
            params=parse_qs(urlsplit(request.call_args.args[0]).query)
            self.assertIn('sm_collection_code:aco',params['fq'][0]);self.assertIn('ss_language:en',params['fq'][0])
            self.assertEqual(params['query'][0],'"Hadith" AND "OR"');self.assertEqual(params['start'],['12'])

    def test_download_addresses_and_redirects_cannot_escape_provider(self):
        for url in ['http://mc.dlib.nyu.edu/file','https://127.0.0.1/file','https://mc.dlib.nyu.edu.evil.test/file','https://user@mc.dlib.nyu.edu/file','https://mc.dlib.nyu.edu:8000/file']:
            with self.assertRaises(HTTPException):catalog.checked_url(url)
        self.assertIsNone(catalog.pdf_option(BOOK,'lo',{'uri':'https://example.org/book.pdf'}))
        from urllib.request import Request
        with self.assertRaises(HTTPException):catalog.ProviderRedirect().redirect_request(Request('https://mc.dlib.nyu.edu/file'),None,302,'',{},'http://localhost/private')

    def test_detail_checks_collection_rights_and_exact_identifier(self):
        for mutate in [lambda x:x.update(identifier='different'),lambda x:x['metadata'].update(rights={'value':'All rights reserved'}),lambda x:x['metadata'].update(collection={'value':[{'code':'other'}]})]:
            raw=metadata();mutate(raw)
            with patch.object(catalog,'cached',return_value=(raw,False)):
                with self.assertRaises(HTTPException):catalog.detail(BOOK)
        with self.assertRaises(HTTPException):catalog.detail('../../etc/passwd')

    def test_stale_search_cache_is_explicit_and_missing_items_do_not_use_old_cache(self):
        value,_=catalog.cached('key',lambda:{'docs':['saved']},ttl=-1)
        with patch.object(catalog,'time') as clock:
            clock.time.return_value=time.time()+10
            data,stale=catalog.cached('key',lambda:(_ for _ in ()).throw(HTTPException(503,'offline')),ttl=-1)
            self.assertEqual(data,value);self.assertTrue(stale)
            with self.assertRaises(HTTPException):catalog.cached('key',lambda:(_ for _ in ()).throw(HTTPException(404,'gone')),ttl=-1)

    def book_detail(self):
        return {'id':BOOK,'title':'Bayquniyyah commentary','arabic':'A source title','pages':1,'provider':'University Library','rights':'Public domain','pdfs':[{'quality':'lo','url':f'https://mc.dlib.nyu.edu/files/books/{BOOK}/{BOOK}_lo.pdf','bytes':len(self.pdf),'importable':True}]}

    def test_import_retains_source_and_duplicate_keeps_notes_and_title_edits(self):
        with patch.object(catalog,'detail',return_value=self.book_detail()),patch.object(catalog,'provider_open',side_effect=lambda _:Download(self.pdf)):
            first=catalog.import_book(catalog.ImportBook(id=BOOK));document_id=first['document']['id']
            self.assertFalse(first['duplicate']);self.assertEqual(first['document']['source']['id'],BOOK)
            self.assertEqual(self.store.path(document_id).read_bytes(),self.pdf)
            self.store.save_page(document_id,1,'A checked transcription',0,True)
            with self.store.db() as db:db.execute('UPDATE documents SET title=? WHERE id=?',('My saved title',document_id))
            duplicate=catalog.import_book(catalog.ImportBook(id=BOOK))
            self.assertTrue(duplicate['duplicate']);self.assertEqual(duplicate['document']['title'],'My saved title')
            self.assertTrue(self.store.page(document_id,1)['reviewed']);self.assertEqual(len(self.store.listing()),1)
            self.assertFalse(duplicate['document']['job_active'])

    def test_truncated_or_oversized_download_is_rejected_before_library_import(self):
        with patch.object(catalog,'detail',return_value=self.book_detail()),patch.object(catalog,'provider_open',return_value=Download(self.pdf,len(self.pdf)+1)):
            with self.assertRaises(HTTPException) as caught:catalog.import_book(catalog.ImportBook(id=BOOK))
            self.assertEqual(caught.exception.status_code,502);self.assertEqual(self.store.listing(),[])
        details=self.book_detail();details['pages']=1001
        with patch.object(catalog,'detail',return_value=details),patch.object(catalog,'provider_open') as download:
            with self.assertRaises(HTTPException):catalog.import_book(catalog.ImportBook(id=BOOK))
            download.assert_not_called()

    def test_database_migration_keeps_existing_pages_and_adds_provenance(self):
        path=self.root/'fixture.pdf';first,_=self.store.import_pdf(path,'original.pdf')
        self.store.save_page(first['id'],1,'Keep this correction',0,True)
        again=DocumentStore(self.store.root)
        try:
            self.assertEqual(again.page(first['id'],1)['text'],'Keep this correction')
            self.assertEqual(again.document(first['id'])['source'],{})
        finally:again.executor.shutdown(wait=True)

    def test_curated_limits_are_pinned_and_publisher_sources_are_not_public_domain(self):
        self.assertEqual(catalog.import_limits(BOOK),(1000,100*1024*1024))
        self.assertEqual(catalog.import_limits('auc_aco000870'),(10000,256*1024*1024))
        bukhari=catalog.detail('islamhouse-72992')
        self.assertEqual(bukhari['rightsType'],'publisher-free-download')
        self.assertEqual(bukhari['pages'],1672)
        with self.assertRaises(HTTPException):catalog.detail('islamhouse-999999')
        manifest=catalog.collection_manifest()
        fiqh=next(w for w in manifest['works'] if w['id']=='four-madhhabs')
        self.assertEqual(len(fiqh['editions']),3)
        self.assertIn('1',fiqh['coverage']);self.assertIn('3',fiqh['coverage'])

    def test_prepared_source_import_does_not_need_network_and_keeps_original_hash(self):
        details=self.book_detail();path=self.root/'source.pdf';path.write_bytes(self.pdf)
        with patch.object(catalog,'detail',return_value=details),patch.object(catalog,'prepared_edition',return_value=(details,path)),patch.object(catalog,'provider_open') as download:
            result=catalog.import_book(catalog.ImportBook(id=BOOK))
            download.assert_not_called()
        self.assertEqual(self.store.path(result['document']['id']).read_bytes(),self.pdf)

    def test_open_library_search_is_live_metadata_and_does_not_claim_free_pdf_access(self):
        payload={'numFound':500,'docs':[{'key':'/works/OL123W','title':'A discovered book','author_name':['An author'],'ebook_access':'borrowable','cover_i':124},{'key':'javascript:alert(1)','title':'Invalid'}]}
        with patch.object(catalog,'provider_json',return_value=payload) as provider:
            result=catalog.search(q='hadith',page=2,provider='openlibrary')
        self.assertEqual(result['total'],500);self.assertEqual(len(result['items']),1)
        item=result['items'][0];self.assertTrue(item['metadataOnly']);self.assertEqual(item['pdfs'],[])
        self.assertEqual(item['source'],'https://openlibrary.org/works/OL123W');self.assertIn('page=2',provider.call_args.args[0])
        with self.assertRaises(HTTPException):catalog.identifier(item['id'])


if __name__=='__main__':unittest.main()
