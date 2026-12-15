$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$documentPython=Join-Path $projectRoot '.venv-voice\Scripts\python.exe'
if (!(Test-Path -LiteralPath $documentPython)) { py -3.12 -m venv .venv-voice; if ($LASTEXITCODE -ne 0) { throw 'Install Python 3.12 first.' } }
& $documentPython -m pip install -r voice_service/requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Document dependencies could not be installed.' }
& $documentPython tools/setup_documents.py
if ($LASTEXITCODE -ne 0) { throw 'OCR setup failed. Re-run to resume downloads.' }
Write-Host 'PDF extraction and fast Tesseract OCR are ready. For high-accuracy Arabic scans, also run tools/setup-ocr.ps1. Restart Start-VoiceTut.cmd if it was already running.'
