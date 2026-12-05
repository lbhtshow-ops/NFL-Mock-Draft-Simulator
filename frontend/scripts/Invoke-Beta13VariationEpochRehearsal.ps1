# LBHT MDS BETA-13 Package F: local PostgreSQL rehearsal of the variation_epoch migration (Windows PowerShell 5.1).
#
# Copies the verified local database into a NEW rehearsal database (the source is only read by pg_dump), then on
# the copy: checks the schema head is a3c5e7f9b2d4, upgrades to b13e5a7c9d21, runs the backend verification
# (restart increments atomically, duplicates/failed restarts do not, concurrent restarts each count once, order and
# ownership preserved), downgrades (column removed), and upgrades again. Never touches production. Refuses to run
# if the rehearsal database already exists. The password is read as a secure string and never written anywhere.
#
# Run from the repository root:
#   powershell -NoProfile -ExecutionPolicy Bypass -File frontend\scripts\Invoke-Beta13VariationEpochRehearsal.ps1
param(
  [string]$SourceDatabase = 'lbht_g4_12b_final_recovery',
  [string]$RehearsalDatabase = 'lbht_b13_epoch_rehearsal',
  [int]$Port = 55432,
  [string]$User = 'postgres',
  [string]$PgBin = 'D:\Program Files\PostgreSQL\17\bin'
)
$ErrorActionPreference = 'Stop'
function Stop-Safely([string]$Message) { Write-Host "STOPPED: $Message" -ForegroundColor Red; exit 1 }
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$python = Join-Path $repo 'venv\Scripts\python.exe'
foreach ($p in @((Join-Path $PgBin 'psql.exe'), (Join-Path $PgBin 'pg_dump.exe'), (Join-Path $PgBin 'pg_restore.exe'), (Join-Path $PgBin 'createdb.exe'), $python)) { if (-not (Test-Path -LiteralPath $p)) { Stop-Safely "missing $p" } }
if ($RehearsalDatabase -eq $SourceDatabase) { Stop-Safely 'rehearsal database must differ from the source' }
$psql = Join-Path $PgBin 'psql.exe'
$secure = Read-Host 'Local non-production PostgreSQL password' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
$saved = @{}; foreach ($n in 'PGHOST','PGPORT','PGUSER','PGPASSWORD','PGSSLMODE','DATABASE_URL') { $saved[$n] = [Environment]::GetEnvironmentVariable($n, 'Process') }
$dump = Join-Path $env:TEMP ("lbht-b13-epoch-" + [guid]::NewGuid().ToString('N') + '.dump')
try {
  $env:PGHOST = '127.0.0.1'; $env:PGPORT = [string]$Port; $env:PGUSER = $User; $env:PGPASSWORD = $password; $env:PGSSLMODE = 'disable'
  $exists = & $psql -X -A -t -d postgres -c "select 1 from pg_database where datname = '$RehearsalDatabase'"
  if ($LASTEXITCODE -ne 0) { Stop-Safely 'cannot connect to local PostgreSQL' }
  if ("$exists".Trim() -eq '1') { Stop-Safely "$RehearsalDatabase already exists; remove it yourself or choose another -RehearsalDatabase" }
  $head = & $psql -X -A -t -d $SourceDatabase -c 'select version_num from alembic_version'
  if ("$head".Trim() -ne 'a3c5e7f9b2d4') { Stop-Safely "source schema head is '$head', expected a3c5e7f9b2d4" }
  & (Join-Path $PgBin 'pg_dump.exe') -Fc -d $SourceDatabase -f $dump; if ($LASTEXITCODE -ne 0) { Stop-Safely 'pg_dump failed' }
  & (Join-Path $PgBin 'createdb.exe') $RehearsalDatabase; if ($LASTEXITCODE -ne 0) { Stop-Safely 'createdb failed' }
  & (Join-Path $PgBin 'pg_restore.exe') --no-owner -d $RehearsalDatabase $dump; if ($LASTEXITCODE -ne 0) { Stop-Safely 'pg_restore failed' }
  $env:DATABASE_URL = "postgresql://${User}:$([uri]::EscapeDataString($password))@127.0.0.1:$Port/$RehearsalDatabase"
  Push-Location $repo
  try {
    & $python -m alembic upgrade b13e5a7c9d21; if ($LASTEXITCODE -ne 0) { Stop-Safely 'upgrade failed (transaction rolled back)' }
    $col = & $psql -X -A -t -d $RehearsalDatabase -c "select column_default || '|' || is_nullable from information_schema.columns where table_name='mock_drafts' and column_name='variation_epoch'"
    if ("$col".Trim() -ne '0|NO') { Stop-Safely "unexpected column definition: $col" }
    $nonzero = & $psql -X -A -t -d $RehearsalDatabase -c 'select count(*) from mock_drafts where variation_epoch <> 0'
    if ("$nonzero".Trim() -ne '0') { Stop-Safely 'existing sessions must all be epoch 0' }
    Write-Host 'PASS  migration: column added NOT NULL DEFAULT 0; every existing session at epoch 0'
    & $python backend\scripts\verify_beta13_variation_epoch.py $env:DATABASE_URL; if ($LASTEXITCODE -ne 0) { Stop-Safely 'backend verification failed' }
    & $python -m alembic downgrade a3c5e7f9b2d4; if ($LASTEXITCODE -ne 0) { Stop-Safely 'downgrade failed' }
    $gone = & $psql -X -A -t -d $RehearsalDatabase -c "select count(*) from information_schema.columns where table_name='mock_drafts' and column_name='variation_epoch'"
    if ("$gone".Trim() -ne '0') { Stop-Safely 'downgrade left the column in place' }
    Write-Host 'PASS  rollback: downgrade removed the column'
    & $python -m alembic upgrade b13e5a7c9d21; if ($LASTEXITCODE -ne 0) { Stop-Safely 're-upgrade failed' }
    Write-Host 'PASS  re-upgrade after rollback'
    Write-Host "RESULT: PASS. Rehearsal database $RehearsalDatabase kept for inspection; the source $SourceDatabase was only read." -ForegroundColor Green
  } finally { Pop-Location }
} finally {
  if (Test-Path -LiteralPath $dump) { Remove-Item -LiteralPath $dump -Force }
  foreach ($n in $saved.Keys) { [Environment]::SetEnvironmentVariable($n, $saved[$n], 'Process') }
  $password = $null
}
