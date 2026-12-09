<#
.SYNOPSIS
    Dumps the report database to a compressed file and removes old dumps.

.DESCRIPTION
    Uses pg_dump in custom format (-Fc), which records the schema and restores with
    pg_restore. Credentials come from the PGPASSWORD variable or a .pgpass file; the
    script never writes the password to disk or to the log.

    Retention defaults to the `backup_retention_count` setting in the database, falling
    back to 14 files when the setting cannot be read.

.EXAMPLE
    .\backup-report-db.ps1
    .\backup-report-db.ps1 -BackupPath "\\fileserver\sql\reporting" -Keep 30
#>
[CmdletBinding()]
param(
    [string]$BackupPath = "C:\Apps\Reporting\backups",
    [string]$Database = "report_intel",
    [string]$DbHost = "localhost",
    [int]$DbPort = 5432,
    [string]$User = "report_owner",
    [int]$Keep = 0,
    [string]$PgDump = "pg_dump.exe"
)

$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$logFile = Join-Path $BackupPath "backup.log"

function Write-Log($message) {
    $line = "{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $message
    Write-Host $line
    if (Test-Path (Split-Path -Parent $logFile)) { Add-Content -Path $logFile -Value $line }
}

if (-not (Test-Path $BackupPath)) { New-Item -ItemType Directory -Path $BackupPath -Force | Out-Null }

if (-not (Get-Command $PgDump -ErrorAction SilentlyContinue)) {
    Write-Log "ERROR: $PgDump not found. Install PostgreSQL client tools and add bin\ to PATH."
    exit 1
}

if (-not $env:PGPASSWORD) {
    Write-Log "WARNING: PGPASSWORD is empty; pg_dump will prompt and the task will hang. Set it on the task or use %APPDATA%\postgresql\pgpass.conf."
}

# Retention: explicit -Keep wins, otherwise read the setting the dashboard edits.
if ($Keep -le 0) {
    try {
        $Keep = & psql -h $DbHost -p $DbPort -U $User -d $Database -t -A `
            -c "select value from report.app_settings where key = 'backup_retention_count'" 2>$null
        $Keep = [int]($Keep | Select-Object -First 1)
    } catch { $Keep = 14 }
    if ($Keep -le 0) { $Keep = 14 }
}

$file = Join-Path $BackupPath ("report_intel-{0}.dump" -f $stamp)
Write-Log "Starting backup: $file (keep $Keep)"

& pg_dump -h $DbHost -p $DbPort -U $User -d $Database --format=custom --compress=6 --file=$file
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $file)) {
    Write-Log "ERROR: pg_dump failed with exit code $LASTEXITCODE"
    exit 1
}

$sizeMb = [math]::Round((Get-Item $file).Length / 1MB, 2)
Write-Log "Backup written: $file ($sizeMb MB)"

# A dump that cannot be listed is a broken dump; check before rotating anything away.
& pg_restore --list $file | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Log "ERROR: the new dump could not be read back; old backups were kept."
    exit 1
}
Write-Log "Verified with pg_restore --list"

$old = Get-ChildItem -Path $BackupPath -Filter "report_intel-*.dump" |
    Sort-Object LastWriteTime -Descending |
    Select-Object -Skip $Keep
foreach ($item in $old) {
    Remove-Item $item.FullName -Force
    Write-Log "Removed old backup: $($item.Name)"
}

Write-Log "Backup finished"
exit 0
