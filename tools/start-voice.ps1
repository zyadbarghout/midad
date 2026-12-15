param([int]$Port=8000)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$voicePython=Join-Path $projectRoot '.venv-voice\Scripts\python.exe'
if (!(Test-Path -LiteralPath $voicePython)) { throw 'Run powershell -ExecutionPolicy Bypass -File tools\setup-voice.ps1 first.' }
try {
    $health=Invoke-RestMethod -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 2
    if ($health.model -eq 'mohammedaly22/VoiceTut-TTS') { Write-Host "VoiceTut is running at http://127.0.0.1:$Port"; exit 0 }
    throw "Port $Port belongs to another service."
} catch [System.Net.WebException] { }
New-Item -ItemType Directory -Path (Join-Path $projectRoot '.tools') -Force | Out-Null
$voiceProcess=Start-Process -FilePath $voicePython -ArgumentList '-m','uvicorn','voice_service.app:app','--host','127.0.0.1','--port',"$Port" -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $projectRoot '.tools\voice.log') -RedirectStandardError (Join-Path $projectRoot '.tools\voice-error.log')
for ($attempt=0;$attempt -lt 60;$attempt++) {
    if ($voiceProcess.HasExited) { throw 'Voice service stopped. See .tools\voice-error.log.' }
    try { $health=Invoke-RestMethod -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 1; if ($health.model -eq 'mohammedaly22/VoiceTut-TTS') { Write-Host "VoiceTut service ready at http://127.0.0.1:$Port (process $($voiceProcess.Id))."; exit 0 } } catch { }
    Start-Sleep -Milliseconds 300
}
throw 'Voice service did not become ready. See .tools\voice-error.log.'
