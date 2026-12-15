# VoiceTut-TTS integration · 0.4.0

Midad uses the official [mohammedaly22/VoiceTut-TTS model](https://huggingface.co/mohammedaly22/VoiceTut-TTS). Model/code are published under Apache-2.0. This model is trained primarily for Egyptian Arabic and code-switching; generated narration is labelled synthetic and is not a scholarly pronunciation certification.

## Verified in this workspace

Local CUDA inference is installed and running on the RTX 3060 Laptop GPU (6 GB). Both the model and audio-tokenizer downloads were verified against their recorded SHA-256 hashes. The tested checkpoint is `b36bdf4416864d84f47ca77ce3decf34f6ab16cc`; the tokenizer is `528e871c2a26c4f0f7773b9754e2e1acae20899d`.

A first local Arabic request generated a 24 kHz, 3.23-second WAV in 24.12 seconds including model load. A different built-in voice generated 3.76 seconds of audio in 3.58 seconds with the engine already loaded. These are two checks, not a general performance benchmark. Samples and provenance are in `artifacts/voicetut-local-sample.wav`, `artifacts/voicetut-local-sample.json`, and `artifacts/voicetut-ahmed.wav`.

All 29 Node tests, four Python service tests, the original browser smoke suite and the new book/real-VoiceTut browser suite pass. The new suite verifies real local audio playback/download, offline replay, scan/text highlights, page turning and highlight-linked note backup restoration. Python dependency checks pass too.

## Use it

1. Start the app with `Start-Midad.cmd`. If the speech environment is installed, this also starts the voice service.
2. Open a book or study excerpt. In **Listen to the text**, choose a built-in voice and generation location.
3. Select **Generate & play**. The player supports pause/seek; download the resulting WAV if desired. Successful clips are cached by text, voice and generation location for offline replay.
4. For a study excerpt, select Arabic words and choose **Listen to selection**, or play a saved text highlight. For a scan, paste/transcribe text into the narration box; a scan region contains pixels, not machine-readable Arabic.

## Hosted generation

The hosted option calls the [author's official Hugging Face Space](https://huggingface.co/spaces/mohammedaly22/VoiceTut-TTS) through the local Python service. The text you request is sent to that Space. It needs internet and available ZeroGPU quota. Anonymous runs are limited; availability and queue time are external dependencies. A hosted failure is shown explicitly, without substituting a device voice or a recording.

The hosted route was verified with a real generated WAV. Follow-up testing reached the anonymous ZeroGPU run limit. For more quota, an optional `HF_TOKEN` environment variable can authenticate service requests; never put it in frontend code or a backup. The hosted service currently advertises its model as v1; Midad does not claim that the Space serves the same revision as a locally installed model.

Fresh setup on Windows (Python 3.12):

```powershell
powershell -ExecutionPolicy Bypass -File tools/setup-voice.ps1
.\Start-VoiceTut.cmd
```

For a hosted-only installation, choose **Hugging Face · hosted VoiceTut** in the reader. Hosted mode installs only a small FastAPI/uvicorn environment; it needs no local model weights. On other systems, install `voice_service/requirements.txt` and run `python -m uvicorn voice_service.app:app --host 127.0.0.1 --port 8000` from the project root.

## Local generation

The local backend calls `VoiceTutTTS.from_pretrained` once and keeps the engine alive. It uses a serialized generation lock and a voice/text/model-specific disk cache. Text normalization is disabled so the Egyptian number/date normalizer does not rewrite the requested classical passage. Display text is never changed.

```powershell
# NVIDIA CUDA runtime; several GB of dependencies and model downloads
powershell -ExecutionPolicy Bypass -File tools/setup-voice.ps1 -LocalModel

# CPU runtime instead; slower generation
powershell -ExecutionPolicy Bypass -File tools/setup-voice.ps1 -CpuOnly
```

Then start/restart `Start-VoiceTut.cmd`. **Local VoiceTut model** is the app default. Setup pre-downloads the tested checkpoint, audio tokenizer and reference speakers before reporting success. This workspace is already prepared. A custom `MIDAD_VOICETUT_MODEL` may still need its own first-use download. `MIDAD_VOICETUT_MODEL` can point to a local model directory; `MIDAD_VOICETUT_DEVICE` can force `cpu` or `cuda`. A verified workspace snapshot under `.tools/models/VoiceTut-TTS` is detected automatically.

Pinned upstream inference code:

- VoiceTut: `44cba00cd3ddb04b5213353e19e960045e332da7`.
- OmniVoice: `08be0b4ccbac3e13e374e86fbfead4b4cac343e2`.
- Torch / torchaudio: 2.8.0. Setup selects CUDA 12.6 or CPU wheels.

## API and storage

Default endpoint: `http://127.0.0.1:8000`. Change it in Settings for another trusted deployment. GET `/health` reports service/local-runtime status; GET `/v1/tts/voices` lists built-in voices. POST `/v1/tts/synthesize` accepts:

```json
{"provider":"voicetut","backend":"space","speaker":"Mohammed","text":"إنما الأعمال بالنيات","language":"ar"}
```

Set `backend` to `local` for local inference. Replies contain raw `audio/wav` bytes and `X-Speech-Model`. Hosted requests accept up to 3,000 characters; local requests accept up to 4,000. Errors use a JSON `detail` string. Cached generated files live under `.tools/voice-cache`; browser cached copies share the offline media cache. Removing offline media in Settings removes browser clips too.

The Python service binds to loopback. Hosted inference has external quota/availability limits; local inference depends on installed models and compute. Public deployment still needs authentication, quotas and an operational queue. Habibi/ArTST legacy adapters remain available via explicit trusted driver paths; they are not used for VoiceTut.

## Checks

```powershell
.\.tools\node.exe --test tests/*.test.mjs
.\.venv-voice\Scripts\python.exe -m unittest discover -s tests -p voice_service_test.py
py -3.12 tests/browser_smoke.py
py -3.12 tests/book_voice_browser.py --backend local
```

The Python contract tests use backend doubles. The book/voice browser test requests real local synthesis by default. Use `--backend space` to test hosted generation; that can fail when external quota is exhausted. No reference voice upload or custom voice cloning is exposed in Midad.
