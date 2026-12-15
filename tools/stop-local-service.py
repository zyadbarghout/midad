"""Gracefully stop this workspace's Windows service, preserving resumable OCR jobs."""
import ctypes,json,os,sqlite3,sys
from datetime import datetime,timezone
from pathlib import Path
import psutil

ROOT=Path(__file__).resolve().parents[1]
if os.name!='nt':raise SystemExit('This helper uses a verified Windows service console.')
port=int(os.getenv('MIDAD_SERVICE_PORT','8001'))
listeners={entry.pid for entry in psutil.net_connections(kind='tcp') if entry.status=='LISTEN' and entry.laddr.port==port}
services=[]
for process in psutil.process_iter(['pid','cmdline']):
    args=process.info['cmdline'] or []
    if process.pid in listeners and 'voice_service.app:app' in args and str(port) in args:
        try:
            if Path(process.cwd()).resolve()==ROOT:services.append(process)
        except psutil.Error:pass
if len(services)!=1:raise SystemExit(f'Expected exactly one Midad service on port {port} in this workspace.')
service=services[0];parent=service.parent()
if not parent or Path(parent.exe()).resolve()!=ROOT/'.venv-voice/Scripts/python.exe':
    raise SystemExit('The service launcher is not this workspace Python environment.')
kernel=ctypes.WinDLL('kernel32',use_last_error=True);kernel.FreeConsole()
if not kernel.AttachConsole(service.pid):raise SystemExit('Could not attach the service console safely.')
entries=(ctypes.c_ulong*32)();count=kernel.GetConsoleProcessList(entries,32);console=set(list(entries)[:count])
allowed={service.pid,parent.pid,os.getpid()}
if count>32 or not console<=allowed:
    kernel.FreeConsole();raise SystemExit('The console contains other processes; no stop signal was sent.')

# These backups stay in the private data directory and are never packaged.
data=ROOT/'.midad-data';target=data/'maintenance'/('before-'+json.loads((ROOT/'package.json').read_text(encoding='utf-8'))['version']+'-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ'))
databases=[p for p in data.rglob('*.sqlite3') if 'maintenance' not in p.relative_to(data).parts]
for path in databases:
    destination=target/path.relative_to(data);destination.parent.mkdir(parents=True,exist_ok=True)
    source=sqlite3.connect('file:'+str(path.resolve())+'?mode=ro',uri=True);backup=sqlite3.connect(destination)
    try:source.backup(backup)
    finally:backup.close();source.close()
print(f'Backed up {len(databases)} private SQLite databases. Requesting graceful service shutdown.',flush=True)
kernel.SetConsoleCtrlHandler(None,True)
if not kernel.GenerateConsoleCtrlEvent(0,0):
    kernel.FreeConsole();raise SystemExit('The graceful stop signal could not be delivered.')
kernel.FreeConsole()
try:service.wait(timeout=55)
except psutil.TimeoutExpired:raise SystemExit('Service is still shutting down; it was not forcibly terminated.')
print('Service stopped gracefully. Local OCR jobs will resume after restart.',flush=True)
