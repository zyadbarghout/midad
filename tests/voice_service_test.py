"""Contract/cache checks use deterministic backend doubles; inference is tested separately."""
import io
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from voice_service.app import app
from voice_service.voicetut_backend import VoiceTutBackend, HostedVoiceTutBackend


def wav():
    data=io.BytesIO()
    with wave.open(data,'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(24000);f.writeframes(b'\0\0'*2400)
    return data.getvalue()


class VoiceTests(unittest.TestCase):
    def test_api_validation_and_model_headers(self):
        client=TestClient(app)
        with patch('voice_service.app.hosted_voicetut.synthesize',return_value=wav()) as generate:
            response=client.post('/v1/tts/synthesize',json={'provider':'voicetut','text':'الكلام','speaker':'Mohammed','backend':'space'})
            self.assertEqual(response.status_code,200)
            self.assertEqual(response.headers['x-speech-model'],'mohammedaly22/VoiceTut-TTS')
            self.assertEqual(response.content[:4],b'RIFF')
            generate.assert_called_once_with('الكلام','Mohammed','ar')
        self.assertEqual(client.post('/v1/tts/synthesize',json={'provider':'voicetut','text':'','backend':'space'}).status_code,422)
        self.assertEqual(client.post('/v1/tts/synthesize',json={'provider':'voicetut','text':'abc','backend':'other'}).status_code,422)
        with patch('voice_service.app.voicetut.synthesize',return_value=wav()) as local:
            self.assertEqual(client.post('/v1/tts/synthesize',json={'provider':'voicetut','text':'الكلام'}).status_code,200)
            local.assert_called_once_with('الكلام','Mohammed','ar')

    def test_missing_local_models_and_hosted_quota_report_real_errors(self):
        client=TestClient(app)
        with patch('voice_service.app.voicetut.synthesize',side_effect=ImportError('not installed')):
            r=client.post('/v1/tts/synthesize',json={'provider':'voicetut','text':'abc','backend':'local'})
            self.assertEqual(r.status_code,503);self.assertIn('Local model',r.json()['detail'])
        with patch('voice_service.app.hosted_voicetut.synthesize',side_effect=RuntimeError('GPU quota exhausted')):
            r=client.post('/v1/tts/synthesize',json={'provider':'voicetut','text':'abc','backend':'space'})
            self.assertEqual(r.status_code,503);self.assertEqual(r.json()['detail'],'GPU quota exhausted')

    def test_hosted_validation_and_mock_inference_are_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            backend=HostedVoiceTutBackend(folder)
            with self.assertRaises(ValueError):backend.synthesize('abc','not-a-voice')
            with self.assertRaises(ValueError):backend.synthesize('x'*3001,'Ahmed')
            with patch('voice_service.voicetut_backend.space_call',return_value=[{'mock':True}]):
                with self.assertRaisesRegex(RuntimeError,'real VoiceTut'):backend.synthesize('abc','Ahmed')

    def test_local_engine_receives_exact_text_and_cache_does_not_regenerate(self):
        class Engine:
            def __init__(self):self.calls=[]
            def synthesize(self,text,**kwargs):
                self.calls.append((text,kwargs));Path(kwargs['output']).write_bytes(wav())
        with tempfile.TemporaryDirectory() as folder:
            backend=VoiceTutBackend(folder);backend.engine=Engine()
            first=backend.synthesize('  الكلام ١٢٣  ','Mohammed')
            second=backend.synthesize('الكلام ١٢٣','Mohammed')
            self.assertEqual(first,second);self.assertEqual(len(backend.engine.calls),1)
            text,options=backend.engine.calls[0]
            self.assertEqual(text,'الكلام ١٢٣');self.assertIs(options['normalize'],False)
            backend.synthesize('الكلام ١٢٣','Ahmed')
            self.assertEqual(len(backend.engine.calls),2)


if __name__=='__main__':unittest.main()
