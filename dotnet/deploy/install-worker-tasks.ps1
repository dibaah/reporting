<#
.SYNOPSIS
    Registers the Python workers (live importer, alert service) and the nightly backup
    as Windows Scheduled Tasks.

.DESCRIPTION
    Services would need a wrapper (NSSM or similar); Scheduled Tasks do the same job with
    what Windows already has: start at boot, restart on failure, run as a fixed account.

    The tasks run the repository's virtual environment, so `deploy\setup.ps1` must have
    been run first.

.EXAMPLE
    .\install-worker-tasks.ps1
    .\install-worker-tasks.ps1 -Remove
#>
[CmdletBinding()]
param(
    [string]$TaskFolder = "\Reporting",
    [string]$Account = "SYSTEM",
    [string]$RepositoryRoot = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
    [string]$PythonExe,
    [string]$BackupPath = "C:\Apps\Reporting\backups",
    [switch]$Remove
)

$ErrorActionPreference = "Stop"

if (-not $PythonExe) { $PythonExe = Join-Path $RepositoryRoot ".venv\Scripts\python.exe" }

function Assert-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw "Run this script from an elevated PowerShell window (Run as Administrator)."
    }
}

function Remove-ReportingTasks {
    $tasks = Get-ScheduledTask -TaskPath "$TaskFolder\" -ErrorAction SilentlyContinue
    foreach ($task in $tasks) {
        Write-Host "==> Removing $($task.TaskName)" -ForegroundColor Cyan
        Unregister-ScheduledTask -TaskName $task.TaskName -TaskPath $task.TaskPath -Confirm:$false
    }
}

Assert-Administrator

if ($Remove) {
    Remove-ReportingTasks
    Write-Host "Scheduled tasks removed. The workers are no longer running." -ForegroundColor Green
    return
}

if (-not (Test-Path $PythonExe)) { throw "Python not found at $PythonExe. Run deploy\setup.ps1 first." }
if (-not (Test-Path $RepositoryRoot)) { throw "Repository not found at $RepositoryRoot." }

Remove-ReportingTasks

$settings = @{
    MultipleInstances = "IgnoreNew"      # one worker per job, even after a reboot storm
    ExecutionTimeLimit = "0"             # these are long-running loops, not one-shot jobs
    RestartCount = 3
    RestartInterval = "00:01:00"
    AllowStartIfOnBatteries = $true
}

function New-WorkerTask {
    param(
        [string]$Name,
        [string]$Module,
        [string]$Arguments = "",
        [string]$Description
    )

    $action = New-ScheduledTaskAction -Execute $PythonExe `
        -Argument "-m $Module $Arguments" -WorkingDirectory $RepositoryRoot
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $principal = New-ScheduledTaskPrincipal -UserId $Account -LogonType ServiceAccount -RunLevel Highest
    $taskSettings = New-ScheduledTaskSettingsSet @settings

    Register-ScheduledTask -TaskName $Name -TaskPath $TaskFolder -Action $action `
        -Trigger $trigger -Principal $principal -Settings $taskSettings `
        -Description $Description | Out-Null
    Write-Host "Registered $TaskFolder\$Name" -ForegroundColor Green
}

New-WorkerTask -Name "LiveImporter" -Module "ingestion_engine.live" `
    -Description "Reads new report mails from Outlook and imports them (forward-only alerts)."

New-WorkerTask -Name "AlertService" -Module "alert_service.service" `
    -Description "Keyword matching, daily digest and missing-report detection."

# A one-shot nightly backup keeps the database recoverable without a separate service.
$backupScript = Join-Path $PSScriptRoot "backup-report-db.ps1"
$backupAction = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$backupScript`" -BackupPath `"$BackupPath`"" `
    -WorkingDirectory $RepositoryRoot
$backupTrigger = New-ScheduledTaskTrigger -Daily -At 2:00am
$backupPrincipal = New-ScheduledTaskPrincipal -UserId $Account -LogonType ServiceAccount -RunLevel Highest
$backupSettings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit "01:00:00"
Register-ScheduledTask -TaskName "Backup" -TaskPath $TaskFolder -Action $backupAction `
    -Trigger $backupTrigger -Principal $backupPrincipal -Settings $backupSettings `
    -Description "Nightly pg_dump of the report database with retention." | Out-Null
Write-Host "Registered $TaskFolder\Backup" -ForegroundColor Green

Write-Host ""
Write-Host "Check the workers:  Get-ScheduledTask -TaskPath '$TaskFolder\' | Format-Table TaskName, State" -ForegroundColor Yellow
Write-Host "Run one now:        Start-ScheduledTask -TaskPath '$TaskFolder\' -TaskName 'LiveImporter'" -ForegroundColor Yellow
Write-Host "Their output:       Event Viewer -> Applications and Services -> Microsoft -> Windows -> TaskScheduler" -ForegroundColor Yellow
