$adb = 'D:\android-tools\sdk\platform-tools\adb.exe'
$local = 'd:\crm byp solutions\wd_latest.xml'
$log = 'd:\crm byp solutions\scroll_log.txt'
$cycles = [int]$args[0]
if (-not $cycles) { $cycles = 10 }
# append mode: keep existing log content
for ($i = 1; $i -le $cycles; $i++) {
  & $adb shell input swipe 540 1900 540 500 350 2>$null | Out-Null
  Start-Sleep -Milliseconds 1200
  & $adb shell "uiautomator dump /sdcard/window_dump.xml" 2>$null | Out-Null
  & $adb pull /sdcard/window_dump.xml $local 2>$null | Out-Null
  [xml]$doc = Get-Content -Raw $local
  Add-Content -Path $log -Value ("===== SCROLL " + $i + " =====")
  foreach ($n in $doc.hierarchy.SelectNodes('//*')) {
    $t = $n.GetAttribute('text')
    if ($t) { Add-Content -Path $log -Value ("[TEXT] " + $t) }
    $cd = $n.GetAttribute('content-desc')
    if ($cd) { Add-Content -Path $log -Value ("[DESC] " + $cd) }
  }
}
Write-Output "done $cycles cycles -> $log"