"""Install a workspace-local Ollama runtime; model download is a separate step."""
import hashlib,json,shutil,urllib.request,zipfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
VERSION='v0.40.9'
target=ROOT/'.tools/ollama'
if (target/'ollama.exe').is_file():raise SystemExit('Portable Ollama is already installed.')
if shutil.disk_usage(ROOT).free<7*1024**3:raise SystemExit('Free at least 7 GB for the runtime and the model download.')
request=urllib.request.Request(f'https://api.github.com/repos/ollama/ollama/releases/tags/{VERSION}',headers={'User-Agent':'Midad-local-setup'})
with urllib.request.urlopen(request,timeout=30) as response:release=json.load(response)
asset=next(a for a in release['assets'] if a['name']=='ollama-windows-amd64.zip')
archive=ROOT/'.tools/ollama-runtime.download'
digest=hashlib.sha256();total=0;reported=0
with urllib.request.urlopen(asset['browser_download_url'],timeout=60) as response,archive.open('wb') as output:
    while block:=response.read(4*1024**2):
        output.write(block);digest.update(block);total+=len(block)
        if total-reported>=200*1024**2:print(f'Downloaded {total//1024**2} / {asset["size"]//1024**2} MiB',flush=True);reported=total
if total!=asset['size']:raise SystemExit('Ollama archive download was incomplete.')
expected=asset.get('digest')
if expected and expected!='sha256:'+digest.hexdigest():raise SystemExit('Ollama archive checksum does not match the GitHub release.')
target.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(archive) as source:
    for entry in source.infolist():
        # NVIDIA CUDA 12 works with this laptop driver. Omit other GPU runtimes.
        if entry.is_dir() or any(x in entry.filename.lower() for x in ('cuda_v13','vulkan','rocm','mlx')):continue
        path=(target/entry.filename).resolve()
        if not path.is_relative_to(target.resolve()):raise SystemExit('Invalid archive path.')
        path.parent.mkdir(parents=True,exist_ok=True)
        with source.open(entry) as incoming,path.open('wb') as output:shutil.copyfileobj(incoming,output)
(target/'install.json').write_text(json.dumps({'version':VERSION,'url':asset['browser_download_url'],'sha256':digest.hexdigest(),'githubDigest':expected},indent=2),encoding='utf-8')
archive.unlink()
print('Installed portable Ollama in .tools/ollama. Run tools/start-study-ai.ps1, then .tools/ollama/ollama.exe pull qwen3:4b-instruct.',flush=True)
