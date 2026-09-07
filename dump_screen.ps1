$adb = 'D:\android-tools\sdk\platform-tools\adb.exe'
$local = 'd:\crm byp solutions\wd_latest.xml'
& $adb shell "uiautomator dump /sdcard/window_dump.xml" 2>$null | Out-Null
& $adb pull /sdcard/window_dump.xml $local 2>$null | Out-Null
[xml]$doc = Get-Content -Raw $local
$out = @()
foreach ($n in $doc.hierarchy.SelectNodes('//*')) {
  $t = $n.GetAttribute('text')
  if ($t) { $out += ("[TEXT] " + $t + " | bounds=" + $n.GetAttribute('bounds') + " | clk=" + $n.GetAttribute('clickable')) }
  $cd = $n.GetAttribute('content-desc')
  if ($cd) { $out += ("[DESC] " + $cd + " | bounds=" + $n.GetAttribute('bounds') + " | clk=" + $n.GetAttribute('clickable')) }
}
$out | Select-Object -Unique