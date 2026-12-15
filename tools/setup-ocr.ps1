param([ValidateSet('qari','paddle')][string]$Model='qari')
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$ocrPython=Join-Path $projectRoot '.venv-voice\Scripts\python.exe'
if (!(Test-Path -LiteralPath $ocrPython)) { throw 'Run tools/setup-voice.ps1 -LocalModel first to install the local PyTorch environment.' }
$ocrTorchIndex=& $ocrPython -c "import torch; print('https://download.pytorch.org/whl/cu126' if torch.version.cuda else 'https://download.pytorch.org/whl/cpu')"
& $ocrPython -m pip install torchvision==0.23.0 --no-deps --index-url $ocrTorchIndex
if ($LASTEXITCODE -ne 0) { throw 'Matching torchvision could not be installed.' }
& $ocrPython -m pip install -r voice_service/requirements-ocr.txt
if ($LASTEXITCODE -ne 0) { throw 'Vision OCR dependencies could not be installed.' }
if ($Model -eq 'qari') {
    & $ocrPython tools/setup_ocr.py --model qari-base
    if ($LASTEXITCODE -ne 0) { throw 'Base model download failed. Run this script again to resume.' }
}
& $ocrPython tools/setup_ocr.py --model $Model
if ($LASTEXITCODE -ne 0) { throw 'Model download failed. Run this script again to resume.' }
Write-Host 'High-accuracy local Arabic OCR is ready. Restart Start-VoiceTut.cmd.'
