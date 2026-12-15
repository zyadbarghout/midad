import io
import json
import sqlite3
import tempfile
import unittest
import zipfile
from contextlib import closing
from pathlib import Path
from voice_service.backup import backup, restore


class ServerBackupTest(unittest.TestCase):
    def test_round_trip_includes_accounts_study_pdfs_and_sqlite_geometry(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)/'source';root.mkdir();target=Path(folder)/'restored'
            with closing(sqlite3.connect(root/'accounts.sqlite3')) as db:
                db.execute('CREATE TABLE study(body TEXT)');db.execute('INSERT INTO study VALUES(?)',('Private notes and highlights',));db.commit()
            original=root/'accounts/alice/originals/book.pdf';original.parent.mkdir(parents=True);original.write_bytes(b'%PDF-original')
            with closing(sqlite3.connect(root/'accounts/alice/library.sqlite3')) as db:
                db.execute('CREATE TABLE pages(text TEXT, layout_json TEXT)')
                db.execute('INSERT INTO pages VALUES(?,?)',('Reviewed text','{"spans":[{"text":"Reviewed","rect":{"x":0.1,"y":0.2,"w":0.3,"h":0.1}}]}'));db.commit()
            cache=root/'speech-cache/test.wav';cache.parent.mkdir();cache.write_bytes(b'regenerable audio')
            stream=io.BytesIO();backup(root,stream);stream.seek(0);restore(target,stream)
            self.assertEqual((target/original.relative_to(root)).read_bytes(),b'%PDF-original')
            with closing(sqlite3.connect(target/'accounts.sqlite3')) as db:
                self.assertEqual(db.execute('SELECT body FROM study').fetchone()[0],'Private notes and highlights')
            with closing(sqlite3.connect(target/'accounts/alice/library.sqlite3')) as db:
                text,layout=db.execute('SELECT text,layout_json FROM pages').fetchone()
                self.assertEqual(text,'Reviewed text');self.assertEqual(json.loads(layout)['spans'][0]['text'],'Reviewed')
            self.assertFalse((target/'speech-cache').exists())
            self.assertFalse((target/'BACKUP.json').exists())
            # Recovery must remain back-up-able, including older restores that
            # left their metadata beside the databases.
            (target/'BACKUP.json').write_text('{"format":"old metadata"}')
            repeated=io.BytesIO();backup(target,repeated);repeated.seek(0)
            again=Path(folder)/'restored-again';restore(again,repeated)
            self.assertEqual((again/original.relative_to(root)).read_bytes(),b'%PDF-original')
            with self.assertRaisesRegex(ValueError,'EMPTY'):restore(target,io.BytesIO())

    def test_unsafe_archive_is_rejected_before_writing_payloads(self):
        for name in ['../escape.txt','/absolute.txt','C:/escape.txt','folder\\escape.txt']:
            with self.subTest(name=name),tempfile.TemporaryDirectory() as folder:
                stream=io.BytesIO()
                with zipfile.ZipFile(stream,'w') as z:
                    z.writestr('BACKUP.json',json.dumps({'format':'midad-server-backup','version':1}))
                    z.writestr('safe.txt','must not be extracted')
                    entry=zipfile.ZipInfo('placeholder');entry.filename=name;entry.orig_filename=name
                    z.writestr(entry,'escape')
                stream.seek(0);target=Path(folder)/'new'
                with self.assertRaises(ValueError):restore(target,stream)
                self.assertEqual(list(target.iterdir()),[])
