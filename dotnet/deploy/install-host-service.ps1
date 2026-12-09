<#
.SYNOPSIS
    Installs (or removes) the dashboard host as a Windows service.

.DESCRIPTION
    The host uses Microsoft.Extensions.Hosting.WindowsServices, so the executable the SCM
    starts is the published Reporting.Platform.Web.exe. Environment for the service is
    written to the service's registry key because sc.exe has no switch for variables.

    Run this in an elevated PowerShell window.

.EXAMPLE
    .\install-host-service.ps1
    .\install-host-service.ps1 -InstallPath "D:\Apps\Reporting\host" -Port 8080
    .\install-host-service.ps1 -Uninstall
#>
[CmdletBinding()]
param(
    [string]$ServiceName = "ReportingPlatformHost",
    [string]$DisplayName = "Reporting Platform Host",
    [string]$InstallPath = "C:\Apps\Reporting\host",
    [int]$Port = 8080,
    [string]$Account = "NT AUTHORITY\NetworkService",
    [switch]$Uninstall
)

$ErrorActionPreference = "Stop"

function Assert-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw "Run this script from an elevated PowerShell window (Run as Administrator)."
    }
}

function Get-ServiceState($name) {
    $service = Get-Service -Name $name -ErrorAction SilentlyContinue
    if ($service) { return $service.Status } else { return "Absent" }
}

Assert-Administrator

if ($Uninstall) {
    $state = Get-ServiceState $ServiceName
    if ($state -eq "Absent") { Write-Host "Service $ServiceName is not installed."; return }
    if ($state -ne "Stopped") {
        Write-Host "==> Stopping $ServiceName" -ForegroundColor Cyan
        Stop-Service -Name $ServiceName -Force
    }
    Write-Host "==> Removing $ServiceName" -ForegroundColor Cyan
    & sc.exe delete $ServiceName | Out-Null
    Write-Host "Removed. The published files in $InstallPath were left in place." -ForegroundColor Green
    return
}

$exe = Join-Path $InstallPath "Reporting.Platform.Web.exe"
if (-not (Test-Path $exe)) {
    throw "$exe not found. Run .\publish-host.ps1 first."
}

# The site needs a stable address for alert e-mails and bookmarks; the service listens
# on all interfaces so supervisors can open it from their own desks.
$urls = "http://0.0.0.0:$Port"

if ((Get-ServiceState $ServiceName) -ne "Absent") {
    Write-Host "==> Service already exists; updating path and environment" -ForegroundColor Cyan
    & sc.exe config $ServiceName binPath= "`"$exe`"" start= auto | Out-Null
} else {
    Write-Host "==> Creating service $ServiceName" -ForegroundColor Cyan
    & sc.exe create $ServiceName binPath= "`"$exe`"" start= auto DisplayName= "$DisplayName" | Out-Null
    & sc.exe description $ServiceName "Report intelligence dashboard and plugin host (ASP.NET Core)." | Out-Null
}

& sc.exe failure $ServiceName reset= 86400 actions= restart/60000/restart/60000/restart/60000 | Out-Null

# Environment variables for the service: ASPNETCORE_ENVIRONMENT picks up
# appsettings.Production.json, and the URL is fixed so the port never drifts.
$key = "HKLM:\SYSTEM\CurrentControlSet\Services\$ServiceName"
$existing = (Get-ItemProperty -Path $key -Name Environment -ErrorAction SilentlyContinue).Environment
$kept = @()
if ($existing) { $kept = $existing | Where-Object { $_ -notmatch '^(ASPNETCORE_ENVIRONMENT|ASPNETCORE_URLS|DOTNET_ENVIRONMENT)=' } }
$environment = @($kept) + @(
    "ASPNETCORE_ENVIRONMENT=Production",
    "ASPNETCORE_URLS=$urls",
    "DOTNET_ENVIRONMENT=Production"
)
New-ItemProperty -Path $key -Name Environment -PropertyType MultiString -Value $environment -Force | Out-Null

# The service account must be able to append the audit log and write plugin state.
foreach ($folder in @("data", "logs")) {
    $path = Join-Path $InstallPath $folder
    if (-not (Test-Path $path)) { New-Item -ItemType Directory -Path $path | Out-Null }
    & icacls $path /grant "$($Account):(OI)(CI)M" /T | Out-Null
}

Write-Host "==> Starting $ServiceName" -ForegroundColor Cyan
if ((Get-ServiceState $ServiceName) -eq "Running") { Stop-Service -Name $ServiceName -Force }
Start-Service -Name $ServiceName
Start-Sleep -Seconds 3

$state = Get-ServiceState $ServiceName
Write-Host "Service state: $state" -ForegroundColor $(if ($state -eq "Running") { "Green" } else { "Red" })
Write-Host "Listening on $urls" -ForegroundColor Green
Write-Host "Probe:  Invoke-RestMethod http://localhost:$Port/api/health" -ForegroundColor Yellow
Write-Host "Logs:   $InstallPath\logs  (plus the Windows Event Log under Application)" -ForegroundColor Yellow
