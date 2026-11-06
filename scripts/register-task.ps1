param(
  [int]$AtHour = 6,
  [int]$AtMinute = 15
)

$ErrorActionPreference = 'Stop'

$project = 'D:\crm byp solutions'
$script = Join-Path $project 'scripts\sync-activities.mjs'
$logDir = Join-Path $project 'logs'
$runner = Join-Path $project 'scripts\run-sync-adb.ps1'

if (-not (Test-Path $logDir)) {
  New-Item -ItemType Directory -Path $logDir | Out-Null
}

$action = New-ScheduledTaskAction `
  -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`"" `
  -WorkingDirectory $project

$trigger = New-ScheduledTaskTrigger -Daily -At "$AtHour`:$AtMinute"

$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -DontStopIfGoingOnBatteries `
  -AllowStartIfOnBatteries `
  -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1)

$principal = New-ScheduledTaskPrincipal `
  -UserId 'SYSTEM' `
  -LogonType ServiceAccount `
  -RunLevel Highest

Register-ScheduledTask `
  -TaskName 'Minute Activity Sync' `
  -Description 'Logs into Minute on a Mobile Next device and syncs the available activity list into Supabase activity_list.' `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Principal $principal `
  -Force | Out-Null

Write-Host "Registered 'Minute Activity Sync' -> daily at $AtHour`:$($AtMinute.ToString('00'))"
Get-ScheduledTask -TaskName 'Minute Activity Sync' | Get-ScheduledTaskInfo |
  Select-Object TaskName, NextRunTime, LastRunTime, LastTaskResult