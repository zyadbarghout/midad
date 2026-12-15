"""Account-local FTS5 search, refreshed incrementally after OCR and corrections."""
import re
import unicodedata

def normalize(text):
    text=unicodedata.normalize('NFKD',str(text)).lower()
    text=''.join(c for c in text if not unicodedata.combining(c))
    return text.translate(str.maketrans({'ى':'ي','ی':'ي','ک':'ك','ـ':''}))

def initialize(db):
    exists=db.execute("SELECT 1 FROM sqlite_master WHERE name='page_search'").fetchone()
    db.executescript('''
      CREATE VIRTUAL TABLE IF NOT EXISTS page_search USING fts5(document_id UNINDEXED,page UNINDEXED,body);
      CREATE TABLE IF NOT EXISTS search_dirty(document_id TEXT NOT NULL,page INTEGER NOT NULL,PRIMARY KEY(document_id,page));
      CREATE TRIGGER IF NOT EXISTS search_insert AFTER INSERT ON pages BEGIN
        INSERT OR IGNORE INTO search_dirty VALUES(new.document_id,new.page); END;
      CREATE TRIGGER IF NOT EXISTS search_update AFTER UPDATE OF text,reviewed ON pages BEGIN
        INSERT OR IGNORE INTO search_dirty VALUES(new.document_id,new.page); END;
      CREATE TRIGGER IF NOT EXISTS search_delete AFTER DELETE ON pages BEGIN
        INSERT OR IGNORE INTO search_dirty VALUES(old.document_id,old.page); END;
    ''')
    if not exists:db.execute('INSERT OR IGNORE INTO search_dirty SELECT document_id,page FROM pages')

def refresh(db):
    dirty=db.execute('SELECT d.document_id,d.page,p.text FROM search_dirty d LEFT JOIN pages p ON p.document_id=d.document_id AND p.page=d.page').fetchall()
    for row in dirty:
        db.execute('DELETE FROM page_search WHERE document_id=? AND page=?',(row['document_id'],row['page']))
        if row['text'] and row['text'].strip():
            db.execute('INSERT INTO page_search(document_id,page,body) VALUES(?,?,?)',(row['document_id'],row['page'],normalize(row['text'])))
    db.execute('DELETE FROM search_dirty')

def expression(query,mode):
    words=re.findall(r'[^\W_]+',normalize(query),re.UNICODE)[:20]
    if not words:return ''
    if mode=='phrase':return '"'+' '.join(words)+'"'
    joiner=' OR ' if mode=='any' else ' AND '
    return joiner.join('"'+word+'"'+('*' if mode=='prefix' else '') for word in words)

def excerpt(text,query):
    # Map normalized positions back to the original so diacritics never offset snippets.
    flattened=[];positions=[]
    for index,char in enumerate(text):
        normalized=normalize(char);flattened.append(normalized);positions.extend([index]*len(normalized))
    normalized=''.join(flattened);words=re.findall(r'[^\W_]+',normalize(query))
    hits=[normalized.find(word) for word in words if word in normalized]
    center=positions[min(hits)] if hits and positions else 0
    start=max(0,center-130);end=min(len(text),start+650)
    return ('…' if start else '')+text[start:end]+('…' if end<len(text) else '')

def search_pages(store,query,mode='all',document_id=None,reviewed_only=False,limit=30,offset=0,page_numbers=None):
    match=expression(query,mode)
    if not match:return {'results':[],'total':0,'limit':limit,'offset':offset,'indexedPages':0}
    with store.lock,store.db() as db:
        db.execute('BEGIN IMMEDIATE')
        refresh(db)
        where='page_search MATCH ?';args=[match]
        if document_id:where+=' AND p.document_id=?';args.append(document_id)
        if reviewed_only:where+=' AND p.reviewed=1'
        if page_numbers is not None:
            if not page_numbers:return {'results':[],'total':0,'limit':limit,'offset':offset,'indexedPages':0}
            where+=' AND p.page IN ('+','.join('?' for _ in page_numbers)+')';args.extend(page_numbers)
        tables='page_search JOIN pages p ON p.document_id=page_search.document_id AND p.page=page_search.page JOIN documents d ON d.id=p.document_id'
        total=db.execute(f'SELECT count(*) FROM {tables} WHERE {where}',args).fetchone()[0]
        rows=db.execute(f'SELECT p.document_id,p.page,p.text,p.reviewed,p.source,d.title FROM {tables} WHERE {where} ORDER BY bm25(page_search),d.title,p.page LIMIT ? OFFSET ?',(*args,limit,offset)).fetchall()
        indexed=db.execute('SELECT count(*) FROM page_search').fetchone()[0]
    return {'results':[{'documentId':r['document_id'],'title':r['title'],'page':r['page'],'excerpt':excerpt(r['text'],query),'reviewed':bool(r['reviewed']),'source':r['source']} for r in rows],'total':total,'limit':limit,'offset':offset,'indexedPages':indexed}
