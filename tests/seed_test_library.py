"""Public bundled-book fixtures only; never copy the user's accounts or uploads."""
import os,sys,sqlite3
from pathlib import Path
from contextlib import closing
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
assert 'midad-workflow-tests-' in os.environ.get('MIDAD_DATA_DIR','')
from voice_service.documents import base_store
original=ROOT/'.midad-data/library.sqlite3'
for identifier,title in [('ajurrumiyya-1866','Al-Ajurrumiyyah'),('dimyati-waraqat-1315','Al-Dimyati on Al-Waraqat')]:
    base_store.import_pdf(ROOT/'www/assets/books'/(identifier+'.pdf'),identifier+'.pdf','ara+eng',fixed_id=identifier,title=title)
    if original.exists():
        with closing(sqlite3.connect(original)) as source,base_store.db() as target:
            source.row_factory=sqlite3.Row;columns=[r[1] for r in source.execute('PRAGMA table_info(pages)')];valid={r[1] for r in target.execute('PRAGMA table_info(pages)')};columns=[c for c in columns if c in valid]
            for row in source.execute('SELECT * FROM pages WHERE document_id=?',(identifier,)):
                target.execute('INSERT OR REPLACE INTO pages('+','.join(columns)+') VALUES('+','.join('?' for c in columns)+')',[row[c] for c in columns])
base_store.executor.shutdown(wait=True)
