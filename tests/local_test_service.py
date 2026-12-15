"""Run real local APIs in a disposable data directory, without touching user accounts."""
import os,socket,subprocess,tempfile,time,urllib.request
from contextlib import contextmanager
from pathlib import Path
import psutil

ROOT=Path(__file__).resolve().parents[1]
def port():
    with socket.socket() as sock:sock.bind(('127.0.0.1',0));return sock.getsockname()[1]

@contextmanager
def local_service(seed=False):
    with tempfile.TemporaryDirectory(prefix='midad-workflow-tests-') as folder:
        data=Path(folder);service_port,web_port=port(),port()
        env={**os.environ,'MIDAD_DATA_DIR':folder,'MIDAD_RESUME_OCR':'0','MIDAD_ALLOW_CLOUD_OCR':'0','MIDAD_SERVICE_PORT':str(service_port),'PORT':str(web_port)}
        log=(data/'servers.log').open('w',encoding='utf-8');processes=[]
        flags=subprocess.CREATE_NO_WINDOW if os.name=='nt' else 0
        try:
            if seed:subprocess.run([str(ROOT/'.venv-voice/Scripts/python.exe'),str(ROOT/'tests/seed_test_library.py')],cwd=ROOT,env=env,check=True,stdout=log,stderr=log,creationflags=flags)
            processes.append(subprocess.Popen([str(ROOT/'.venv-voice/Scripts/python.exe'),'-m','uvicorn','voice_service.app:app','--host','127.0.0.1','--port',str(service_port)],cwd=ROOT,env=env,stdout=log,stderr=log,creationflags=flags))
            processes.append(subprocess.Popen([str(ROOT/'.tools/node.exe'),'tools/serve.mjs'],cwd=ROOT,env=env,stdout=log,stderr=log,creationflags=flags))
            url=f'http://localhost:{web_port}'
            for endpoint in [f'http://127.0.0.1:{service_port}/health',url]:
                for _ in range(120):
                    try:
                        if urllib.request.urlopen(endpoint,timeout=1).status==200:break
                    except Exception:time.sleep(.15)
                else:raise RuntimeError(log.name+' did not start')
            yield url,data
        finally:
            for process in reversed(processes):
                try:children=psutil.Process(process.pid).children(recursive=True)
                except psutil.NoSuchProcess:children=[]
                for child in reversed(children):
                    try:child.terminate()
                    except psutil.NoSuchProcess:pass
                _,alive=psutil.wait_procs(children,timeout=10)
                for child in alive:
                    try:child.kill()
                    except psutil.NoSuchProcess:pass
                psutil.wait_procs(alive,timeout=10)
                if process.poll() is None:process.terminate()
                try:process.wait(timeout=10)
                except subprocess.TimeoutExpired:process.kill();process.wait()
            log.close()
