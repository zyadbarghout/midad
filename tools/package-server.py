"""Portable Docker source bundle. Explicit inputs exclude private data and keys."""
import hashlib
import json
import zipfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
paths=[]
for folder in ['www','voice_service','prototype']:
    paths.extend(p for p in (ROOT/folder).rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.suffix!='.pyc')
paths.extend(ROOT/name for name in ['Dockerfile','compose.yaml','.dockerignore','.env.example','package.json','capacitor.config.json','tools/build-beta.mjs','tools/build-standalone.mjs','tools/package-server.py','deploy/Caddyfile','deploy/backup.sh'])
paths.extend(ROOT.glob('*.md'))
output=ROOT/'artifacts/midad-server.zip';output.parent.mkdir(exist_ok=True)
manifest=[]
with zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
    for path in sorted(set(paths)):
        if path.is_symlink():raise ValueError('Source bundle refuses symbolic links: '+str(path))
        name=path.relative_to(ROOT).as_posix();data=path.read_bytes()
        archive.writestr(name,data);manifest.append({'path':name,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
    archive.writestr('PACKAGE.json',json.dumps({'format':'midad-server-source','files':manifest},indent=2))
print(f'Created {output.name}: {len(manifest)} files, {output.stat().st_size:,} bytes. Private runtime/data directories are excluded.')
