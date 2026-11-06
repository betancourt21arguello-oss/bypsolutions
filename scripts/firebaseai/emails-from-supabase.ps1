$key = Get-Content '.env' | Where-Object { $_ -match '^SUPABASE_SERVICE_ROLE_KEY=' } | ForEach-Object { ($_ -replace '^SUPABASE_SERVICE_ROLE_KEY=','').Trim() }
$url = 'https://gqairkxdsezjodrlvsue.supabase.co/rest/v1/minute_scrapper?select=user_email'
curl.exe -4 -s --max-time 25 $url -H "apikey: $key" -H "Authorization: Bearer $key" -o emails.json -w "http=%{http_code}`n"
if (Test-Path emails.json) {
  $rows = Get-Content emails.json | ConvertFrom-Json
  $m = @{}
  foreach ($r in $rows) {
    if ($m.Contains($r.user_email)) { $m[$r.user_email] = $m[$r.user_email] + 1 } else { $m[$r.user_email] = 1 }
  }
  Write-Output "Total filas en minute_scrapper: $($rows.Count)"
  Write-Output "Correos distintos: $($m.Keys.Count)"
  Write-Output '---'
  foreach ($k in $m.Keys | Sort-Object) {
    Write-Output ("$(('{0,4}' -f $m[$k])) | $k")
  }
} else {
  Write-Output 'NO SE PUDO OBTENER LOS EMAILS'
}
