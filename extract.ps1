$log = 'd:\crm byp solutions\scroll_log.txt'
$knownUi = @('Tareas', 'Minutos', 'Ajustes')
$tasks = @()
$catCounts = @{}
foreach ($line in Get-Content $log) {
  if (-not $line.StartsWith('[DESC] ')) { continue }
  $desc = $line.Substring(7)
  $parts = $desc -split ','
  if ($parts.Count -lt 2) { continue }
  $name = $parts[0].Trim()
  if ($knownUi -contains $name) { continue }
  if ($name -match '^\d+%$') { continue }
  # category is last part
  $cat = $parts[$parts.Count - 1].Trim()
  $tasks += $name
  if ($catCounts.ContainsKey($cat)) { $catCounts[$cat]++ } else { $catCounts[$cat] = 1 }
}
$unique = $tasks | Select-Object -Unique
Write-Output ('TOTAL unique task names: ' + $unique.Count)
Write-Output '---- unique tasks ----'
$unique
Write-Output '---- unique categories ----'
$catCounts.GetEnumerator() | Sort-Object Value -Descending | ForEach-Object { Write-Output ($_.Key + ' = ' + $_.Value) }