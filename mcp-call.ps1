param(
  [Parameter(Mandatory=$true)][string]$Tool,
  [string]$Json = "{}"
)
$h = @{
  Authorization = "Bearer mob_Bcrc17fjmtTRN5d1Fjx65LyD2txCvixcFHX5"
  Accept = "application/json, text/event-stream"
}
$body = @{ jsonrpc = "2.0"; id = [guid]::NewGuid().ToString(); method = "tools/call"; params = @{ name = $Tool; arguments = ($Json | ConvertFrom-Json) } } | ConvertTo-Json -Depth 20 -Compress
$r = Invoke-WebRequest -Uri "https://app.mobilenext.ai/mcp" -Method POST -Headers $h -Body $body -ContentType "application/json" -UseBasicParsing -TimeoutSec 300
($r.Content -split "`n") | Where-Object { $_ -like "data: *" } | ForEach-Object { $_.Substring(6) } | ForEach-Object { $j = $_ | ConvertFrom-Json; if ($j.result.content) { $j.result.content | ForEach-Object { $_.text } } else { $_ } }