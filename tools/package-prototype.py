"""Package source and web assets; exclude local models, credentials and user data."""
import json
import zipfile
from pathlib import Path

root=Path(__file__).resolve().parents[1]
version=json.loads((root/'package.json').read_text(encoding='utf-8'))['version']
output=root/'artifacts'/('midad-prototype-'+version+'.zip')
output.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
    for directory in ['www','tools','tests','voice_service','prototype']:
        for path in sorted((root/directory).rglob('*')):
            if not path.is_file() or '__pycache__' in path.parts or path.suffix=='.pyc':continue
            try:
                data=path.read_bytes()
            except PermissionError:
                # A running Windows media stream may lock an asset. The build
                # provides an identical static copy without stopping the reader.
                if directory!='www':raise
                data=(root/'sites/midad-beta/dist'/path.relative_to(root/'www')).read_bytes()
            archive.writestr(path.relative_to(root).as_posix(),data)
    for path in sorted(root.glob('*.md')):
        archive.write(path,path.name)
    # Public bundled-book evaluation only; never glob private library backups.
    for name in ['ocr-comparison-0.7.html','ocr-comparison-0.7.json','local-ocr-comparison.json','modern-arabic-comparison.json','easyocr-decoding-comparison.json','nawawi-ocr-comparison.json','tesseract-nawawi-profiles.json','paddle-v4-comparison.json','surya-benchmark.json','generated-quiz-results.png','quiz-builder-mobile.png']:
        path=root/'artifacts'/name
        if path.is_file():archive.write(path,'artifacts/'+name)
    for name in ['Start-Midad.cmd','Start-VoiceTut.cmd','package.json','capacitor.config.json','midad-demo.html','.gitignore','Dockerfile','compose.yaml','.dockerignore','.env.example','deploy/Caddyfile','deploy/backup.sh']:
        archive.write(root/name,name)
print('Created',output.name,output.stat().st_size,'bytes.')
