param([int]$Port = 4173, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$portableNode = Join-Path $projectRoot '.tools\node.exe'
$midadNode = if (Test-Path -LiteralPath $portableNode) { $portableNode } else { (Get-Command node -ErrorAction Stop).Source }
$url = "http://localhost:$Port/"
$healthUrl = "http://127.0.0.1:$Port/"
$servicePort = if ($env:MIDAD_SERVICE_PORT) { [int]$env:MIDAD_SERVICE_PORT } else { 8001 }
$env:MIDAD_SERVICE_PORT = "$servicePort"
function Test-Midad {
    try {
        $response = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 3
        return $response.Content.Contains('Midad') -and $response.Content.Contains('./app.js')
    } catch { return $false }
}
if (!(Test-Midad)) {
    $probe = [System.Net.Sockets.TcpClient]::new()
    try { $probe.Connect('localhost', $Port); throw "Port $Port is used by another application. Run tools\start.ps1 -Port 4174." }
    catch [System.Net.Sockets.SocketException] { }
    finally { $probe.Dispose() }
    $logDirectory = Join-Path $projectRoot '.tools'
    New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
    & $midadNode (Join-Path $PSScriptRoot 'build-beta.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'The app build failed.' }
    $env:PORT = "$Port"
    $serverProcess = Start-Process -FilePath $midadNode -ArgumentList ('"' + (Join-Path $PSScriptRoot 'serve.mjs') + '"') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logDirectory 'server.log') -RedirectStandardError (Join-Path $logDirectory 'server-error.log')
    $ready = $false
    for ($attempt = 0; $attempt -lt 25; $attempt++) {
        if (Test-Midad) { $ready = $true; break }
        if ($serverProcess.HasExited) { throw 'The server stopped. See .tools\server-error.log.' }
        Start-Sleep -Milliseconds 200
    }
    if (!$ready) { throw 'The server did not become ready. See .tools\server-error.log.' }
    Write-Host "Midad server process: $($serverProcess.Id)"
    Write-Host "To stop it: Stop-Process -Id $($serverProcess.Id)"
}
Write-Host "Midad is ready at $url"
if (Test-Path -LiteralPath (Join-Path $projectRoot '.tools\ollama\ollama.exe')) {
    try { & (Join-Path $PSScriptRoot 'start-study-ai.ps1') } catch { Write-Host "Local study AI could not start: $($_.Exception.Message)" }
}
$voicePython=Join-Path $projectRoot '.venv-voice\Scripts\python.exe'
if (Test-Path -LiteralPath $voicePython) {
    & $voicePython -c "import importlib.util,sys; sys.exit(0 if all(importlib.util.find_spec(m) for m in ['fastapi','uvicorn']) else 1)"
    if ($LASTEXITCODE -eq 0) { try { & (Join-Path $PSScriptRoot 'start-voice.ps1') -Port $servicePort } catch { Write-Host "The reader is ready. Voice service could not start: $($_.Exception.Message)" } }
}
if (!$NoBrowser) { Start-Process $url }
