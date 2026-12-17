"""Anonymous post-deployment check of the public, versioned reader assets."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
import urllib.request
import time

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT/'reading-room'
URL = 'https://midad-reading-room.zyadbarghout.chatgpt.site/'


def check(name):
    for attempt in range(4):
        try:return verify(name)
        except (OSError,ValueError):
            if attempt==3:raise
            time.sleep(2**attempt)


def verify(name):
    with urllib.request.urlopen(URL+name,timeout=60) as response:
        payload = response.read(10*1024*1024)
        mime = response.headers.get_content_type()
    path = DIST/(name or 'index.html')
    expected = path.read_bytes()
    # Cloudflare appends a per-request script at the closing body tag.
    if not name and payload.startswith(expected.split(b'</body>')[0]) and b'__CF$cv$params' in payload:
        return dict(name=path.name,mime=mime,bytes=len(payload),check='HTML through the application module matches, host script appended')
    if payload != expected:
        raise ValueError(f'Hosted content mismatch for {name} ({mime})')
    if name.endswith('.js') and 'javascript' not in mime:
        raise ValueError('Incorrect script type')
    return dict(name=path.name,mime=mime,bytes=len(payload),sha256=hashlib.sha256(payload).hexdigest())


if __name__ == '__main__':
    books = json.loads((DIST/'collection.json').read_text('utf-8'))
    names=['' if p.name=='index.html' else p.relative_to(DIST).as_posix() for p in sorted(DIST.rglob('*')) if p.is_file()]
    with ThreadPoolExecutor(4) as pool:
        results = list(pool.map(check,names))
    report = dict(url=URL,books=len(books),pages=sum(b['pages'] for b in books),matched=results)
    (ROOT/'artifacts/public-room-check.json').write_text(json.dumps(report,indent=2),'utf-8')
    print(len(results),'anonymous downloads verified.')
