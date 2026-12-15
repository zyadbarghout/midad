"""Persistent VoiceTut engine with an exact-text, voice-specific WAV cache."""
from __future__ import annotations

import hashlib
import os
import threading
import json
import urllib.request
import urllib.parse
from pathlib import Path
from .gpu_resources import model_memory

MODEL_ID = 'mohammedaly22/VoiceTut-TTS'
VOICES = ('Mohammed', 'Ahmed', 'Ali', 'Hassan', 'Karim', 'Mahmoud', 'Mostafa', 'Ramy', 'Shaker', 'Tareq', 'Yehia', 'Youssef', 'Hadeer', 'Hanan', 'Mariam', 'Rana', 'Sarah', 'Yasmin', 'Yara')
SPACE_URL = 'https://mohammedaly22-voicetut-tts.hf.space'


def space_call(endpoint, data):
    headers={'Content-Type':'application/json'}
    if os.getenv('HF_TOKEN'):
        headers['Authorization']='Bearer '+os.environ['HF_TOKEN']
    request = urllib.request.Request(SPACE_URL+'/gradio_api/call/'+endpoint, data=json.dumps({'data':data}).encode('utf-8'), headers=headers)
    with urllib.request.urlopen(request, timeout=30) as response:
        event_id = json.load(response)['event_id']
    event_type = None
    stream=urllib.request.Request(SPACE_URL+'/gradio_api/call/'+endpoint+'/'+event_id,headers=headers)
    with urllib.request.urlopen(stream, timeout=180) as response:
        for line in response:
            line = line.decode('utf-8').strip()
            if line.startswith('event: '):
                event_type = line[7:]
            elif line.startswith('data: '):
                payload = json.loads(line[6:])
                if event_type == 'complete':
                    return payload
                if event_type == 'error':
                    raise RuntimeError('The hosted VoiceTut Space is busy or its GPU quota is exhausted. Try again later or choose local inference.')
    raise RuntimeError('The VoiceTut Space ended without audio. Please retry.')


class HostedVoiceTutBackend:
    def __init__(self, cache_dir=None):
        self.cache_dir = Path(cache_dir or os.getenv('MIDAD_VOICE_CACHE') or Path(__file__).resolve().parents[1] / '.tools' / 'voice-cache')
        self.lock = threading.Lock()
        self.info = None

    def synthesize(self, text, speaker, language='ar'):
        if speaker not in VOICES or not text.strip() or len(text)>3000:
            raise ValueError('Hosted VoiceTut accepts a built-in voice and 1–3,000 characters.')
        key=hashlib.sha256(('hosted-voicetut-exact-text\0'+language+'\0'+speaker+'\0'+text).encode()).hexdigest()
        with self.lock:
            self.cache_dir.mkdir(parents=True,exist_ok=True)
            path=self.cache_dir/(key+'.wav')
            if path.exists():
                return path.read_bytes()
            if self.info is None:
                self.info=space_call('info',[])[0]
            if self.info.get('mock') is not False:
                raise RuntimeError('The hosted Space is not running real VoiceTut inference.')
            result=space_call('synthesize',[text,'en' if language=='en' else 'arz','builtin',speaker,None,'',32,2.0,1.0,False])
            url=result[0]['url']
            # Download only from the known model author's Space.
            if urllib.parse.urlparse(url).netloc != urllib.parse.urlparse(SPACE_URL).netloc:
                raise RuntimeError('VoiceTut returned an unexpected audio host.')
            with urllib.request.urlopen(url,timeout=60) as response:
                audio=response.read(32_000_001)
            if len(audio)<44 or len(audio)>32_000_000 or audio[:4]!=b'RIFF' or audio[8:12]!=b'WAVE':
                raise RuntimeError('VoiceTut returned an invalid WAV file.')
            pending=path.with_suffix('.pending.wav')
            pending.write_bytes(audio);pending.replace(path)
            return audio


class VoiceTutBackend:
    def __init__(self, cache_dir=None):
        self.engine = None
        self.lock = threading.Lock()
        self.device = None
        self.cache_dir = Path(cache_dir or os.getenv('MIDAD_VOICE_CACHE') or Path(__file__).resolve().parents[1] / '.tools' / 'voice-cache')

    def unload(self):
        self.engine = None
        self.device = None

    def synthesize(self, text: str, speaker: str, language='ar') -> bytes:
        if speaker not in VOICES:
            raise ValueError('Choose a built-in VoiceTut voice.')
        text = text.strip()
        if not text or len(text) > 4000:
            raise ValueError('Enter between 1 and 4,000 characters.')
        bundled=Path(__file__).resolve().parents[1]/'.tools'/'models'/'VoiceTut-TTS'
        if not os.getenv('MIDAD_VOICETUT_MODEL') and bundled.exists() and not (bundled/'.ready.json').exists():
            raise RuntimeError('The local VoiceTut model download is not complete yet. Please wait before generating.')
        model_path = os.getenv('MIDAD_VOICETUT_MODEL') or (str(bundled) if (bundled/'.ready.json').exists() else MODEL_ID)
        revision=(bundled/'.ready.json').read_text() if model_path==str(bundled) and (bundled/'.ready.json').exists() else model_path
        identity = '\0'.join(('voicetut-v2-exact-text', model_path, revision, language, speaker, text))
        key = hashlib.sha256(identity.encode('utf-8')).hexdigest()
        with self.lock:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
            path = self.cache_dir / (key + '.wav')
            if path.exists():
                return path.read_bytes()
            with model_memory.use(self, self.unload):
                if self.engine is None:
                    import torch
                    from voicetut_tts import VoiceTutTTS
                    self.device = os.getenv('MIDAD_VOICETUT_DEVICE') or ('cuda' if torch.cuda.is_available() else 'cpu')
                    self.engine = VoiceTutTTS.from_pretrained(model_path, device=self.device, dtype='float16' if self.device.startswith('cuda') else 'float32')
                pending = path.with_suffix('.pending.wav')
                try:
                    # Egyptian normalization rewrites numbers; leave the user's text intact.
                    self.engine.synthesize(text, speaker=speaker, language=language, normalize=False, num_step=32, output=str(pending))
                    audio = pending.read_bytes()
                    if len(audio) < 44 or audio[:4] != b'RIFF' or audio[8:12] != b'WAVE':
                        raise RuntimeError('VoiceTut did not produce a WAV file.')
                    pending.replace(path)
                    return audio
                finally:
                    pending.unlink(missing_ok=True)
