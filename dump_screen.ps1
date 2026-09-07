$adb = 'D:\android-tools\sdk\platform-tools\adb.exe'
$local = 'd:\crm byp solutions\wd_latest.xml'
& $adb shell "uiautomator dump /sdcard/window_dump.xml" 2>$null | Out-Null
& $adb pull /sdcard/window_dump.xml $local 2>$null | Out-Null
& 'd:\crm byp solutions\dump_text.ps1' -xmlPath $local