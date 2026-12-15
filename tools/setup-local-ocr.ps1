param([switch]$Gpu)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
$ocrPython=Join-Path $projectRoot '.venv-voice\Scripts\python.exe'
if (!(Test-Path -LiteralPath $ocrPython)) { throw 'Run tools/setup-documents.ps1 first.' }
if ($Gpu) {
    & $ocrPython -m pip install torch==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cu126
    if ($LASTEXITCODE -ne 0) { throw 'CUDA PyTorch installation failed.' }
}
& $ocrPython -m pip install -r voice_service/requirements-cpu-ocr.txt
if ($LASTEXITCODE -ne 0) { throw 'Local OCR dependencies could not be installed.' }
& $ocrPython tools/setup_local_ocr.py
if ($LASTEXITCODE -ne 0) { throw 'OCR model setup failed. Re-run to resume.' }
Write-Host 'Local OCR models are ready. EasyOCR uses CUDA automatically when CUDA PyTorch is installed. Restart Midad to expose the new choices.'
