$ErrorActionPreference = 'Stop'

$project = 'D:\crm byp solutions'
$script = Join-Path $project 'scripts\sync-activities-adb.mjs'
$logDir = Join-Path $project 'logs'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$outLog = Join-Path $logDir "sync-$stamp.log"
$errLog = Join-Path $logDir "sync-$stamp.err.log"

if (-not (Test-Path $logDir)) {
  New-Item -ItemType Directory -Path $logDir | Out-Null
}

# Load .env into the process environment
$envFile = Join-Path $project 'scripts\.env'
Get-Content $envFile | ForEach-Object {
  $line = $_.Trim().TrimStart([char]0xFEFF)
  if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
    $k, $v = $line.Split('=', 2)
    [Environment]::SetEnvironmentVariable($k.Trim(), $v.Trim(), 'Process')
  }
}

if (-not $env:ANDROID_HOME -and -not $env:ANDROID_SDK_ROOT) {
  $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
}

& node $script 1>> $outLog 2>> $errLog

$code = $LASTEXITCODE
Write-Host "exit=$code log=$outLog"

# keep the 30 most recent runs
Get-ChildItem $logDir -Filter '*.log' |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip 30 |
  Remove-Item -Force -ErrorAction SilentlyContinue

exit $code