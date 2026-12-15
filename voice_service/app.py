"""Account-scoped document service and opt-in inference bridge.

Drivers must be explicitly configured, trusted Python scripts that accept:
    --text-file <path> --output-file <path>
and write a WAV file. See VOICE_INTEGRATION.md.
"""
from __future__ import annotations

import asyncio
import os
import subprocess
import sys
import tempfile
import importlib.util
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field
from typing import Literal
from voice_service.voicetut_backend import VoiceTutBackend, HostedVoiceTutBackend, MODEL_ID, VOICES
from voice_service.documents import router as documents_router
from voice_service.catalog import router as catalog_router
from voice_service.accounts import router as account_router,session_user,enabled as accounts_enabled
from voice_service.account_context import current_account
from voice_service.study_ai import router as study_ai_router
from voice_service.study_corpus import router as study_corpus_router
from voice_service import deployment
from urllib.parse import urlparse

voicetut = VoiceTutBackend()
hosted_voicetut = HostedVoiceTutBackend()

@asynccontextmanager
async def lifespan(app):
    deployment.validate()
    from voice_service.documents import resume_pending_extractions,stop_extractions_for_restart
    await asyncio.to_thread(resume_pending_extractions)
    yield
    await asyncio.to_thread(stop_extractions_for_restart)

app = FastAPI(title="Midad document and VoiceTut service", version="0.10.0",lifespan=lifespan,docs_url=None if deployment.SERVER_MODE else '/docs',redoc_url=None if deployment.SERVER_MODE else '/redoc',openapi_url=None if deployment.SERVER_MODE else '/openapi.json')
origins = [deployment.PUBLIC_ORIGIN] if deployment.SERVER_MODE else [x.strip() for x in os.getenv("MIDAD_ALLOWED_ORIGINS", "http://localhost:4173,http://127.0.0.1:4173").split(",") if x.strip()]
if deployment.SERVER_MODE:
    app.add_middleware(TrustedHostMiddleware,allowed_hosts=[urlparse(deployment.PUBLIC_ORIGIN).hostname or 'invalid','localhost','127.0.0.1'])
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["POST", "GET", "PUT", "PATCH", "DELETE"], allow_headers=["Content-Type","X-Midad-Account"], allow_credentials=True)
app.include_router(documents_router)
app.include_router(catalog_router)
app.include_router(account_router)
app.include_router(study_ai_router)
app.include_router(study_corpus_router)

@app.middleware('http')
async def private_library_origin(request: Request, call_next):
    origin = request.headers.get('origin')
    if request.method in {'POST','PUT','PATCH','DELETE'} and origin and origin not in origins:
        return Response('This local service only accepts changes from Midad.', status_code=403)
    user=await asyncio.to_thread(session_user,request)
    expected=request.headers.get('x-midad-account') or request.query_params.get('account')
    if expected and expected!=(user['id'] if user else 'guest'):
        return Response('{"detail":"The active account changed. Sign in again or reload Midad."}',status_code=409,media_type='application/json')
    path=request.url.path
    private=path.startswith(('/api/documents','/api/library')) or path=='/api/catalog/import'
    if deployment.SERVER_MODE:
        public={'/api/account/session','/api/account/register','/api/account/login','/api/account/logout'}
        private=path.startswith(('/api/','/v1/')) and path not in public or path=='/health'
        # Offline installation fetches hundreds of public shell assets. Apply
        # account/API limits without charging those files to the API budget.
        if path.startswith(('/api/','/v1/')) or path=='/health':
            identity=user['id'] if user else request.client.host if request.client else 'unknown'
            bucket,limit,seconds=('requests',180,60)
            if path in {'/api/account/login','/api/account/register'} and request.method=='POST': bucket,limit,seconds='sign-in',12,300
            elif request.method=='POST' and ('synthesize' in path or path.endswith('/prepare') or '/ai/' in path): bucket,limit='inference',6
            elif path=='/api/documents' and request.method=='POST': bucket,limit,seconds='uploads',20,3600
            if not deployment.limiter.allow(bucket,identity,limit,seconds):
                return Response('{"detail":"Too many requests. Wait before trying again."}',status_code=429,media_type='application/json',headers={'Retry-After':str(seconds)})
    if private and not user and (deployment.SERVER_MODE or await asyncio.to_thread(accounts_enabled)):
        return Response('{"detail":"Sign in to access your library."}',status_code=401,media_type='application/json')
    token=current_account.set(user)
    try:
        response=await call_next(request)
        if request.url.path.startswith(('/api/account/','/api/documents','/api/library')):
            response.headers['Cache-Control']='no-store'
        return response
    finally:current_account.reset(token)

class SpeechRequest(BaseModel):
    provider: str
    text: str = Field(min_length=1, max_length=4000)
    speaker: str = Field(default="Mohammed", max_length=40)
    backend: Literal['space','local'] = 'local'
    lesson_id: str = Field(default="", max_length=128)
    language: str = "ar"
    style: str = "msa"

@app.get('/healthz')
def readiness(): return {'ok':True,'version':'0.10.0'}

@app.get('/api/speech/health')
@app.get("/health")
def health():
    available=importlib.util.find_spec('voicetut_tts') is not None and importlib.util.find_spec('omnivoice') is not None
    from .vision_ocr import available as ocr_available, vision_ocr, fast_vision_ocr, MODEL_ID as OCR_MODEL
    from . import cpu_ocr
    return {"ok": True, "version":"0.10.0", "model": MODEL_ID, "voicetut_available": True, "default_backend":"local", "local_available":available, "loaded": voicetut.engine is not None, "device": voicetut.device, "ocr_model":OCR_MODEL,"vision_ocr_available":ocr_available(),"ocr_loaded":vision_ocr.model is not None or fast_vision_ocr.model is not None or "easyocr-gpu" in cpu_ocr._engines,"ocr_fast_loaded":"easyocr-gpu" in cpu_ocr._engines,"ocr_fast_engine":cpu_ocr.automatic_engine(),"ocr_compute":"merged-bf16" if vision_ocr.merged else "nf4","configured_providers": ["voicetut"]+[key for key in ("habibi", "artst") if os.getenv(f"MIDAD_{key.upper()}_DRIVER")]}

@app.get('/api/speech/v1/tts/voices')
@app.get('/v1/tts/voices')
def voices():
    return {'model': MODEL_ID, 'voices': list(VOICES)}

async def _run_driver(driver: Path, text: str) -> bytes:
    def run():
        with tempfile.TemporaryDirectory(prefix="midad-tts-") as directory:
            text_file = Path(directory) / "text.txt"
            output_file = Path(directory) / "spoken.wav"
            text_file.write_text(text, encoding="utf-8")
            result = subprocess.run([sys.executable, str(driver), "--text-file", str(text_file), "--output-file", str(output_file)], check=False, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180)
            if result.returncode != 0 or not output_file.is_file():
                raise RuntimeError("Speech driver failed or did not produce a WAV file")
            audio = output_file.read_bytes()
            if len(audio) < 44 or audio[:4] != b"RIFF" or audio[8:12] != b"WAVE":
                raise RuntimeError("Speech driver output is not a WAV file")
            if len(audio) > 16_000_000:
                raise RuntimeError("Generated WAV exceeds development size limit")
            return audio
    return await asyncio.to_thread(run)

@app.post('/api/speech/v1/tts/synthesize')
@app.post("/v1/tts/synthesize")
async def synthesize(body: SpeechRequest):
    if body.provider == 'voicetut':
        if body.language not in {'ar','arz','en'}:
            raise HTTPException(400, 'VoiceTut supports Arabic and English.')
        try:
            backend=hosted_voicetut if body.backend=='space' else voicetut
            audio = await asyncio.to_thread(backend.synthesize, body.text, body.speaker, body.language)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        except ImportError as exc:
            raise HTTPException(503, 'Neural narration is not installed on this server. Choose Device voice or hosted VoiceTut.' if deployment.SERVER_MODE else 'Local model dependencies are missing. Run tools/setup-voice.ps1 -LocalModel, or choose hosted VoiceTut.') from exc
        except RuntimeError as exc:
            raise HTTPException(503, str(exc)) from exc
        except Exception as exc:
            logging.exception('VoiceTut generation failed')
            raise HTTPException(503, 'VoiceTut could not load or synthesize. Check .tools/voice-error.log. Hosted inference requires internet; local inference needs downloaded model weights.') from exc
        return Response(content=audio, media_type='audio/wav', headers={'Cache-Control':'no-store','X-Speech-Model':MODEL_ID})
    if body.provider not in {"habibi", "artst"}:
        raise HTTPException(400, "Select habibi or artst")
    if body.language != "ar":
        raise HTTPException(400, "This endpoint currently supports only Arabic")
    target = os.getenv(f"MIDAD_{body.provider.upper()}_DRIVER", "")
    if not target or not Path(target).is_file():
        raise HTTPException(503, f"{body.provider} driver is not configured. See VOICE_INTEGRATION.md")
    try:
        audio = await _run_driver(Path(target).resolve(), body.text)
    except (RuntimeError, subprocess.TimeoutExpired) as exc:
        raise HTTPException(502, "Synthesis unavailable; review server logs and driver configuration") from exc
    return Response(content=audio, media_type="audio/wav", headers={"Cache-Control": "no-store"})

# The hosted deployment serves the same web source and APIs on one HTTPS origin.
reading_room=Path(__file__).resolve().parents[1]/'reading-room'
if reading_room.is_dir():
    app.mount('/reading-room',StaticFiles(directory=reading_room,html=True),name='reading-room')
app.mount('/', StaticFiles(directory=Path(__file__).resolve().parents[1] / 'www', html=True), name='web')
