param(
  [Parameter(Mandatory=$true)][string]$Device,
  [Parameter(Mandatory=$true)][string]$Out
)
$h = @{
  Authorization = "Bearer mob_Bcrc17fjmtTRN5d1Fjx65LyD2txCvixcFHX5"
  Accept = "application/json, text/event-stream"
}
$body = @{ jsonrpc = "2.0"; id = [guid]::NewGuid().ToString(); method = "tools/call"; params = @{ name = "mobilenext_take_screenshot"; arguments = @{ device = $Device } } } | ConvertTo-Json -Depth 10 -Compress
$r = Invoke-WebRequest -Uri "https://app.mobilenext.ai/mcp" -Method POST -Headers $h -Body $body -ContentType "application/json" -UseBasicParsing -TimeoutSec 300
$url = ((($r.Content -split "`n") | Where-Object { $_ -like "data: *" } | ForEach-Object { $_.Substring(6) }) | ForEach-Object { ($_ | ConvertFrom-Json) } | ForEach-Object { $_.result.content[0].text } | ConvertFrom-Json).url
Invoke-WebRequest -Uri $url -OutFile $Out -UseBasicParsing -TimeoutSec 120
(Get-Item $Out).Length