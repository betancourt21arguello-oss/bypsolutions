param([int]$TimeoutMin = 12)
$ErrorActionPreference = 'Stop'
$envFile = 'D:\crm byp solutions\scripts\.env'

function Call-Mn([string]$Tool, [string]$Json) {
  $tok = ((Get-Content $envFile | Where-Object { $_ -match '^MOBILENEXT_TOKEN=' }) -split '=', 2)[1]
  $body = @{ jsonrpc = '2.0'; id = [guid]::NewGuid().ToString(); method = 'tools/call'; params = @{ name = $Tool; arguments = ($Json | ConvertFrom-Json) } } | ConvertTo-Json -Depth 20 -Compress
  $r = Invoke-WebRequest -Uri 'https://app.mobilenext.ai/mcp' -Method POST -Headers @{ Authorization = "Bearer $tok"; Accept = 'application/json, text/event-stream' } -Body $body -ContentType 'application/json' -UseBasicParsing -TimeoutSec 300
  $frame = ($r.Content -split "`n" | Where-Object { $_ -like 'data: *' } | Select-Object -First 1)
  if (-not $frame) { return '' }
  (($frame.Substring(6)) | ConvertFrom-Json).result.content[0].text
}

function Get-DeviceRow {
  $t = Call-Mn 'mobilenext_list_available_devices' '{}'
  $line = ($t -split "`n" | Where-Object { $_ -match '^\s*[0-9a-f]{8}-' } | Select-Object -First 1)
  if (-not $line) { return $null }
  $f = ($line -replace '.*\{(.*)\}.*', '$1') -split ',' | ForEach-Object { $_.Trim().Trim('"') }
  [pscustomobject]@{ id = $f[0]; model = $f[2]; version = $f[5]; state = $f[6]; sessionId = $f[7] }
}

$deadline = (Get-Date).AddMinutes($TimeoutMin)
Write-Host "[$(Get-Date -Format HH:mm:ss)] waiting for online..."
$dev = $null
while ((Get-Date) -lt $deadline) {
  $dev = Get-DeviceRow
  if ($dev) {
    Write-Host "[$(Get-Date -Format HH:mm:ss)] $($dev.id) state=$($dev.state)"
    if ($dev.state -eq 'online') { break }
  } else {
    Write-Host "[$(Get-Date -Format HH:mm:ss)] no allocation"
  }
  Start-Sleep -Seconds 12
}

if (-not $dev -or $dev.state -ne 'online') {
  Write-Host "NOT ONLINE"
  exit 1
}

Write-Host "ONLINE: $($dev.id)"

$FILE_ID = '191dd68a-d431-47e5-b9bc-a3d26f60f168'

Write-Host '--- installing Minute ---'
Call-Mn 'mobilenext_install_app' (@{ device = $dev.id; fileId = $FILE_ID } | ConvertTo-Json -Compress)
Start-Sleep -Seconds 25

Write-Host '--- app list ---'
Call-Mn 'mobilenext_list_apps' (@{ device = $dev.id } | ConvertTo-Json -Compress) | Select-String 'bakerdata'

Write-Host '--- launching Minute ---'
Call-Mn 'mobilenext_launch_app' (@{ device = $dev.id; packageName = 'com.bakerdata.minute' } | ConvertTo-Json -Compress)
Start-Sleep -Seconds 15

Write-Host '--- screen ---'
Call-Mn 'mobilenext_get_screen_size' (@{ device = $dev.id } | ConvertTo-Json -Compress)
