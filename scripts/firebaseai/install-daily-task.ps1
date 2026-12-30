# Registra (o reemplaza) la tarea programada diaria que refresca el portal /firebaseai.
# Uso: powershell -ExecutionPolicy Bypass -File scripts/firebaseai/install-daily-task.ps1
param(
  [string]$TaskName = 'FirebaseAI-Minute-data',
  [string]$Time = '07:30',
  [int]$Files = 25
)

$ErrorActionPreference = 'Stop'
$updater = Join-Path $PSScriptRoot 'update-daily.ps1'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

if (-not (Test-Path $updater)) { throw "No se encontro $updater" }

$action = New-ScheduledTaskAction `
  -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$updater`" -Files $Files" `
  -WorkingDirectory $root

$trigger = New-ScheduledTaskTrigger -Daily -At $Time

$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Description 'Descarga los datos reales de Minute (tareas, videos, calidad, cuotas) y regenera scripts/firebaseai/private-data (privado, no se publica).' `
  -Force | Out-Null

$info = Get-ScheduledTask -TaskName $TaskName | Select-Object TaskName, State
Write-Output ("Tarea programada lista: {0} (estado: {1}) - se ejecuta todos los dias a las {2}" -f $info.TaskName, $info.State, $Time)
Write-Output "Log de ejecuciones: $(Join-Path $PSScriptRoot 'update.log')"
Write-Output "Para quitarla:  Unregister-ScheduledTask -TaskName $TaskName -Confirm:`$false"
