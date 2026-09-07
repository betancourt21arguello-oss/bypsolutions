$adb = 'D:\android-tools\sdk\platform-tools\adb.exe'
$local = 'd:\crm byp solutions\wd_latest.xml'
$log = 'd:\crm byp solutions\all_tasks.txt'
$base = [int]$args[0]
if (-not $base) { $base = 0 }
$cycles = [int]$args[1]
if (-not $cycles) { $cycles = 12 }
for ($i = 1; $i -le $cycles; $i++){
  $frameNum = $base + $i
  & $adb shell "uiautomator dump /sdcard/window_dump.xml" 2>$null | Out-Null
  & $adb pull /sdcard/window_dump.xml $local 2>$null | Out-Null
  [xml]$doc = Get-Content -Raw $local
  Add-Content -Path $log -Value ("===== FRAME " + $frameNum + " =====")
  foreach ($n in $doc.hierarchy.SelectNodes('//*')){
    $t = $n.GetAttribute('text')
    if ($t) { Add-Content -Path $log -Value ("[TEXT] " + $t) }
    $cd = $n.GetAttribute('content-desc')
    if ($cd) { Add-Content -Path $log -Value ("[DESC] " + $cd) }
  }
  & $adb shell input swipe 540 1800 540 950 250 2>$null | Out-Null
  Start-Sleep -Milliseconds 900
}
Write-Output "done frames"
