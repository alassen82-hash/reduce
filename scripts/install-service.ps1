<#
.SYNOPSIS
  Runs Madplan as a Windows service on this PC, plus a nightly backup task (T54).

.DESCRIPTION
  - Registers the Windows service "Madplan" with NSSM. It runs `next start` on
    127.0.0.1:3000 only, starts with Windows, and restarts if it stops.
  - Registers the scheduled task "Madplan nightly" at 03:00, which runs
    `npm run nightly` (photo clean-up, then backup).
  Safe to run again: it replaces both with the current settings.
  Run it from an elevated PowerShell ("Run as administrator"), after `npm ci` and `npm run build`.

.EXAMPLE
  .\scripts\install-service.ps1
.EXAMPLE
  .\scripts\install-service.ps1 -Uninstall
#>
[CmdletBinding()]
param(
  [switch]$Uninstall,
  [string]$ServiceName = "Madplan",
  [string]$TaskName = "Madplan nightly",
  [string]$BackupTime = "03:00",
  [int]$Port = 3000,
  [string]$Nssm = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

function Assert-Admin {
  $principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Run this script from an elevated PowerShell (Run as administrator)."
  }
}

function Find-Nssm {
  if ($Nssm) {
    if (-not (Test-Path $Nssm)) { throw "NSSM not found at $Nssm" }
    return $Nssm
  }
  $cmd = Get-Command nssm -ErrorAction SilentlyContinue
  if (-not $cmd) {
    throw "NSSM is not installed. Install it with: winget install NSSM.NSSM  (then open a new PowerShell), or pass -Nssm <path to nssm.exe>."
  }
  return $cmd.Source
}

function Invoke-Nssm {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$NssmArgs)
  & $script:nssmExe @NssmArgs | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "nssm $($NssmArgs -join ' ') failed with exit code $LASTEXITCODE" }
}

function Remove-AppService {
  if (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue) {
    Write-Host "Stopping and removing service '$ServiceName'..."
    & $script:nssmExe stop $ServiceName | Out-Null
    & $script:nssmExe remove $ServiceName confirm | Out-Null
  }
}

function Remove-AppTask {
  if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Write-Host "Removing scheduled task '$TaskName'..."
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  }
}

Assert-Admin
$script:nssmExe = Find-Nssm

if ($Uninstall) {
  Remove-AppService
  Remove-AppTask
  Write-Host "Done. The data folder ($root\data) was left as it is."
  return
}

# --- checks ---
$node = (Get-Command node -ErrorAction Stop).Source
$npm = (Get-Command npm.cmd -ErrorAction Stop).Source
$nextBin = Join-Path $root "node_modules\next\dist\bin\next"
if (-not (Test-Path $nextBin)) { throw "Dependencies are missing. Run 'npm ci' in $root first." }
if (-not (Test-Path (Join-Path $root ".next\BUILD_ID"))) { throw "No production build found. Run 'npm run build' in $root first." }
if (-not (Test-Path (Join-Path $root ".env.local"))) {
  Write-Warning ".env.local is missing: recipe import from photos and pages without recipe data needs OPENROUTER_API_KEY."
}

$logs = Join-Path $root "data\logs"
New-Item -ItemType Directory -Force -Path $logs | Out-Null

# --- the service (re-created each run, so settings always match this script) ---
Remove-AppService
Write-Host "Installing service '$ServiceName'..."
Invoke-Nssm install $ServiceName $node "`"$nextBin`" start -H 127.0.0.1 -p $Port"
Invoke-Nssm set $ServiceName AppDirectory $root
Invoke-Nssm set $ServiceName AppEnvironmentExtra "NODE_ENV=production"
Invoke-Nssm set $ServiceName DisplayName "Madplan"
Invoke-Nssm set $ServiceName Description "Madplan meal planner (127.0.0.1:$Port, reached through tailscale serve)"
Invoke-Nssm set $ServiceName Start SERVICE_AUTO_START
Invoke-Nssm set $ServiceName AppExit Default Restart
Invoke-Nssm set $ServiceName AppRestartDelay 5000
Invoke-Nssm set $ServiceName AppStdout (Join-Path $logs "service.log")
Invoke-Nssm set $ServiceName AppStderr (Join-Path $logs "service.log")
Invoke-Nssm set $ServiceName AppRotateFiles 1
Invoke-Nssm set $ServiceName AppRotateOnline 1
Invoke-Nssm set $ServiceName AppRotateBytes 10485760
Invoke-Nssm start $ServiceName

# --- nightly clean-up + backup ---
Remove-AppTask
Write-Host "Registering scheduled task '$TaskName' at $BackupTime..."
$command = "cd /d `"$root`" && `"$npm`" run nightly >> `"$logs\nightly.log`" 2>&1"
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c $command" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At $BackupTime
# StartWhenAvailable: if the PC was off at 03:00, run at the next start
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1)
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
  -Description "Madplan: delete unused photos, then back up the database and photos" | Out-Null

# --- verify ---
Write-Host "Waiting for the app to answer on http://127.0.0.1:$Port ..."
$ok = $false
for ($i = 0; $i -lt 30 -and -not $ok; $i++) {
  Start-Sleep -Seconds 2
  try {
    $res = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/login" -UseBasicParsing -TimeoutSec 5
    $ok = $res.StatusCode -eq 200
  } catch { }
}
if ($ok) {
  Write-Host "OK: Madplan is running on http://127.0.0.1:$Port" -ForegroundColor Green
  Write-Host "Next: tailscale serve --bg --https=443 http://127.0.0.1:$Port"
} else {
  Write-Warning "The app did not answer yet. See $logs\service.log"
}
