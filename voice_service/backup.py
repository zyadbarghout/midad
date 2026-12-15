"""Offline complete-server backup/restore for the Docker deployment.

Run with the app stopped. ZIP bytes go to stdout; status goes to stderr.
Restore accepts only a new empty data volume and validates every archive path.
"""
import argparse
import json
import os
import shutil
import sqlite3
import stat
import sys
import tempfile
import zipfile
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath


def backup(root, output):
    root=Path(root).resolve()
    with tempfile.TemporaryDirectory(prefix='midad-backup-') as temporary,zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(root.rglob('*')):
            relative=path.relative_to(root)
            if relative.as_posix()=='BACKUP.json':continue
            if any(part in {'speech-cache','maintenance','backups'} or part.startswith('.') for part in relative.parts):continue
            if path.is_symlink():raise ValueError('Backup refuses symbolic links.')
            if not path.is_file() or path.name.endswith(('-wal','-shm')):continue
            if path.suffix=='.sqlite3':
                snapshot=Path(temporary)/'snapshot.sqlite3'
                with closing(sqlite3.connect('file:'+path.as_posix()+'?mode=ro',uri=True)) as source,closing(sqlite3.connect(snapshot)) as target:
                    source.backup(target)
                archive.write(snapshot,relative.as_posix());snapshot.unlink()
            else:archive.write(path,relative.as_posix())
        archive.writestr('BACKUP.json',json.dumps({'format':'midad-server-backup','version':1,'createdAt':datetime.now(timezone.utc).isoformat()}))


def restore(root, source):
    root=Path(root).resolve();root.mkdir(parents=True,exist_ok=True)
    if any(root.iterdir()):raise ValueError('Restore requires a NEW EMPTY data volume. Existing data was not modified.')
    # Spool onto the data volume, rather than the container's small /tmp mount.
    incoming=root/'.restore-upload.zip'
    try:
        with incoming.open('wb') as target:shutil.copyfileobj(source,target,1024*1024)
        with zipfile.ZipFile(incoming) as archive:
            metadata=json.loads(archive.read('BACKUP.json'))
            if metadata.get('format')!='midad-server-backup' or metadata.get('version')!=1:raise ValueError('Unsupported backup format.')
            destinations=[];seen=set()
            for item in archive.infolist():
                name=PurePosixPath(item.filename)
                original=getattr(item,'orig_filename',item.filename)
                if name.is_absolute() or '..' in name.parts or '\\' in original or ':' in original or stat.S_ISLNK(item.external_attr>>16):raise ValueError('Unsafe path in backup.')
                if item.filename in seen:raise ValueError('Duplicate path in backup.')
                seen.add(item.filename)
                if any(part.startswith('.') for part in name.parts):raise ValueError('Hidden path in backup.')
                target=(root/item.filename).resolve()
                if not target.is_relative_to(root):raise ValueError('Backup path escapes data volume.')
                destinations.append((item,target))
            for item,target in destinations:
                if item.filename=='BACKUP.json':continue
                if item.is_dir():target.mkdir(parents=True,exist_ok=True);continue
                target.parent.mkdir(parents=True,exist_ok=True)
                with archive.open(item) as value,target.open('xb') as output:shutil.copyfileobj(value,output,1024*1024)
        for path in root.rglob('*.sqlite3'):
            with closing(sqlite3.connect('file:'+path.as_posix()+'?mode=ro',uri=True)) as db:
                if db.execute('PRAGMA quick_check').fetchone()[0]!='ok':raise ValueError('Restored database failed integrity check.')
    finally:incoming.unlink(missing_ok=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--restore',action='store_true');args=parser.parse_args()
    root=os.getenv('MIDAD_DATA_DIR','/data')
    if args.restore:restore(root,sys.stdin.buffer)
    else:backup(root,sys.stdout.buffer)
    print('Midad restore complete.' if args.restore else 'Midad backup complete.',file=sys.stderr)
