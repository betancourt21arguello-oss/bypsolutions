# Registra la tarea programada que ejecuta el scraper de Minute cada hora,
# entre las 06:00 y las 21:00 (hora de Venezuela, America/Caracas, UTC-4).
#
# Se programan 16 triggers diarios explicitos (06..21) en lugar de un trigger
# con repeticion horaria, porque Task Scheduler no permite acotar una repeticion
# a una franja horaria y Venezuela no aplica horario de verano, asi que 06:00
# caracas = 06:00 local todo el ano.
param(
  [string]$TaskName = 'MinuteScrapper-Hourly',
  [string]$Root = 'D:\crm byp solutions'
)
$ErrorActionPreference = 'Stop'

$runner = Join-Path $Root 'scripts\firebaseai\run-scraper.ps1'
if (-not (Test-Path $runner)) { throw "No existe $runner" }

# ---------------------------------------------------------------------------
# Conversion de zona horaria
# La franja pedida es 06:00-21:00 HORA DE VENEZUELA. Venezuela es UTC-4 fijo
# (no aplica horario de verano), pero esta maquina puede estar en otra zona
# (por ejemplo UTC-6), por lo que hay que convertir cada hora de Caracas a la
# hora local antes de crear el trigger.
# ---------------------------------------------------------------------------
$CARACAS_OFFSET_HOURS = -4
$localOffsetHours = [System.TimeZoneInfo]::Local.GetUtcOffset((Get-Date).Date).TotalHours
Write-Host ("Zona horaria del sistema: " + [System.TimeZoneInfo]::Local.Id +
  " (UTC" + ($(if ($localOffsetHours -lt 0) { $localOffsetHours } else { "+$localOffsetHours" })) +
  ") | Venezuela: UTC$CARACAS_OFFSET_HOURS fijo")

# horas locales que corresponden a 06:00-21:00 Caracas
$localHours = foreach ($h in 6..21) {
  $utcHour = $h - $CARACAS_OFFSET_HOURS            # 06:00 Caracas -> 10:00 UTC
  $localTotal = $utcHour + $localOffsetHours        # -> hora local equivalente
  $dayShift = [math]::Floor($localTotal / 24)
  $localHour = (($localTotal % 24) + 24) % 24
  [pscustomobject]@{ CaracasHour = $h; LocalHour = $localHour; DayShift = $dayShift }
}
Write-Host ("Franja 06:00-21:00 Caracas -> " + $localHours[0].LocalHour + ":00-" +
  $localHours[-1].LocalHour + ":00 hora local")

$triggers = foreach ($e in $localHours) {
  $at = Get-Date -Year (Get-Date).Year -Month (Get-Date).Month -Day (Get-Date).Day `
    -Hour $e.LocalHour -Minute 0 -Second 0
  if ($e.DayShift -ne 0) { $at = $at.AddDays($e.DayShift) }
  if ($at -le (Get-Date)) { $at = $at.AddDays(1) }
  $t = New-ScheduledTaskTrigger -Daily -At $at
  # si la maquina estaba apagada, no se ejecuta horas despues (limite de reloj)
  $t.ExecutionTimeLimit = 'PT2H'
  $t
}

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`""

$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType S4U -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2)

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Tarea previa $TaskName eliminada."
}

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers `
  -Principal $principal -Settings $settings `
  -Description 'Scraper horario de Minute -> tabla Supabase minute_scrapper (06:00-21:00 America/Caracas)' | Out-Null

$t = Get-ScheduledTask -TaskName $TaskName
Write-Host ""
Write-Host "Tarea registrada: $($t.TaskName)  Estado: $($t.State)"
Write-Host "Disparadores diarios:"
$t.Triggers | Sort-Object StartBoundary | ForEach-Object {
  Write-Host ("  " + $_.StartBoundary)
}
Write-Host ""
Write-Host "Quitar: Unregister-ScheduledTask -TaskName $TaskName -Confirm:`$false"