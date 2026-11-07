$ErrorActionPreference = 'Stop'
$tok = 'sbp_279c91165c5791ad931baae64d5e73a77856c584'
$ref = 'gqairkxdsezjodrlvsue'
$h = @{ apikey = $tok; Authorization = "Bearer $tok"; 'Content-Type' = 'application/json' }

function Invoke-Sql([string]$sql) {
  $body = @{ query = $sql } | ConvertTo-Json -Compress
  try {
    $r = Invoke-WebRequest -Uri "https://api.supabase.com/v1/projects/$ref/database/query" -Method Post -Headers $h -Body $body -UseBasicParsing -TimeoutSec 120
    return @{ ok = $true; data = $r.Content }
  } catch {
    $msg = $_.Exception.Message
    try {
      $sr = New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())
      $msg = $sr.ReadToEnd()
    } catch { }
    return @{ ok = $false; data = $msg }
  }
}

$stmts = Get-Content 'D:\crm byp solutions\supabase\activity_list.sql' -Raw |
  Where-Object { $_ } |
  ForEach-Object { $_ } |
  Out-Null

$raw = Get-Content 'D:\crm byp solutions\supabase\activity_list.sql' -Raw
$parts = [regex]::Split($raw, ';\s*\r?\n') | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notmatch '^--' }

$i = 0
foreach ($p in $parts) {
  $i++
  $res = Invoke-Sql $p
  $label = ($p -split "`n")[0]
  if ($res.ok) { Write-Host ("OK  [{0}] {1}" -f $i, $label) }
  else { Write-Host ("ERR [{0}] {1}`n     {2}" -f $i, $label, $res.data) }
}