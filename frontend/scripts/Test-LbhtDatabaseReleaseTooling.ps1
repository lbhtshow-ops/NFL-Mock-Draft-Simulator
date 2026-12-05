<#
LBHT MDS BETA-09B.1: validates Invoke-LbhtProductionDatabaseRelease.ps1 end to end against
ISOLATED local databases only (Windows PowerShell 5.1). Production is never contacted.

Isolation guarantees:
  - Every inherited database setting in this window (DATABASE_URL, PG*, LBHT_LOCAL_DATABASE_*)
    is captured and cleared first, and restored for the window at the end.
  - The harness only ever connects to 127.0.0.1 and only to the maintenance database
    'postgres' (to create, list and drop) or to databases named
    lbht_tooling_validation_<14 digits> / lbht_tooling_restore_<14 digits>, which only this
    tooling creates. Any other name is refused before connecting.
  - Leftovers from an earlier interrupted run are identified by that exact name pattern,
    reported and dropped. Nothing else is touched (lbht_prod_rehearsal_* evidence included).

Checks: guards, inherited local-mode settings ignored (regression for the BETA-09B.1 failure),
Inspect, Backup (manifest columns and content fingerprints), tampered backup refused, Rehearse,
wrong confirmation phrase changes nothing, injected content change detected, Migrate, re-run
no-op, legacy drafts unowned. Exit code 0 only if every check passes.
Run:
  & ".\frontend\scripts\Test-LbhtDatabaseReleaseTooling.ps1"
#>
[CmdletBinding()]
param(
  [string]$PgBin = 'D:\Program Files\PostgreSQL\17\bin',
  [int]$LocalPort = 55432,
  [string]$LocalUser = 'postgres',
  [switch]$KeepArtifacts,
  # Optional, for unattended runs against a disposable test server; normally the password is prompted.
  [Security.SecureString]$LocalPassword
)
$ErrorActionPreference = 'Stop'
$Release = Join-Path $PSScriptRoot 'Invoke-LbhtProductionDatabaseRelease.ps1'
$RepositoryRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Python = Join-Path $RepositoryRoot 'venv\Scripts\python.exe'
$Psql = Join-Path $PgBin 'psql.exe'; $CreateDb = Join-Path $PgBin 'createdb.exe'; $DropDb = Join-Path $PgBin 'dropdb.exe'; $PgRestore = Join-Path $PgBin 'pg_restore.exe'
$DisposablePattern = '^lbht_tooling_(validation|restore)_\d{14}$'
$DatabaseEnvironmentNames = @('DATABASE_URL', 'PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGSSLMODE', 'PGSERVICE', 'PGOPTIONS', 'LBHT_LOCAL_DATABASE_MODE', 'LBHT_LOCAL_DATABASE_HOST', 'LBHT_LOCAL_DATABASE_PORT', 'LBHT_LOCAL_DATABASE_NAME', 'LBHT_LOCAL_DATABASE_USER', 'LBHT_LOCAL_DATABASE_PASSWORD', 'LBHT_LOCAL_DATABASE_DISCOVERY')
$Inherited = @{}
foreach ($name in $DatabaseEnvironmentNames) { $value = [Environment]::GetEnvironmentVariable($name, 'Process'); if ($null -ne $value) { $Inherited[$name] = $value } }
foreach ($name in $DatabaseEnvironmentNames) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
if ($Inherited.Count) { Write-Host "Cleared inherited database settings for this run: $(($Inherited.Keys | Sort-Object) -join ', ') (values not shown; restored at the end)." -ForegroundColor Yellow }

$Work = Join-Path $env:TEMP ('lbht-tooling-validation-' + (Get-Date -Format 'yyyyMMddHHmmss'))
$results = New-Object System.Collections.Generic.List[object]
$createdDatabases = New-Object System.Collections.Generic.List[string]
function Add-Result([string]$Name, [bool]$Ok, [string]$Detail = '') { $results.Add([pscustomobject]@{ Check = $Name; Result = $(if ($Ok) { 'PASS' } else { 'FAIL' }); Detail = $Detail }) }
$Password = $null

function Use-Local([string]$Database) {
  if ($Database -ne 'postgres' -and $Database -notmatch $DisposablePattern) { throw "Refusing to connect to '$Database': the harness only uses disposable lbht_tooling_* databases." }
  foreach ($name in $DatabaseEnvironmentNames) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
  $env:PGHOST = '127.0.0.1'; $env:PGPORT = [string]$LocalPort; $env:PGUSER = $LocalUser; $env:PGPASSWORD = $Password; $env:PGSSLMODE = 'disable'; $env:PGDATABASE = $Database
  $env:DATABASE_URL = "postgresql+psycopg2://${LocalUser}:$([Uri]::EscapeDataString($Password))@127.0.0.1:$LocalPort/$Database"
}
# BETA-09B.1 correction (PowerShell 5.1): with $ErrorActionPreference = 'Stop', a native
# command's stderr line (Alembic INFO logs, pg_restore warnings, psql notices) becomes a
# terminating error whenever the output is captured or redirected. Every native command
# therefore runs through Invoke-Native: errors are set to Continue for that call only,
# stdout and stderr are returned as plain strings, and success is judged ONLY by the exit
# code. A hashtable is returned so no array is unrolled into a scalar.
function Invoke-Native([string]$FilePath, [string[]]$Arguments, [switch]$Show) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $out = New-Object System.Collections.Generic.List[string]
  $err = New-Object System.Collections.Generic.List[string]
  try {
    & $FilePath @Arguments 2>&1 | ForEach-Object {
      if ($_ -is [System.Management.Automation.ErrorRecord]) { $line = [string]$_.Exception.Message; $err.Add($line) } else { $line = [string]$_; $out.Add($line) }
      if ($Show) { Write-Host $line }
    }
    $code = $LASTEXITCODE
  } finally { $ErrorActionPreference = $previous }
  return @{ ExitCode = $code; Lines = $out.ToArray(); Errors = $err.ToArray() }
}

# PowerShell 5.1: a single output line arrives as a [string]; always re-wrap with @() and read
# single values only through Get-LocalValue (exactly one row, trimmed [string]).
function Get-LocalValue([string]$Database, [string]$Sql) { $rows = @(Invoke-Sql $Database $Sql); if ($rows.Count -ne 1) { throw "Expected one row from $Database, found $($rows.Count)." }; return ([string]$rows[0]).Trim() }
function Invoke-Sql([string]$Database, [string]$Sql) { Use-Local $Database; $r = Invoke-Native $Psql @('-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', $Sql); if ($r.ExitCode -ne 0) { throw "SQL failed on ${Database}: $(@($r.Errors) + @($r.Lines) | Where-Object { $_ } | Select-Object -Last 1)" }; return @($r.Lines | Where-Object { $_ }) }
function Drop-Disposable([string]$Database) { if ($Database -notmatch $DisposablePattern) { throw "Refusing to drop '$Database'." }; Use-Local 'postgres'; return ((Invoke-Native $DropDb @('--if-exists', $Database)).ExitCode -eq 0) }
function Invoke-Release([hashtable]$Arguments, [hashtable]$ExtraEnvironment = @{}) {
  # Always pass this harness's server settings, so the release script never falls back to its defaults.
  $Arguments = $Arguments.Clone(); $Arguments['LocalPort'] = $LocalPort; $Arguments['LocalUser'] = $LocalUser; $Arguments['PgBin'] = $PgBin
  Use-Local 'postgres'  # validation mode reads the inherited local password from PGPASSWORD
  foreach ($key in $ExtraEnvironment.Keys) { [Environment]::SetEnvironmentVariable($key, $ExtraEnvironment[$key], 'Process') }
  $global:LASTEXITCODE = 0
  $text = ''
  try { $text = (& $Release @Arguments *>&1 | Out-String -Width 4096); $code = $LASTEXITCODE } catch { $text += $_.Exception.Message; $code = 1 }
  $stopped = ([regex]::Match($text, 'STOPPED: ([^\r\n]+)')).Groups[1].Value
  return @{ Ok = ($code -eq 0); Message = $(if ($stopped) { $stopped } else { $text.Trim().Split("`n")[-1] }); Text = $text }
}
$FixtureSql = @"
INSERT INTO teams (id, name, qb, rb, wr, te, ot, iol, de, dt, lb, cb, s, year) VALUES
 (1, 'Validation Team A', 1,2,3,4,5,6,7,8,9,10,11, 2026), (2, 'Validation Team B', 2,3,4,5,6,7,8,9,10,11,1, 2026);
INSERT INTO players (id, name, position, college, rank, year) VALUES
 (1, 'Validation Prospect One', 'QB', 'Fixture U', 1, 2027), (2, 'Validation Prospect Two', 'WR', 'Fixture State', 2, 2027), (3, 'Validation Prospect Three', 'CB', 'Fixture Tech', 3, 2027);
INSERT INTO draft_picks (id, pick_number, round, year, current_team_id, original_team_id) VALUES (1, 1, 1, 2027, 1, 1), (2, 2, 1, 2027, 2, 2);
INSERT INTO mock_drafts (id, name, num_rounds, year) VALUES (1, 'Validation Draft', 1, 2027);
INSERT INTO user_controlled_teams (id, mock_draft_id, team_id) VALUES (1, 1, 1);
INSERT INTO mock_draft_picks (id, mock_draft_id, player_id, team_id, draft_pick_id, original_team_id) VALUES (1, 1, 1, 1, 1, 1), (2, 1, NULL, 2, 2, 2);
SELECT setval(pg_get_serial_sequence('teams', 'id'), 2), setval(pg_get_serial_sequence('players', 'id'), 3), setval(pg_get_serial_sequence('draft_picks', 'id'), 2), setval(pg_get_serial_sequence('mock_drafts', 'id'), 1), setval(pg_get_serial_sequence('user_controlled_teams', 'id'), 1), setval(pg_get_serial_sequence('mock_draft_picks', 'id'), 2);
"@
# Creates a disposable database at 20260807_4g with the labeled fixtures, plus optional extra SQL
# (used to reproduce the production schema found in BETA-09B.1).
function New-FixtureDatabase([string]$ExtraSql = '') {
  $name = New-ValidationName
  Use-Local 'postgres'; if ((Invoke-Native $CreateDb @($name)).ExitCode -ne 0) { throw "Could not create $name" }; $createdDatabases.Add($name)
  Use-Local $name
  foreach ($variable in $DatabaseEnvironmentNames | Where-Object { $_ -like 'LBHT_LOCAL_DATABASE_*' }) { if ([Environment]::GetEnvironmentVariable($variable, 'Process')) { throw "$variable unexpectedly set before Alembic." } }
  Push-Location $RepositoryRoot; try { $alembic = Invoke-Native $Python @('-m', 'alembic', 'upgrade', '20260807_4g'); if ($alembic.ExitCode -ne 0) { throw "alembic upgrade 20260807_4g failed: $(@($alembic.Errors) | Select-Object -Last 1)" } } finally { Pop-Location }
  Invoke-Sql $name $FixtureSql | Out-Null
  if ($ExtraSql) { Invoke-Sql $name $ExtraSql | Out-Null }
  return $name
}
function Invoke-Alembic-Local([string]$Database, [string[]]$Arguments) { Use-Local $Database; Push-Location $RepositoryRoot; try { return (Invoke-Native $Python (@('-m', 'alembic') + $Arguments)) } finally { Pop-Location } }
# V24: the release backend maps mock_drafts.variation_epoch (b13e5a7c9d21), so it is checked on the BETA-13 head; on
# a3c5e7f9b2d4 it cannot run (this is why production migrates before the backend deploy).
function Test-Ownership([string]$Database) { $up = Invoke-Alembic-Local $Database @('upgrade', 'c6e8a0b2d4f6'); if ($up.ExitCode -ne 0) { return @{ Ok = $false; Summary = 'upgrade to c6e8a0b2d4f6 failed' } }; Use-Local $Database; $r = Invoke-Native $Python @((Join-Path $RepositoryRoot 'backend\scripts\validate_beta09b1_ownership_compat.py')); $summary = [string](@($r.Lines) | Where-Object { $_ -match 'passed' } | Select-Object -Last 1); if ($r.ExitCode -ne 0) { $summary += ' | exit ' + $r.ExitCode + ' | ' + [string](@($r.Errors) + @($r.Lines) | Where-Object { $_ } | Select-Object -Last 1) }; return @{ Ok = ($r.ExitCode -eq 0); Summary = $summary } }
function New-ValidationName { Start-Sleep -Seconds 1; return 'lbht_tooling_validation_' + (Get-Date -Format 'yyyyMMddHHmmss') }

try {
  New-Item -ItemType Directory -Force -Path $Work | Out-Null
  $secure = if ($LocalPassword) { $LocalPassword } else { Read-Host 'Local non-production PostgreSQL password' -AsSecureString }
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $Password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }

  # 0. Leftovers from earlier runs (exact disposable pattern only).
  $leftovers = @(Invoke-Sql 'postgres' "SELECT datname FROM pg_database WHERE datname LIKE 'lbht\_tooling\_%' ORDER BY 1;" | Where-Object { $_ -match $DisposablePattern })
  $dropped = @($leftovers | Where-Object { Drop-Disposable $_ })
  Add-Result 'Leftover disposable databases from earlier runs removed' ($dropped.Count -eq $leftovers.Count) $(if ($leftovers.Count) { "removed: $($leftovers -join ', ')" } else { 'none found' })

  # 1. Validation database at production's expected revision, with labeled fixtures.
  $db = New-FixtureDatabase
  $rev = (Get-LocalValue $db 'SELECT version_num FROM alembic_version;')
  Add-Result 'Alembic child reached the new validation database (20260807_4g + fixtures)' ($rev -eq '20260807_4g') $db

  # 2. Guards.
  $r = Invoke-Release @{ Mode = 'Inspect'; ValidationConfirmation = 'x' }
  Add-Result 'Validation-only option refused without a validation database (nonzero exit)' (-not $r.Ok -and $r.Message -match 'Validation-only') $r.Message
  $r = Invoke-Release @{ Mode = 'Inspect'; ValidationDatabase = 'lbht_g4_12b_final_recovery' }
  Add-Result 'Protected local database refused as a validation target (nonzero exit)' (-not $r.Ok -and $r.Message -match 'must match') $r.Message

  # 3. Regression: inherited local-mode settings naming the protected database are ignored and restored.
  $planted = @{ LBHT_LOCAL_DATABASE_MODE = 'true'; LBHT_LOCAL_DATABASE_HOST = '127.0.0.1'; LBHT_LOCAL_DATABASE_PORT = [string]$LocalPort; LBHT_LOCAL_DATABASE_NAME = 'lbht_g4_12b_final_recovery'; LBHT_LOCAL_DATABASE_USER = 'postgres' }
  $r = Invoke-Release @{ Mode = 'Inspect'; ValidationDatabase = $db } $planted
  $restored = ($env:LBHT_LOCAL_DATABASE_NAME -eq 'lbht_g4_12b_final_recovery' -and $env:LBHT_LOCAL_DATABASE_MODE -eq 'true')
  Add-Result 'Inherited local-mode settings (protected database name) are ignored' ($r.Ok -and $r.Text -match 'Ignoring inherited database settings') $r.Message
  Add-Result 'Inherited settings restored for the window afterwards' $restored ''
  foreach ($key in $planted.Keys) { Remove-Item "Env:$key" -ErrorAction SilentlyContinue }

  # 4. Inspect and Backup.
  $r = Invoke-Release @{ Mode = 'Inspect'; ValidationDatabase = $db }; Add-Result 'Inspect (read-only) passes' $r.Ok $r.Message
  $r = Invoke-Release @{ Mode = 'Backup'; ValidationDatabase = $db; BackupDirectory = $Work }; Add-Result 'Backup passes (dump, listing, manifest)' $r.Ok $r.Message
  $backup = Get-ChildItem -LiteralPath $Work -Filter '*.dump' | Sort-Object LastWriteTime | Select-Object -Last 1
  $manifest = if ($backup) { Get-Content -Raw -LiteralPath "$($backup.FullName).manifest.json" | ConvertFrom-Json } else { $null }
  Add-Result 'Manifest records columns and content fingerprints' ($null -ne $manifest -and $manifest.columns.players -match 'name' -and $manifest.fingerprints.players -match '^3\|[0-9a-f]{32}$') "$(if ($manifest) { $manifest.fingerprints.players })"
  if (-not $backup) { throw 'No backup was produced; later checks cannot run.' }

  # 5. Tampered backup is refused.
  $tampered = Join-Path $Work 'tampered.dump'; Copy-Item -LiteralPath $backup.FullName -Destination $tampered; Copy-Item -LiteralPath "$($backup.FullName).manifest.json" -Destination "$tampered.manifest.json"
  $bytes = [IO.File]::ReadAllBytes($tampered); $bytes[$bytes.Length - 10] = $bytes[$bytes.Length - 10] -bxor 0xFF; [IO.File]::WriteAllBytes($tampered, $bytes)
  $r = Invoke-Release @{ Mode = 'Rehearse'; ValidationDatabase = $db; BackupFile = $tampered }
  Add-Result 'Tampered backup refused (SHA-256 mismatch, nonzero exit)' (-not $r.Ok -and $r.Message -match 'SHA-256') $r.Message

  # 6. Rehearse: restore, integrity, Alembic target confirmation, full chain on the restored copy.
  $before = @(Invoke-Sql 'postgres' "SELECT datname FROM pg_database WHERE datname LIKE 'lbht\_tooling\_restore\_%';")
  $r = Invoke-Release @{ Mode = 'Rehearse'; ValidationDatabase = $db; BackupFile = $backup.FullName }
  Add-Result 'Rehearse passes (restore integrity, Alembic target confirmed, 20260807_4g -> a3c5e7f9b2d4)' ($r.Ok -and $r.Text -match 'Alembic target confirmed') $r.Message
  @(Invoke-Sql 'postgres' "SELECT datname FROM pg_database WHERE datname LIKE 'lbht\_tooling\_restore\_%';") | Where-Object { $before -notcontains $_ -and $_ -match $DisposablePattern } | ForEach-Object { $createdDatabases.Add($_) }

  # 7. Migrate: wrong phrase changes nothing.
  $r = Invoke-Release @{ Mode = 'Migrate'; ValidationDatabase = $db; ValidationConfirmation = 'wrong phrase' }
  $rev = (Get-LocalValue $db 'SELECT version_num FROM alembic_version;')
  Add-Result 'Wrong confirmation phrase: nothing changed (nonzero exit)' (-not $r.Ok -and $rev -eq '20260807_4g') "revision $rev"

  # 8. Content-change detection on a second copy restored from the same backup.
  $db2 = New-ValidationName
  Use-Local 'postgres'; if ((Invoke-Native $CreateDb @($db2)).ExitCode -ne 0) { throw "Could not create $db2" }; $createdDatabases.Add($db2)
  Use-Local $db2; Invoke-Native $PgRestore @('--no-owner', '--no-privileges', '--dbname', $db2, $backup.FullName) | Out-Null
  $r = Invoke-Release @{ Mode = 'Migrate'; ValidationDatabase = $db2; ValidationConfirmation = 'MIGRATE VALIDATION 20260807_4g TO a3c5e7f9b2d4'; ValidationInjectContentChange = $true }
  Add-Result 'Changed record content detected with counts and ids unchanged (nonzero exit)' (-not $r.Ok -and $r.Message -match 'Protected table players changed') $r.Message

  # 9. Migrate passes with the exact phrase; a re-run is a no-op.
  $r = Invoke-Release @{ Mode = 'Migrate'; ValidationDatabase = $db; ValidationConfirmation = 'MIGRATE VALIDATION 20260807_4g TO a3c5e7f9b2d4' }
  $rev = (Get-LocalValue $db 'SELECT version_num FROM alembic_version;')
  Add-Result 'Migrate passes (Alembic target confirmed, contents unchanged, new tables present)' ($r.Ok -and $rev -eq 'a3c5e7f9b2d4' -and $r.Text -match 'Alembic target confirmed') "revision $rev $($r.Message)"
  $r = Invoke-Release @{ Mode = 'Migrate'; ValidationDatabase = $db; ValidationConfirmation = 'MIGRATE VALIDATION 20260807_4g TO a3c5e7f9b2d4' }
  Add-Result 'Re-running Migrate at the target is a no-op' $r.Ok $r.Message
  $unowned = (Get-LocalValue $db 'SELECT count(*) FROM mock_drafts WHERE owner_user_id IS NULL;')
  Add-Result 'Existing drafts have no owner after migration (legacy protection)' ($unowned -eq '1') "unowned drafts: $unowned"

  # 10. BETA-09B.1 regression: production-shaped schema (uuid owner_user_id + same-named index added
  #     outside Alembic) plus unrelated objects (another schema with a policy and a function, and a
  #     non-MDS public table). Migrate must keep the existing column, change nothing outside the
  #     release scope, and ownership must work on the uuid column.
  $prodShape = New-FixtureDatabase @"
ALTER TABLE mock_drafts ADD COLUMN owner_user_id uuid;
COMMENT ON COLUMN mock_drafts.owner_user_id IS 'Verified LBHT Supabase Auth UUID; NULL denotes legacy unowned draft';
CREATE INDEX ix_mock_drafts_owner_user_id ON mock_drafts USING btree (owner_user_id);
CREATE SCHEMA boundary_fixture;
CREATE TABLE boundary_fixture.ledger (id integer PRIMARY KEY, note text NOT NULL);
ALTER TABLE boundary_fixture.ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY ledger_read ON boundary_fixture.ledger FOR SELECT TO PUBLIC USING (true);
CREATE FUNCTION boundary_fixture.ping() RETURNS integer LANGUAGE sql AS 'SELECT 1';
CREATE TABLE public.research_sources_fixture (id integer PRIMARY KEY, title text);
"@
  $r = Invoke-Release @{ Mode = 'Migrate'; ValidationDatabase = $prodShape; ValidationConfirmation = 'MIGRATE VALIDATION 20260807_4g TO a3c5e7f9b2d4' }
  Add-Result 'Production-shaped schema: Migrate passes (existing uuid column and index verified, not re-added)' ($r.Ok -and $r.Text -match 'Pre-existing mock_drafts.owner_user_id verified compatible' -and $r.Text -match 'Objects outside the release scope unchanged') $r.Message
  $definition = Get-LocalValue $prodShape "SELECT format_type(a.atttypid, a.atttypmod) || '|' || coalesce(col_description(c.oid, a.attnum), '') FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid WHERE c.relname = 'mock_drafts' AND a.attname = 'owner_user_id';"
  Add-Result 'Production-shaped schema: column kept as uuid with its original comment' ($definition -eq 'uuid|Verified LBHT Supabase Auth UUID; NULL denotes legacy unowned draft') $definition
  $o = Test-Ownership $prodShape
  Add-Result 'Production-shaped schema: ownership works on the uuid column (owner 200, others 404, legacy hidden)' $o.Ok $o.Summary
  $down = Invoke-Alembic-Local $prodShape @('downgrade', 'f1a7c3d9e2b4')
  $kept = Get-LocalValue $prodShape "SELECT count(*) FROM information_schema.columns WHERE table_name = 'mock_drafts' AND column_name = 'owner_user_id';"
  Add-Result 'Production-shaped schema: downgrade keeps the pre-existing ownership column' ($down.ExitCode -eq 0 -and $kept -eq '1') "exit $($down.ExitCode); column present: $kept"

  # 11. Incompatible pre-existing column must fail closed and change nothing.
  $incompatible = New-FixtureDatabase 'ALTER TABLE mock_drafts ADD COLUMN owner_user_id integer;'
  $r = Invoke-Release @{ Mode = 'Migrate'; ValidationDatabase = $incompatible; ValidationConfirmation = 'MIGRATE VALIDATION 20260807_4g TO a3c5e7f9b2d4' }
  $rev = Get-LocalValue $incompatible 'SELECT version_num FROM alembic_version;'
  $tables = Get-LocalValue $incompatible "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('draft_capital_assets', 'draft_result_shares', 'lbht_promotions');"
  Add-Result 'Incompatible existing owner_user_id (integer): fails closed, nothing changed' (-not $r.Ok -and $r.Text -match 'not compatible' -and $rev -eq '20260807_4g' -and $tables -eq '0') "revision $rev; release tables $tables"

  # 12. Clean predecessor schema: ownership on the migration-created varchar(36) column; downgrade
  #     removes only the column this migration created (marker comment, no owners).
  $o = Test-Ownership $db
  Add-Result 'Clean schema: ownership works on the migration-created varchar(36) column' $o.Ok $o.Summary
  $down = Invoke-Alembic-Local $db @('downgrade', 'f1a7c3d9e2b4')
  $gone = Get-LocalValue $db "SELECT count(*) FROM information_schema.columns WHERE table_name = 'mock_drafts' AND column_name = 'owner_user_id';"
  Add-Result 'Clean schema: downgrade removes only the column this migration created' ($down.ExitCode -eq 0 -and $gone -eq '0') "exit $($down.ExitCode); column present: $gone"

  # 13. Restore-error classification (the release script's own function, offline fixtures).
  $ast = [System.Management.Automation.Language.Parser]::ParseFile($Release, [ref]$null, [ref]$null)
  $sb = ($ast.FindAll({ param($n) ($n -is [System.Management.Automation.Language.AssignmentStatementAst] -and $n.Left.Extent.Text -in '$SupabasePlatformRoles', '$SupabaseOnlyExtensions', '$ProtectedTables', '$NewTables', '$ReleaseScopeTables') -or ($n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Get-RestoreErrorClassification') }, $true) | ForEach-Object { $_.Extent.Text }) -join "`n"
  . ([scriptblock]::Create($sb))
  $allowed = @(
    'pg_restore: error: could not execute query: ERROR:  role "anon" does not exist', 'Command was: CREATE POLICY p1 ON fid.t FOR SELECT TO anon USING (true);',
    'pg_restore: error: could not execute query: ERROR:  role "fid_function_owner" does not exist', 'Command was: CREATE POLICY p2 ON fid.t TO fid_function_owner;',
    'pg_restore: error: could not execute query: ERROR:  role "fie_research_acceptance_ro" does not exist', 'Command was: CREATE POLICY p3 ON public.research_sources FOR SELECT TO fie_research_acceptance_ro;',
    'pg_restore: error: could not execute query: ERROR:  extension "supabase_vault" is not available', 'Command was: CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA vault;',
    'pg_restore: error: could not execute query: ERROR:  relation "vault.secrets" does not exist', 'Command was: COPY vault.secrets (id) FROM stdin;',
    'pg_restore: warning: errors ignored on restore: 5')
  $c = Get-RestoreErrorClassification $allowed
  Add-Result 'Restore classification: Supabase/FID/FIE role, extension and Vault skips are recognized' ($c.Total -eq 5 -and $c.Unknown.Count -eq 0) "total $($c.Total), unclassified $($c.Unknown.Count)"
  $blocked = @(
    'pg_restore: error: could not execute query: ERROR:  role "anon" does not exist', 'Command was: CREATE POLICY p ON public.mock_drafts TO anon;',
    'pg_restore: error: could not execute query: ERROR:  role "unexpected_role" does not exist', 'Command was: CREATE POLICY p ON fid.t TO unexpected_role;',
    'pg_restore: error: could not execute query: ERROR:  duplicate key value violates unique constraint "x"', 'Command was: COPY public.research_sources (id) FROM stdin;')
  $c = Get-RestoreErrorClassification $blocked
  Add-Result 'Restore classification: MDS-table, unknown-role and data errors fail closed' ($c.Unknown.Count -eq 3) "unclassified $($c.Unknown.Count) of $($c.Total)"
}
catch { Add-Result 'Harness error' $false $_.Exception.Message }
finally {
  if (-not $KeepArtifacts -and $Password) {
    foreach ($name in $createdDatabases) { try { if (-not (Drop-Disposable $name)) { Add-Result "Cleanup: drop $name" $false 'dropdb failed' } } catch { Add-Result "Cleanup: drop $name" $false $_.Exception.Message } }
  } elseif ($KeepArtifacts) { Write-Host "Kept: databases $($createdDatabases -join ', '); files in $Work" }
  if (-not $KeepArtifacts) { Remove-Item -LiteralPath $Work -Recurse -Force -ErrorAction SilentlyContinue }
  foreach ($name in $DatabaseEnvironmentNames) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
  foreach ($name in $Inherited.Keys) { [Environment]::SetEnvironmentVariable($name, $Inherited[$name], 'Process') }
  $Password = $null
}
$results | Format-Table -AutoSize -Wrap | Out-String -Width 220 | Write-Host
$failed = @($results | Where-Object Result -eq 'FAIL').Count
Write-Host ("Database release tooling validation: {0}/{1} passed" -f ($results.Count - $failed), $results.Count) -ForegroundColor $(if ($failed) { 'Red' } else { 'Green' })
exit $(if ($failed -or $results.Count -eq 0) { 1 } else { 0 })
