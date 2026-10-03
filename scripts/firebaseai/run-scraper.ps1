# Ejecuta el scraper de Minute una vez, escribiendo log.
# La ventana horaria (06:00-21:00 America/Caracas) la aplica install-hourly-task.ps1
# mediante el trigger de Windows; este script solo ejecuta una pasada.
$ErrorActionPreference = 'Stop'

$root = 'D:\crm byp solutions'
$scraper = Join-Path $root 'scripts\firebaseai\minute-scraper.cjs'
$logFile = Join-Path $root 'scripts\firebaseai\scraper.log'
$passFile = Join-Path $root 'scripts\firebaseai\.scraper-pass.txt'

if (-not (Test-Path $scraper)) { throw "No existe el scraper: $scraper" }
if (-not (Test-Path $passFile)) {
  throw "Falta $passFile. Crealo con el password de las cuentas de Minute (ver README)."
}

# El password se lee de un archivo local ignorado por git, no se hardcodea aqui.
$env:MINUTE_SCRAPER_PASS = (Get-Content $passFile -Raw).Trim()

Push-Location $root
try {
  # Salida en UTF-8 y en un log por fecha: Add-Content usa UTF-16 por defecto
  # en Windows PowerShell y dejaria el log ilegible al mezclarlo con node.
  $dayLog = Join-Path $root ('scripts\firebaseai\scraper-{0}.log' -f (Get-Date -Format 'yyyy-MM-dd'))
  & node $scraper 2>&1 | ForEach-Object {
    $s = [string]$_
    Write-Host $s
    [System.IO.File]::AppendAllText($dayLog, $s + [Environment]::NewLine, [System.Text.UTF8Encoding]::new($false))
  }
  $code = $LASTEXITCODE
} finally {
  Pop-Location
  Remove-Item Env:MINUTE_SCRAPER_PASS -ErrorAction SilentlyContinue
}

if ($code -ne 0) { Write-Host "scraper fallo con codigo $code (ver $logFile)" }
exit $code