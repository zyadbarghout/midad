"""Build the public review edition from pinned corpus files only."""
from pathlib import Path
import json
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from voice_service.study_corpus import corpus_root, manifest, digest, words, parse_text

source = corpus_root()
room = ROOT/'reading-room'
subprocess.run(['node',str(ROOT/'tools/build-practice.mjs'),'--check'],check=True)
print_books = {b['id']:b for b in json.loads((ROOT/'artifacts/print-editions.json').read_text('utf-8'))}
bundled=[]
dist = ROOT/'sites/midad-reading-room/dist'
dist.mkdir(exist_ok=True,parents=True)
config = manifest()
report = json.loads((source/'report.json').read_text('utf-8'))
if report['revision'] != config['revision']:
    raise ValueError('Corpus revision mismatch')
quality = {b['id']:b for b in report['books']}
public = []
scans=json.loads((room/'scans.json').read_text('utf8'))
for book in config['books']:
    name = book['id']
    if not re.fullmatch('[a-z0-9-]+', name):
        raise ValueError(name)
    result = quality[name]
    printed = print_books[name]
    if not printed['normalizedWordMatch'] or printed['pages']!=result['pages']:
        raise ValueError('Unverified print edition '+name)
    assets = [(room/(name+'.pdf'),printed['sha256']), (room/(name+'.json'),result['textSha256'])]
    bundled.append({**result,'pdfSha256':printed['sha256'],'pdfBytes':printed['bytes'],'parser':'PDFium bounded page text'})
    original = source/'sources'/(name+'.txt')
    for path, expected in assets+[(original,book['sha256']),(original.with_suffix('.yml'),book['metadataSha256'])]:
        if not path.is_file() or path.is_symlink() or digest(path)!=expected:
            raise ValueError(f'Integrity failure in {path.name}')
    segments,_ = parse_text(original.read_text('utf-8'))
    pages = json.loads(assets[1][0].read_text('utf-8'))
    if len(pages)!=result['pages'] or any(p['page']!=i or not p['text'].strip() for i,p in enumerate(pages,1)):
        raise ValueError('Invalid page map for '+name)
    if words(' '.join(s['text'] for s in segments)) != words(' '.join(p['text'] for p in pages)):
        raise ValueError('Source words changed in '+name)
    bank=json.loads((room/'questions'/(name+'.json')).read_text('utf-8'))
    if len(bank)!=len(pages):raise ValueError(name)
    for page,row in zip(pages,bank):
        if len(row)!=4 or any(c['page']!=page['page'] or c['quote'] not in page['text'] or
                              c['choices'][c['answer']] not in c['quote'] for c in row):
            raise ValueError('Invalid question bank '+name)
    questions=json.loads((room/'comprehension'/(name+'.json')).read_text('utf8'))
    if len(questions)!=len(pages):raise ValueError(name)
    for page,row in zip(pages,questions):
        if len(row)!=3 or len({c['prompt'] for c in row})!=3 or any(
                not c['prompt'].endswith('؟') or not c['quote'] or c['quote'] not in page['text'] for c in row):
            raise ValueError(f"Bad comprehension bank {name} page {page['page']}")
    scan=scans[name]
    if scan['positions']!='positions/'+name+'.json' or len(scan['study'])!=scan['count'] or not all(
        0<=ref<=len(pages) for ref in scan['study']):raise ValueError(name)
    public.append({**{k:book[k] for k in ['id','title','author','version','edition']},
                   'pages':result['pages'],'issues':result['sourceIssues'],
                   'source':f"https://github.com/OpenITI/RELEASE/blob/{config['revision']}/{book['path']}"})
if public!=json.loads((room/'collection.json').read_text('utf-8')):
    raise ValueError('Collection does not match the pinned editions')
(ROOT/'prototype/room-report.json').write_text(json.dumps({'revision':config['revision'],'books':bundled},indent=2),'utf-8')
allowed={'naskh.ttf','OFL.txt','collection.json','icon.svg','search-text.js','questions.js','leaf.js','index.html','room.css','room.js',
         'pdfjs/pdf.js','pdfjs/pdf.worker.js','pdfjs/LICENSE'}
allowed.update(b['id']+suffix for b in public for suffix in ['.pdf','.json'])
allowed.update('questions/'+b['id']+'.json' for b in public)
allowed.update({'scans.json','scans.js','annotations.js','page-turn.js','reader.css','practice.js','practice.css'})
allowed.update(folder+'/'+b['id']+'.json' for folder in ('positions','comprehension','practice','answers') for b in public)
allowed.update('pdfjs/wasm/'+f for f in [
    'jbig2.wasm','openjpeg.wasm','qcms_bg.wasm','openjpeg_nowasm_fallback.js','jbig2_nowasm_fallback.js',
    'LICENSE_JBIG2','LICENSE_OPENJPEG','LICENSE_QCMS','LICENSE_PDFJS_JBIG2','LICENSE_PDFJS_OPENJPEG','LICENSE_PDFJS_QCMS'])
for name in sorted(allowed):
    path=room/name
    if path.is_symlink() or not path.resolve().is_relative_to(room):raise ValueError(name)
    (dist/name).parent.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(path,dist/name)
(dist/'quotation.js').unlink(missing_ok=True)
extra={p.relative_to(dist).as_posix() for p in dist.rglob('*') if p.is_file()}-allowed
if extra:raise ValueError('Review unexpected files before publishing '+str(extra))
print(len(public),'books,',sum(b['pages'] for b in public),'pages verified.')
