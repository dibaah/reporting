<#
.SYNOPSIS
    Restores a backup into a target database, either a scratch copy or the live one.

.DESCRIPTION
    Restoring over a live database destroys its current contents, so the script refuses
    to write to `report_intel` unless -Force is given, and it always asks for the target
    database name to be typed when -Force is used.

    The recommended drill is monthly: restore the latest dump into `report_intel_restore`,
    point a copy of the host at it, and look at one report.

.EXAMPLE
    .\restore-report-db.ps1 -File C:\Apps\Reporting\backups\report_intel-20261208-020000.dump
    .\restore-report-db.ps1 -File ... -Database report_intel -Force
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$File,
    [string]$Database = "report_intel_restore",
    [string]$DbHost = "localhost",
    [int]$DbPort = 5432,
    [string]$User = "report_owner",
    [switch]$Force,
    [string]$PgRestore = "pg_restore.exe",
    [string]$Psql = "psql.exe"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $File)) { throw "Backup file not found: $File" }
if (-not (Get-Command $PgRestore -ErrorAction SilentlyContinue)) { throw "$PgRestore not found in PATH." }
if (-not $env:PGPASSWORD) { throw "Set PGPASSWORD for the $User account before restoring." }

$live = @("report_intel", "postgres")
if ($live -contains $Database -and -not $Force) {
    throw "'$Database' is a live database. Re-run with -Force if you really mean it, ideally after stopping the host service."
}

if ($Force) {
    Write-Host "You are about to REPLACE the contents of '$Database' on $DbHost." -ForegroundColor Red
    $answer = Read-Host "Type the database name to confirm"
    if ($answer -ne $Database) { throw "Confirmation did not match; nothing was changed." }
}

# Verify the archive before touching the target.
& $PgRestore --list $File | Out-Null
if ($LASTEXITCODE -ne 0) { throw "The backup file cannot be read; aborting." }

Write-Host "==> Creating '$Database' if it does not exist" -ForegroundColor Cyan
$exists = & $Psql -h $DbHost -p $DbPort -U $User -d postgres -t -A `
    -c "select 1 from pg_database where datname = '$Database'"
if (-not $exists) {
    & $Psql -h $DbHost -p $DbPort -U $User -d postgres -c "create database $Database" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Could not create $Database." }
}

Write-Host "==> Restoring $File into $Database" -ForegroundColor Cyan
& $PgRestore -h $DbHost -p $DbPort -U $User -d $Database --clean --if-exists --no-owner --no-privileges $File
if ($LASTEXITCODE -ne 0) { throw "pg_restore failed with exit code $LASTEXITCODE." }

Write-Host "==> Checking the restored data" -ForegroundColor Cyan
& $Psql -h $DbHost -p $DbPort -U $User -d $Database -c `
    "select (select count(*) from report.reports) as reports, (select count(*) from report.report_lines) as lines, (select max(report_date) from report.reports) as newest"

Write-Host "Restore finished. Point a test copy of the host at '$Database' before trusting it." -ForegroundColor Green
