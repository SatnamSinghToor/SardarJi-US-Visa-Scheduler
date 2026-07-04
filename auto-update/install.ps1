# One-time setup: register a scheduled task that keeps the extension synced
# with GitHub (runs sync.ps1 every 30 minutes and at logon). Windows only.
# Run: powershell -ExecutionPolicy Bypass -File auto-update\install.ps1

$ErrorActionPreference = 'Stop'

$TaskName   = 'SardarJi Auto Sync'
$SyncScript = Join-Path $PSScriptRoot 'sync.ps1'
if (-not (Test-Path $SyncScript)) {
  Write-Host 'ERROR: sync.ps1 not found next to install.ps1.' -ForegroundColor Red
  exit 1
}

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $SyncScript + '"')

# Every 30 minutes (for ~10 years), plus once at every logon.
$t1 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) `
  -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Days 3650)
$t2 = New-ScheduledTaskTrigger -AtLogOn

$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries

Register-ScheduledTask -TaskName $TaskName -Action $action `
  -Trigger @($t1, $t2) -Settings $settings -Force | Out-Null

# Run the first sync right away so the user doesn't wait 30 minutes.
Start-ScheduledTask -TaskName $TaskName

Write-Host ''
Write-Host 'SardarJi auto-sync installed!' -ForegroundColor Green
Write-Host ('  Task:   "' + $TaskName + '" — every 30 min + at logon')
Write-Host ('  Script: ' + $SyncScript)
Write-Host ('  Log:    ' + (Join-Path $env:LOCALAPPDATA 'SardarJi\sync.log'))
Write-Host ''
Write-Host 'Extension ab GitHub se khud sync hoti rahegi; nayi files milte hi' -ForegroundColor Cyan
Write-Host 'khud reload ho jayegi (monitoring ke beech kabhi nahi).' -ForegroundColor Cyan
