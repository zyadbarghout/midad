param([switch]$LocalModel,[switch]$CpuOnly)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$voicePython=Join-Path $projectRoot '.venv-voice\Scripts\python.exe'
if (!(Test-Path -LiteralPath $voicePython)) { py -3.12 -m venv .venv-voice; if ($LASTEXITCODE -ne 0) { throw 'Python 3.12 is required for this setup script.' } }
& $voicePython -m pip install --upgrade pip
& $voicePython -m pip install -r voice_service/requirements.txt httpx
if ($LASTEXITCODE -ne 0) { throw 'Speech service installation failed.' }
if (!$LocalModel -and !$CpuOnly) { Write-Host 'VoiceTut hosted service installed. Start-VoiceTut.cmd starts it. For local inference, rerun with -LocalModel (large downloads).'; exit 0 }
$torchIndex=if ($CpuOnly) { 'https://download.pytorch.org/whl/cpu' } else { 'https://download.pytorch.org/whl/cu126' }
& $voicePython -m pip install --index-url $torchIndex torch==2.8.0 torchaudio==2.8.0
if ($LASTEXITCODE -ne 0) { throw 'PyTorch installation failed.' }
& $voicePython -m pip install 'omnivoice @ https://github.com/k2-fsa/OmniVoice/archive/08be0b4ccbac3e13e374e86fbfead4b4cac343e2.zip' -r voice_service/requirements-voicetut.txt -c voice_service/constraints-local.txt
if ($LASTEXITCODE -ne 0) { throw 'VoiceTut installation failed.' }
& $voicePython -c "import torch; from voicetut_tts import VoiceTutTTS; print('VoiceTut installed. GPU:', torch.cuda.is_available())"
if ($LASTEXITCODE -ne 0) { throw 'VoiceTut import check failed.' }
& $voicePython -m voice_service.download_model
if ($LASTEXITCODE -ne 0) { throw 'Model download did not complete. Run setup again to resume.' }
Write-Host 'Setup complete. Start-VoiceTut.cmd starts the service with the model installed.'
