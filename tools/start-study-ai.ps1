param([string]$Model=$env:MIDAD_AI_MODEL,[switch]$Pull)
$ErrorActionPreference='Stop'
if (!$Model) { $Model='qwen3:4b-instruct' }
$projectRoot=Split-Path -Parent $PSScriptRoot
$ollamaExe=Join-Path $projectRoot '.tools\ollama\ollama.exe'
if (!(Test-Path -LiteralPath $ollamaExe)) { throw 'Install Ollama, or run .venv-voice\Scripts\python.exe tools\setup_study_ai.py for the workspace-local runtime.' }
$env:OLLAMA_HOST='127.0.0.1:11434'
$env:OLLAMA_MODELS=Join-Path $projectRoot '.tools\models\Ollama'
$env:OLLAMA_KEEP_ALIVE='0'
$env:OLLAMA_NUM_PARALLEL='1'
$env:OLLAMA_MAX_LOADED_MODELS='1'
$env:OLLAMA_NO_CLOUD='1'
$ready=$false
try { $null=Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 2; $ready=$true } catch { }
if (!$ready) {
    $process=Start-Process -FilePath $ollamaExe -ArgumentList 'serve' -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $projectRoot '.tools\study-ai.log') -RedirectStandardError (Join-Path $projectRoot '.tools\study-ai-error.log')
    for ($attempt=0;$attempt -lt 40;$attempt++) {
        if ($process.HasExited) { throw 'Ollama stopped. Check .tools\study-ai-error.log.' }
        try { $null=Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 1; $ready=$true; break } catch { }
        Start-Sleep -Milliseconds 250
    }
    if (!$ready) { throw 'Ollama did not become ready. Check .tools\study-ai-error.log.' }
}
if ($Pull) { & $ollamaExe pull $Model; if ($LASTEXITCODE -ne 0) { throw 'The model download failed.' } }
Write-Host "Local study AI is running. Model: $Model"
