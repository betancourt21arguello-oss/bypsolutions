$content = Get-Content 'src/components/quiz-app.tsx' -Raw
$lines = $content -split '\r?\n'
$start = 0
foreach ($i in 0..($lines.Count-1)) {
  if ($lines[$i] -match 'const handleSubmit|onSubmit=\{handleSubmit\}|LeadFormStep.*onSubmit') {
    $start = $i
    break
  }
}
$end = [Math]::Min($lines.Count-1, $start + 80)
$lines[$start..$end] | ForEach-Object { Write-Host "$_" }
