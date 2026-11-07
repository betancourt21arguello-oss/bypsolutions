$content = Get-Content 'scripts/diagnostico-y-fix-rls.sql' -Raw
$lines = $content -split '\r?\n'
$lines | ForEach-Object { Write-Host "$_" }
