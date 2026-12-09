<#
.SYNOPSIS
    Publishes the .NET host to a folder that the Windows service will run from.

.DESCRIPTION
    Runs `dotnet publish` in Release mode and copies the result next to the production
    settings file. Safe to run while the old version is still serving: the service is
    only restarted by install-host-service.ps1 or by hand.

.EXAMPLE
    .\publish-host.ps1
    .\publish-host.ps1 -Output "D:\Apps\Reporting\host"
#>
[CmdletBinding()]
param(
    [string]$Output = "C:\Apps\Reporting\host",
    [string]$Configuration = "Release",
    [switch]$NoRestartHint
)

$ErrorActionPreference = "Stop"
$dotnetRoot = Split-Path -Parent $PSScriptRoot          # ...\dotnet
$project = Join-Path $dotnetRoot "src\Reporting.Platform.Web\Reporting.Platform.Web.csproj"

if (-not (Test-Path $project)) { throw "Project not found: $project" }
if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    throw "dotnet not found. Install the .NET 10 SDK and open a new terminal."
}

Write-Host "==> Publishing $project" -ForegroundColor Cyan
& dotnet publish $project --configuration $Configuration --output $Output --nologo
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }

# The service reads its connection string and users from this file. It lives outside
# the repository, so a publish never overwrites production secrets.
$production = Join-Path $Output "appsettings.Production.json"
if (-not (Test-Path $production)) {
    @'
{
  "ConnectionStrings": {
    "Report": "Host=localhost;Port=5432;Database=report_intel;Username=report_app;Password=CHANGE_ME"
  },
  "Auth": {
    "Users": []
  },
  "Platform": {
    "AuditFile": "data/audit.jsonl",
    "PluginStateFile": "data/plugin-states.json"
  }
}
'@ | Set-Content -Path $production -Encoding UTF8
    Write-Warning "Created $production. Fill in the real password and password hashes before starting the service."
}

# Writable folders for the audit log and plugin state; the service account needs them.
foreach ($folder in @("data", "logs")) {
    $path = Join-Path $Output $folder
    if (-not (Test-Path $path)) { New-Item -ItemType Directory -Path $path | Out-Null }
}

Write-Host "Published to $Output" -ForegroundColor Green
if (-not $NoRestartHint) {
    Write-Host "Next: .\install-host-service.ps1  (or restart the existing service)" -ForegroundColor Yellow
}
