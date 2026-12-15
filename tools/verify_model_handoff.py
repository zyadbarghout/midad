"""Manual integration check on the bundled book: OCR -> real TTS -> OCR."""
import json
import time
import urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
URL='http://127.0.0.1:8000'


def request(path,data=None):
    req=urllib.request.Request(URL+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=300) as response:
        return response.read()


def read(path):
    return json.loads(request(path))


def ocr():
    request('/api/documents/ajurrumiyya-1866/process',{'page':15,'force_ocr':True,'engine':'vision'})
    deadline=time.monotonic()+300
    while time.monotonic()<deadline:
        time.sleep(1)
        if not read('/api/documents/ajurrumiyya-1866').get('job_active'):
            result=read('/api/documents/ajurrumiyya-1866/pages/15')
            assert not result['error'],result['error']
            assert result['engine']==read('/health')['ocr_model']
            return result
    raise RuntimeError('OCR did not finish in five minutes')


first=ocr();before=read('/health')
assert before['ocr_loaded'] and not before['loaded']
text='هذا اختبار القراءة بعد استخراج النص من صورة الصفحة. رقم الاختبار '+str(int(time.time()))
audio=request('/v1/tts/synthesize',{'provider':'voicetut','backend':'local','text':text,'speaker':'Yara','language':'ar'})
assert audio[:4]==b'RIFF' and audio[8:12]==b'WAVE'
(ROOT/'artifacts/ocr-voice-handoff-0.7.wav').write_bytes(audio)
after_voice=read('/health');assert after_voice['loaded'] and not after_voice['ocr_loaded']
second=ocr();after=read('/health');assert after['ocr_loaded'] and not after['loaded']
assert second['text']==first['text'],'Deterministic OCR should survive a model swap'
result={'passed':True,'ocr_engine':first['engine'],'first_seconds':first['processing_seconds'],'second_seconds':second['processing_seconds'],'wav_bytes':len(audio),'model_swaps':['ocr','voicetut','ocr']}
(ROOT/'artifacts/ocr-voice-handoff-0.7.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result),flush=True)
