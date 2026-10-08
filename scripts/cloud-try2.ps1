param([int]$TimeoutMin = 20)
$ErrorActionPreference = 'Stop'
$tok = ((Get-Content 'D:\crm byp solutions\scripts\.env' | Where-Object { $_ -match '^MOBILENEXT_TOKEN=' }) -split '=',2)[1]

function Call-Mn([string]$Tool, [string]$Json) {
  $body = @{ jsonrpc = '2.0'; id = [guid]::NewGuid().ToString(); method = 'tools/call'; params = @{ name = $Tool; arguments = ($Json | ConvertFrom-Json) } } | ConvertTo-Json -Depth 20 -Compress
  $r = Invoke-WebRequest -Uri 'https://app.mobilenext.ai/mcp' -Method POST -Headers @{ Authorization = "Bearer $tok"; Accept = 'application/json, text/event-stream'; 'Content-Type' = 'application/json' } -Body $body -UseBasicParsing -TimeoutSec 300
  ($r.Content -split "`n" | Where-Object { $_ -like 'data: *' } | Select-Object -First 1).Substring(6)
}

Write-Host "[$(Get-Date -Format HH:mm:ss)] allocating..."
$alloc = Call-Mn 'mobilenext_allocate_device' '{"platform":"android","name":"Google Pixel 10","version":"16"}'
Write-Host $alloc
$sessionId = [regex]::Match($alloc, '"([0-9a-f\-]{36})"').Groups[1].Value
if (-not $sessionId) { Write-Host 'no sessionId'; exit 1 }

$deadline = (Get-Date).AddMinutes($TimeoutMin)
while ((Get-Date) -lt $deadline) {
  $t = Call-Mn 'mobilenext_list_available_devices' '{}'
  $rows = ($t | ConvertFrom-Json).result.content[0].text -split "`n" | Where-Object { $_ -match '^\s*[0-9a-f]{8}-' }
  if ($rows) {
    $row = $rows[0]
    Write-Host "[$(Get-Date -Format HH:mm:ss)] $row"
    if ($row -match 'online') { break }
    if ($row -match 'failed|error') { exit 1 }
  } else {
    Write-Host "[$(Get-Date -Format HH:mm:ss)] no allocation row yet"
  }
  Start-Sleep -Seconds 15
}
