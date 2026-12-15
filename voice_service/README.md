# Midad document, OCR and study service

FastAPI serves account-local libraries, extraction jobs, corrections, OCR, book answers, quizzes and speech. See the current [runtime guide](../README.md) and [pipeline audit](../SERVICE_AUDIT.md) for required files, CUDA OCR, local Gemma setup and validation. `app.py` is the service entry point.

The service supports real VoiceTut inference through the author's hosted Hugging Face Space or an installed local model. See [VOICE_INTEGRATION.md](../VOICE_INTEGRATION.md) for setup, privacy, model provenance, limits and tests.

On Windows, `tools/setup-voice.ps1` installs the small hosted bridge. `Start-VoiceTut.cmd` starts it at http://127.0.0.1:8000. Add `-LocalModel` or `-CpuOnly` to setup for local model dependencies. `Start-Midad.cmd` starts an installed speech service automatically.

The hosted option sends the requested text to the author's Space and is subject to Hugging Face GPU/run limits. The local option keeps inference on this computer after weights are downloaded. Generated files are cached under `.tools/voice-cache`, separately from browser data.

`GET /health`, `GET /v1/tts/voices`, and `POST /v1/tts/synthesize` are implemented. Use `provider: voicetut`, `backend: space` or `local`, a built-in `speaker`, and `text`. The response is real WAV audio, or an explicit error. Habibi/ArTST remain optional trusted-script integrations.

Do not expose this loopback development service publicly without account authentication and resource limits.
