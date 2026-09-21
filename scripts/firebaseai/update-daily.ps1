# Regenera el snapshot del portal /firebaseai y deja traza en update.log.
# Uso manual:   powershell -ExecutionPolicy Bypass -File scripts/firebaseai/update-daily.ps1
# Uso diario:   se registra con install-daily-task.ps1
param(
  [int]$Files = 25
)

$ErrorActionPreference = 'Stop'
# El colector imprime en UTF-8; sin esto el log guardaria caracteres corruptos.
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }
$log = Join-Path $PSScriptRoot 'update.log'
$collector = Join-Path $PSScriptRoot 'collect.cjs'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$stamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  "=== $stamp FALLO: node no esta en PATH ===" | Add-Content -Path $log -Encoding UTF8
  exit 1
}

"=== $stamp inicio (files=$Files) ===" | Add-Content -Path $log -Encoding UTF8

Push-Location $root
try {
  $output = & node $collector "--files=$Files" 2>&1
  $code = $LASTEXITCODE
} finally {
  Pop-Location
}

$output | Out-String | Add-Content -Path $log -Encoding UTF8
"=== $stamp fin (exit $code) ===" | Add-Content -Path $log -Encoding UTF8

if ($code -ne 0) {
  Write-Error "El colector termino con codigo $code. Revisa $log"
  exit $code
}

Write-Output "Snapshot de /firebaseai actualizado. Log: $log"
