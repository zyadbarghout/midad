"""Local accounts, separate document stores and revision-checked study snapshots."""
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sqlite3
import threading
import time
from contextlib import contextmanager

from fastapi import APIRouter,HTTPException,Request,Response
from pydantic import BaseModel,Field
from .account_context import current_account
from .documents import base_store,account_store
from . import deployment

router=APIRouter(prefix='/api/account',tags=['accounts'])
COOKIE='midad_session'
_lock=threading.RLock()
_failures={}

@contextmanager
def db():
    connection=sqlite3.connect(base_store.root/'accounts.sqlite3',timeout=30)
    connection.row_factory=sqlite3.Row
    try:
        with connection:
            connection.executescript('''
          CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password TEXT NOT NULL,salt TEXT NOT NULL,created_at REAL NOT NULL);
          CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires REAL NOT NULL);
          CREATE TABLE IF NOT EXISTS study(user_id TEXT PRIMARY KEY,body TEXT,revision INTEGER NOT NULL DEFAULT 0,updated_at REAL);
          CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
            ''')
            yield connection
    finally:connection.close()

def public_user(row):return {k:row[k] for k in ['id','username','name']}

def session_user(request):
    token=request.cookies.get(COOKIE,'')
    if not token:return None
    digest=hashlib.sha256(token.encode()).hexdigest()
    with db() as connection:
        row=connection.execute('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires>?',(digest,time.time())).fetchone()
    return public_user(row) if row else None

def enabled():
    with db() as connection:return bool(connection.execute('SELECT 1 FROM users LIMIT 1').fetchone())

def require_account():
    user=current_account.get()
    if not user:raise HTTPException(401,'Sign in to your Midad account first.')
    return user

def password_hash(password,salt):
    return hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=16384,r=8,p=1,dklen=64).hex()

def issue_session(response,user,request):
    token=secrets.token_urlsafe(48)
    with db() as connection:
        connection.execute('DELETE FROM sessions WHERE expires<?',(time.time(),))
        connection.execute('INSERT INTO sessions VALUES(?,?,?)',(hashlib.sha256(token.encode()).hexdigest(),user['id'],time.time()+30*86400))
    response.set_cookie(COOKIE,token,max_age=30*86400,httponly=True,samesite='strict',secure=deployment.SERVER_MODE or request.url.scheme=='https',path='/')

class Credentials(BaseModel):
    username:str=Field(min_length=3,max_length=40)
    password:str=Field(min_length=10,max_length=200)

class Registration(Credentials):
    name:str=Field(min_length=1,max_length=80)
    include_existing:bool=False
    invite_code:str=Field(default='',max_length=256)

@router.get('/session')
def session():return {'user':current_account.get(),'enabled':deployment.SERVER_MODE or enabled(),'scope':'hosted-service' if deployment.SERVER_MODE else 'local-service','registration':'invite' if deployment.SERVER_MODE else 'open','default_speech_backend':'device' if deployment.SERVER_MODE else 'local'}

@router.post('/register')
def register(body:Registration,response:Response,request:Request):
    if deployment.SERVER_MODE:
        if not deployment.SIGNUP_CODE or not hmac.compare_digest(body.invite_code.encode(),deployment.SIGNUP_CODE.encode()):
            raise HTTPException(403,'Enter a valid invitation code to create an account.')
        if body.include_existing: raise HTTPException(400,'Hosted accounts start with a private empty library.')
    username=body.username.strip().lower()
    if not re.fullmatch(r'[a-z0-9][a-z0-9_.-]{2,39}',username):raise HTTPException(400,'Use 3–40 letters, numbers, dots, underscores or hyphens for the username.')
    if not body.name.strip():raise HTTPException(400,'Enter your name.')
    user={'id':secrets.token_hex(16),'username':username,'name':body.name.strip()}
    salt=secrets.token_hex(24);hashed=password_hash(body.password,salt)
    with _lock:
        with db() as connection:
            if connection.execute('SELECT 1 FROM users WHERE username=?',(username,)).fetchone():raise HTTPException(409,'That username is already in use.')
            if body.include_existing and connection.execute('SELECT 1 FROM users LIMIT 1').fetchone():raise HTTPException(409,'Only the first account can copy the original shared library. Add books from Discover instead.')
            # Keep the original library intact. Copy a consistent database snapshot and exact PDFs.
            if body.include_existing:
                target=base_store.root/'accounts'/user['id'];target.mkdir(parents=True,exist_ok=True);(target/'originals').mkdir(exist_ok=True)
                try:
                    with base_store.lock,base_store.db() as source:
                        with sqlite3.connect(target/'library.sqlite3') as snapshot:source.backup(snapshot)
                        for row in source.execute('SELECT id FROM documents'):
                            shutil.copyfile(base_store.path(row['id']),target/'originals'/(row['id']+'.pdf'))
                except Exception:
                    # The account isn't created unless its library copy succeeds.
                    raise HTTPException(503,'The existing library could not be copied. Your original is unchanged; retry.')
                connection.execute("INSERT INTO settings VALUES('legacy_claimed',?)",(user['id'],))
            connection.execute('INSERT INTO users VALUES(?,?,?,?,?,?)',(user['id'],username,user['name'],hashed,salt,time.time()))
            connection.execute('INSERT INTO study(user_id) VALUES(?)',(user['id'],))
    issue_session(response,user,request)
    return {'user':user,'enabled':True,'copied_existing':body.include_existing}

@router.post('/login')
def login(body:Credentials,response:Response,request:Request):
    username=body.username.strip().lower();key=(request.client.host if request.client else '',username);now=time.time()
    with _lock:
        attempts=[t for t in _failures.get(key,[]) if t>now-300]
        if len(attempts)>=8:raise HTTPException(429,'Too many sign-in attempts. Try again in five minutes.')
    with db() as connection:row=connection.execute('SELECT * FROM users WHERE username=?',(username,)).fetchone()
    actual=password_hash(body.password,row['salt'] if row else '00'*24)
    if not row or not hmac.compare_digest(actual,row['password']):
        with _lock:_failures[key]=attempts+[now]
        raise HTTPException(401,'Username or password is incorrect.')
    with _lock:_failures.pop(key,None)
    user=public_user(row);issue_session(response,user,request);return {'user':user,'enabled':True}

@router.post('/logout')
def logout(request:Request,response:Response):
    digest=hashlib.sha256(request.cookies.get(COOKIE,'').encode()).hexdigest()
    with db() as connection:connection.execute('DELETE FROM sessions WHERE token=?',(digest,))
    response.delete_cookie(COOKIE,path='/');return {'ok':True}

@router.get('/study')
def study():
    user=require_account()
    with db() as connection:row=connection.execute('SELECT * FROM study WHERE user_id=?',(user['id'],)).fetchone()
    return {'state':json.loads(row['body']) if row and row['body'] else None,'revision':row['revision'] if row else 0}

class StudySnapshot(BaseModel):
    revision:int=Field(ge=0)
    state:dict

@router.put('/study')
def save_study(body:StudySnapshot):
    user=require_account();state=body.state
    if not isinstance(state.get('notes'),list) or not isinstance(state.get('reads'),dict) or not isinstance(state.get('settings'),dict) or state.get('schemaVersion')!=3:
        raise HTTPException(400,'Invalid study snapshot.')
    encoded=json.dumps(state,ensure_ascii=False)
    if len(encoded.encode())>15*1024*1024:raise HTTPException(413,'Study backup exceeds 15 MB.')
    with db() as connection:
        result=connection.execute('UPDATE study SET body=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=?',(encoded,time.time(),user['id'],body.revision))
        if not result.rowcount:raise HTTPException(409,'Study data changed in another tab or device. Choose which copy to keep in My account.')
    return {'revision':body.revision+1}
