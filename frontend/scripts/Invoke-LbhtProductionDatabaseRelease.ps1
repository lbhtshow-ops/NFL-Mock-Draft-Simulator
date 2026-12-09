<#
LBHT MDS BETA-09: production database release procedure (Windows PowerShell 5.1).
PREPARED IN BETA-09A, HARDENED IN BETA-09B.1. RUN AGAINST PRODUCTION ONLY WITH THE
OWNER'S EXPLICIT AUTHORIZATION FOR EACH MODE.

Modes (run in this order; each stops on the first failure):
  Inspect   Read-only. Alembic revision + protected-table content fingerprints.
  Backup    Read-only on the source. pg_dump (custom format) + SHA-256 + pg_restore
            --list + manifest (revision, protected columns, content fingerprints).
  Rehearse  LOCAL ONLY. Restores the backup into a NEW disposable local database,
            verifies its content fingerprints against the manifest, runs the full
            migration chain there and verifies the protected contents are unchanged.
  Migrate   WRITES TO THE TARGET. alembic upgrade after a fresh revision and fingerprint
            read, only from the expected start revision, only with a typed confirmation;
            then verifies the target revision, unchanged protected contents and new tables.

Content fingerprints (BETA-09B.1): for each protected table, the row count plus an MD5
over every row's full contents (all columns that existed before the migration, ordered
by id). A changed value in any pre-existing column is detected, not only changed counts
or ids. Columns added by the migration are deliberately excluded from the comparison.

Validation mode (BETA-09B.1): -ValidationDatabase <lbht_tooling_validation_YYYYMMDDHHMMSS>
runs every mode against that LOCAL database instead of production (127.0.0.1 only; the
name pattern is enforced). Used by Test-LbhtDatabaseReleaseTooling.ps1. In validation
mode only: -ValidationConfirmation supplies the typed phrase and
-ValidationInjectContentChange alters one protected value after the upgrade to prove
the content check stops the run.

Secrets: the production DATABASE_URL and the local PostgreSQL password are entered at
hidden prompts (or, for the local password, inherited from a harness in this process),
never printed, logged or written to disk, and cleared at the end.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][ValidateSet('Inspect', 'Backup', 'Rehearse', 'Migrate')][string]$Mode,
  [string]$PgBin = 'D:\Program Files\PostgreSQL\17\bin',
  [string]$BackupDirectory = 'D:\LBHT\MDS Production Backups',
  [string]$BackupFile,
  [string]$ExpectedStartRevision = '20260807_4g',
  [string]$TargetRevision = 'a3c5e7f9b2d4',
  [int]$LocalPort = 55432,
  [string]$LocalUser = 'postgres',
  [string]$ValidationDatabase,
  [string]$ValidationConfirmation,
  [switch]$ValidationInjectContentChange
)

$ErrorActionPreference = 'Stop'
$RepositoryRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Python = Join-Path $RepositoryRoot 'venv\Scripts\python.exe'
$ProtectedTables = @('teams', 'players', 'draft_picks', 'mock_drafts', 'mock_draft_picks', 'user_controlled_teams')
$NewTables = @('draft_capital_assets', 'draft_ownership_baselines', 'draft_transactions', 'draft_transaction_assets', 'lbht_promotions', 'scouting_contributor_organizations', 'scouting_contributors', 'contributor_scouting_reports', 'contributor_scouting_report_revisions', 'contributor_evidence_submissions', 'contributor_scouting_audit', 'draft_result_shares')
$KnownChain = @('20260807_4g', 'f8d2c9a71b44', 'a91c7e4d2b10', 'b82d41f0c321', 'c34f1e2a9b01', 'd45a6f3b8c21', 'f1a7c3d9e2b4', 'f2b8d4e0a6c5', 'a3c5e7f9b2d4', 'b13e5a7c9d21', 'c6e8a0b2d4f6', 'e3a9c5d7f1b8')
# BETA-13 (V24): b13e5a7c9d21 adds mock_drafts.variation_epoch (NOT NULL DEFAULT 0); c6e8a0b2d4f6 creates
# fie_prospect_fact_projections (RLS on, closed to the Data API roles). That table is MDS-owned, so it is in the
# release scope (fingerprinted as a release table, not as an outside object). Both are required only when the
# target is at or beyond the revision that creates them, so the BETA-11 path (target a3c5e7f9b2d4) is unchanged.
$Beta13ReleaseTables = @('fie_prospect_fact_projections')
$TargetIndex = [array]::IndexOf($KnownChain, $TargetRevision)
$StartIndex = [array]::IndexOf($KnownChain, $ExpectedStartRevision)
$RequiresEpochColumn = $TargetIndex -ge [array]::IndexOf($KnownChain, 'b13e5a7c9d21')
if ($TargetIndex -ge [array]::IndexOf($KnownChain, 'c6e8a0b2d4f6')) { $NewTables = @($NewTables + $Beta13ReleaseTables) }
# V25.5: e3a9c5d7f1b8 creates draft_evaluation_snapshots (insert-only durable grades; RLS on, closed to the Data API
# roles). Required only when the target is at or beyond it, so every earlier path is unchanged. Package D's
# d7f1b3c5e9a2 must follow it in the chain (its down_revision is repointed to e3a9c5d7f1b8 when Package D merges).
$V255ReleaseTables = @('draft_evaluation_snapshots')
if ($TargetIndex -ge [array]::IndexOf($KnownChain, 'e3a9c5d7f1b8')) { $NewTables = @($NewTables + $V255ReleaseTables) }
$Validation = -not [string]::IsNullOrWhiteSpace($ValidationDatabase)
$TargetLabel = if ($Validation) { 'Validation database' } else { 'Production' }

$script:StopReported = $false
function Stop-Release([string]$Message) { Write-Host "STOPPED: $Message" -ForegroundColor Red; $script:StopReported = $true; throw $Message }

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
# Guards that run before any connection or environment change: report and exit 1 cleanly.
function Exit-Early([string]$Message) { Write-Host "STOPPED: $Message" -ForegroundColor Red; exit 1 }
if ($Validation -and $ValidationDatabase -notmatch '^lbht_tooling_validation_\d{14}$') { Exit-Early 'Validation database names must match lbht_tooling_validation_YYYYMMDDHHMMSS.' }
if (-not $Validation -and ($ValidationConfirmation -or $ValidationInjectContentChange)) { Exit-Early 'Validation-only options cannot be used against production.' }
if ($TargetIndex -lt 0 -or $StartIndex -lt 0 -or $StartIndex -ge $TargetIndex) { Exit-Early "Start $ExpectedStartRevision and target $TargetRevision must both be on the known release chain, start before target." }
foreach ($tool in 'pg_dump.exe', 'pg_restore.exe', 'psql.exe', 'createdb.exe') { if (-not (Test-Path -LiteralPath (Join-Path $PgBin $tool))) { Exit-Early "$tool not found in $PgBin" } }
$PgDump = Join-Path $PgBin 'pg_dump.exe'; $PgRestore = Join-Path $PgBin 'pg_restore.exe'; $Psql = Join-Path $PgBin 'psql.exe'; $CreateDb = Join-Path $PgBin 'createdb.exe'
if (-not (Test-Path -LiteralPath $Python)) { Exit-Early "Repository venv not found: $Python" }
if ($Validation -and $BackupDirectory -eq 'D:\LBHT\MDS Production Backups') { $BackupDirectory = Join-Path $env:TEMP 'lbht-tooling-validation' }
# BETA-09B.1 correction: a PowerShell window that previously ran Start-P27LocalFunctionalTest.ps1
# keeps LBHT_LOCAL_DATABASE_MODE / _HOST / _NAME (the protected local database) in its environment.
# backend/database.py and alembic/env.py honor those variables, so an inherited value could point
# Alembic at a different database than this script verifies. Every database-related variable is
# therefore captured and cleared before anything runs, the target is set explicitly, and the
# original values are restored for the window when the script ends. Values are never printed.
$DatabaseEnvironmentNames = @('DATABASE_URL', 'PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGSSLMODE', 'PGSERVICE', 'PGOPTIONS', 'LBHT_LOCAL_DATABASE_MODE', 'LBHT_LOCAL_DATABASE_HOST', 'LBHT_LOCAL_DATABASE_PORT', 'LBHT_LOCAL_DATABASE_NAME', 'LBHT_LOCAL_DATABASE_USER', 'LBHT_LOCAL_DATABASE_PASSWORD', 'LBHT_LOCAL_DATABASE_DISCOVERY')
$InheritedEnvironment = @{}
foreach ($name in $DatabaseEnvironmentNames) { $value = [Environment]::GetEnvironmentVariable($name, 'Process'); if ($null -ne $value) { $InheritedEnvironment[$name] = $value } }
$InheritedLocalPassword = $env:PGPASSWORD
$ClearedInherited = @($InheritedEnvironment.Keys | Where-Object { $_ -like 'LBHT_LOCAL_DATABASE_*' -or $_ -eq 'DATABASE_URL' })
foreach ($name in $DatabaseEnvironmentNames) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
if ($ClearedInherited.Count) { Write-Host "Ignoring inherited database settings from this window: $($ClearedInherited -join ', ') (values not shown)." -ForegroundColor Yellow }

function ConvertFrom-Secure([Security.SecureString]$Secure) {
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

function Get-LocalPassword {
  if ($Validation -and -not [string]::IsNullOrEmpty($InheritedLocalPassword)) { return $InheritedLocalPassword }
  return ConvertFrom-Secure (Read-Host 'Local non-production PostgreSQL password' -AsSecureString)
}

function Set-LocalConnection([string]$Database, [string]$Password) {
  $env:PGHOST = '127.0.0.1'; $env:PGPORT = [string]$LocalPort; $env:PGUSER = $LocalUser; $env:PGSSLMODE = 'disable'
  $env:PGPASSWORD = $Password; $env:PGDATABASE = $Database
  $env:DATABASE_URL = "postgresql+psycopg2://${LocalUser}:$([Uri]::EscapeDataString($Password))@127.0.0.1:$LocalPort/$Database"
}

function Set-TargetConnection {
  if ($Validation) {
    Set-LocalConnection $ValidationDatabase (Get-LocalPassword)
    Write-Host "Validation target: 127.0.0.1:$LocalPort/$ValidationDatabase (production is not used)."
    return
  }
  $url = ConvertFrom-Secure (Read-Host 'Production DATABASE_URL (hidden; from the Render service environment)' -AsSecureString)
  $uri = $null
  if (-not [Uri]::TryCreate(($url -replace '^postgres(ql)?(\+psycopg2)?://', 'postgres://'), [UriKind]::Absolute, [ref]$uri)) { Stop-Release 'The DATABASE_URL could not be parsed.' }
  if ($uri.Host -in @('127.0.0.1', 'localhost', '::1')) { Stop-Release 'That is a local database, not production.' }
  $port = if ($uri.Port -gt 0) { $uri.Port } else { 5432 }
  if ($port -eq 6543) { Stop-Release 'Port 6543 is the Supabase transaction pooler. Use the session-mode (5432) or direct connection string for backup and migration.' }
  $userInfo = $uri.UserInfo.Split(':', 2)
  $env:PGHOST = $uri.Host; $env:PGPORT = [string]$port; $env:PGDATABASE = $uri.AbsolutePath.TrimStart('/')
  $env:PGUSER = [Uri]::UnescapeDataString($userInfo[0]); $env:PGPASSWORD = if ($userInfo.Count -gt 1) { [Uri]::UnescapeDataString($userInfo[1]) } else { '' }
  $env:PGSSLMODE = 'require'
  $env:DATABASE_URL = ($url -replace '^postgres://', 'postgresql://')  # SQLAlchemy 2 requires postgresql://
  Write-Host ("Production target: host {0}, port {1}, database {2} (credentials not shown)." -f $env:PGHOST, $env:PGPORT, $env:PGDATABASE)
}

function Clear-Connection { foreach ($name in $DatabaseEnvironmentNames) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue } }
function Restore-InheritedEnvironment { foreach ($name in $InheritedEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name, $InheritedEnvironment[$name], 'Process') } }

function Invoke-ReadOnlySql([string]$Sql) {
  $wrapped = "BEGIN TRANSACTION READ ONLY; $Sql COMMIT;"
  $r = Invoke-Native $Psql @('-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', $wrapped)
  if ($r.ExitCode -ne 0) { Stop-Release "Read-only query failed: $(@($r.Errors) + @($r.Lines) | Where-Object { $_ } | Select-Object -Last 1)" }
  return @($r.Lines | Where-Object { $_ -and $_ -notin @('BEGIN', 'COMMIT') })
}

# BETA-09B.1 correction (PowerShell 5.1): a function's single-line output reaches the caller
# as a [string], not a one-element array, so "$rows[0]" would yield its first [char]. Every
# query result is therefore re-wrapped with @() at the point of use and read only through
# Get-SqlValue, which requires exactly one row and returns a trimmed [string].
function Get-SqlValue([string]$Sql, [switch]$AllowEmpty) {
  $rows = @(Invoke-ReadOnlySql $Sql)
  if ($rows.Count -eq 0 -and $AllowEmpty) { return $null }
  if ($rows.Count -ne 1) { Stop-Release "Expected exactly one result row, found $($rows.Count)." }
  return ([string]$rows[0]).Trim()
}

function Get-Revision {
  $rows = @(Invoke-ReadOnlySql 'SELECT version_num FROM alembic_version;')
  if ($rows.Count -ne 1) { Stop-Release "Expected exactly one alembic_version row, found $($rows.Count)." }
  return ([string]$rows[0]).Trim()
}

# Column lists are captured from the source before any migration and reused afterwards,
# so a column added by the migration never registers as a content change.
function Get-ProtectedColumns {
  $result = [ordered]@{}
  foreach ($table in $ProtectedTables) {
    $columns = Get-SqlValue "SELECT string_agg(quote_ident(column_name), ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '$table';" -AllowEmpty
    if ([string]::IsNullOrWhiteSpace($columns)) { Stop-Release "Protected table $table was not found." }
    if ((',' + $columns + ',') -notmatch ',id,') { Stop-Release "Protected table $table has no id column." }
    $result[$table] = $columns
  }
  return $result
}

function Get-Fingerprints($Columns) {
  $result = [ordered]@{}
  foreach ($table in $ProtectedTables) {
    $cols = [string]$Columns.$table
    if ([string]::IsNullOrWhiteSpace($cols)) { Stop-Release "No recorded column list for $table." }
    $value = Get-SqlValue "SELECT count(*) || '|' || coalesce(md5(string_agg(md5(ROW($cols)::text), '' ORDER BY id)), 'empty') FROM public.$table;"
    if ($value -notmatch '^\d+\|([0-9a-f]{32}|empty)$') { Stop-Release "Unexpected fingerprint format for ${table}." }
    $result[$table] = $value
  }
  return $result
}

function Show-Fingerprints($Fingerprints) { foreach ($key in $Fingerprints.Keys) { Write-Host ("  {0,-24} rows|content-md5 = {1}" -f $key, $Fingerprints[$key]) } }

function Compare-Fingerprints($Before, $After, [string]$Context) {
  foreach ($key in $ProtectedTables) { if ($Before.$key -ne $After.$key) { Stop-Release "Protected table $key changed ($Context): before $($Before.$key) / after $($After.$key)" } }
  Write-Host "Protected tables unchanged ($Context): row counts and full record contents match." -ForegroundColor Green
}

function Assert-NewTables {
  $list = ($NewTables | ForEach-Object { "'$_'" }) -join ','
  $present = [int](Get-SqlValue "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ($list);")
  if ($present -ne $NewTables.Count) { Stop-Release "Expected $($NewTables.Count) release tables, found $present." }
  $owner = [int](Get-SqlValue "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'mock_drafts' AND column_name = 'owner_user_id';")
  if ($owner -ne 1) { Stop-Release 'mock_drafts.owner_user_id is missing.' }
  # BETA-09B.1: ownership safeguards — nullable (legacy drafts stay unowned), no default, compatible type.
  $definition = Get-SqlValue "SELECT format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull::text || '|' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum WHERE n.nspname = 'public' AND c.relname = 'mock_drafts' AND a.attname = 'owner_user_id' AND NOT a.attisdropped;"
  $parts = $definition.Split([char]124)
  if ($parts[0] -notin @('uuid', 'character varying(36)') -or $parts[1] -ne 'false' -or $parts[2] -ne '') { Stop-Release "mock_drafts.owner_user_id has an unsafe definition: $definition" }
  Write-Host "All $($NewTables.Count) release tables present; mock_drafts.owner_user_id is $($parts[0]), nullable, no default." -ForegroundColor Green
  if ($RequiresEpochColumn) {
    $epoch = Get-SqlValue "SELECT format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull::text || '|' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum WHERE c.oid = 'public.mock_drafts'::regclass AND a.attname = 'variation_epoch' AND NOT a.attisdropped;"
    if ($epoch -ne 'integer|true|0') { Stop-Release "mock_drafts.variation_epoch is missing or unexpected: '$epoch' (expected integer, NOT NULL, default 0)." }
    Write-Host 'mock_drafts.variation_epoch present (integer, NOT NULL, default 0).' -ForegroundColor Green
  }
  # BETA-09B.1 (migration a3c5e7f9b2d4): on Supabase every MDS table must be closed to the Data API roles.
  $apiRoles = [int](Get-SqlValue "SELECT count(*) FROM pg_roles WHERE rolname IN ('anon', 'authenticated');")
  if ($apiRoles -eq 0) { Write-Host 'No Supabase Data API roles in this database (local); Data API protection not applicable.' -ForegroundColor Green; return }
  $mds = (@($ProtectedTables + 'alembic_version' + $NewTables) | ForEach-Object { "'$_'" }) -join ','
  $open = Get-SqlValue "SELECT count(*) || '|' || coalesce(string_agg(DISTINCT c.relname, ','), '') FROM pg_class c CROSS JOIN (SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')) r WHERE c.relnamespace = 'public'::regnamespace AND c.relname IN ($mds) AND (NOT c.relrowsecurity OR has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'));"
  if (-not $open.StartsWith('0|')) { Stop-Release "MDS tables reachable through the Supabase Data API: $(($open -split '\|', 2)[1])" }
  Write-Host "All $($ProtectedTables.Count + 1 + $NewTables.Count) MDS tables closed to the Supabase Data API roles (RLS on, no anon/authenticated privilege)." -ForegroundColor Green
}

# BETA-09B.1: everything OUTSIDE the release scope (all other schemas, e.g. fid, auth, storage,
# vault, realtime, plus the non-MDS public tables) is fingerprinted from the catalog: columns,
# indexes, constraints, policies, row-security flags, triggers, functions, types and extensions.
# It must be identical before and after a migration. Catalog reads only; no table contents.
$ReleaseScopeTables = @($ProtectedTables + 'alembic_version' + $NewTables + $Beta13ReleaseTables + $V255ReleaseTables | Select-Object -Unique)
function Get-BoundaryFingerprint {
  $scope = ($ReleaseScopeTables | ForEach-Object { "'$_'" }) -join ','
  $system = "('pg_catalog', 'information_schema', 'pg_toast')"
  $sql = @"
SELECT count(*) || '|' || md5(string_agg(x, E'\n' ORDER BY x)) FROM (
  SELECT 'col|' || n.nspname || '|' || c.relname || '|' || a.attname || '|' || format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull::text || '|' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') AS x
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attnum > 0 AND NOT a.attisdropped AND c.relkind IN ('r', 'p', 'v', 'm', 'f') AND n.nspname NOT IN $system AND n.nspname NOT LIKE 'pg_temp%' AND NOT (n.nspname = 'public' AND c.relname IN ($scope))
  UNION ALL SELECT 'idx|' || schemaname || '|' || tablename || '|' || indexname || '|' || indexdef FROM pg_indexes
    WHERE schemaname NOT IN $system AND NOT (schemaname = 'public' AND tablename IN ($scope))
  UNION ALL SELECT 'con|' || n.nspname || '|' || c.relname || '|' || co.conname || '|' || pg_get_constraintdef(co.oid)
    FROM pg_constraint co JOIN pg_class c ON c.oid = co.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN $system AND NOT (n.nspname = 'public' AND c.relname IN ($scope))
  UNION ALL SELECT 'pol|' || schemaname || '|' || tablename || '|' || policyname || '|' || cmd::text || '|' || array_to_string(roles, ',') || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '') FROM pg_policies
  UNION ALL SELECT 'rls|' || n.nspname || '|' || c.relname || '|' || c.relrowsecurity::text || '|' || c.relforcerowsecurity::text
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN $system AND NOT (n.nspname = 'public' AND c.relname IN ($scope))
  UNION ALL SELECT 'trg|' || n.nspname || '|' || c.relname || '|' || pg_get_triggerdef(t.oid)
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE NOT t.tgisinternal AND n.nspname NOT IN $system AND NOT (n.nspname = 'public' AND c.relname IN ($scope))
  UNION ALL SELECT 'fn|' || n.nspname || '|' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')|' || md5(coalesce(p.prosrc, ''))
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname NOT IN $system
  UNION ALL SELECT 'typ|' || n.nspname || '|' || t.typname || '|' || t.typtype::text
    FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname NOT IN $system AND t.typtype IN ('e', 'd', 'r', 'm')
  UNION ALL SELECT 'ext|' || extname || '|' || extversion FROM pg_extension
  UNION ALL SELECT 'sch|' || nspname FROM pg_namespace WHERE nspname NOT IN $system AND nspname NOT LIKE 'pg_temp%' AND nspname NOT LIKE 'pg_toast_temp%'
) s;
"@
  $value = Get-SqlValue $sql
  if ($value -notmatch '^\d+\|[0-9a-f]{32}$') { Stop-Release 'Unexpected boundary fingerprint format.' }
  return $value
}
function Compare-Boundary([string]$Before, [string]$After, [string]$Context) {
  if ($Before -ne $After) { Stop-Release "Objects outside the release scope changed ($Context): before $Before / after $After" }
  Write-Host "Objects outside the release scope unchanged ($Context): $(($After -split '\|')[0]) catalog entries match." -ForegroundColor Green
}

# BETA-09B.1: pg_restore errors in a local rehearsal are classified, never ignored wholesale.
# Allowed (Supabase-only objects a plain local PostgreSQL cannot provide): policies/grants for
# Supabase platform or LBHT FID/FIE roles that do not exist locally, Supabase-only extensions,
# and Vault objects. Anything else, or any failed statement touching an MDS release table,
# fails the rehearsal closed.
$SupabasePlatformRoles = @('anon', 'authenticated', 'service_role', 'authenticator', 'supabase_admin', 'supabase_auth_admin', 'supabase_storage_admin', 'supabase_functions_admin', 'supabase_realtime_admin', 'supabase_replication_admin', 'supabase_read_only_user', 'dashboard_user', 'pgbouncer', 'pgsodium_keyholder', 'pgsodium_keyiduser', 'pgsodium_keymaker')
$SupabaseOnlyExtensions = @('supabase_vault', 'pgsodium', 'pg_graphql', 'pg_net', 'pgjwt', 'supautils', 'wrappers', 'pg_stat_monitor', 'index_advisor', 'hypopg')
function Get-RestoreErrorClassification([string[]]$StderrLines) {
  $blocks = New-Object System.Collections.Generic.List[string]
  $current = $null
  foreach ($line in $StderrLines) {
    if ($line -match 'pg_restore: error:') { if ($null -ne $current) { $blocks.Add($current) }; $current = $line }
    elseif ($line -match 'errors ignored on restore') { continue }
    elseif ($null -ne $current) { $current += "`n" + $line }
  }
  if ($null -ne $current) { $blocks.Add($current) }
  $mdsPattern = 'public\.(' + (($ReleaseScopeTables | ForEach-Object { [regex]::Escape($_) }) -join '|') + ')\b'
  $summary = [ordered]@{}
  $unknown = New-Object System.Collections.Generic.List[string]
  foreach ($block in $blocks) {
    $command = ([regex]::Match($block, 'Command was: ([^\r\n]+)')).Groups[1].Value
    if ($command -match $mdsPattern) { $unknown.Add('touches an MDS release table: ' + $command.Substring(0, [Math]::Min(120, $command.Length))); continue }
    $class = $null
    if ($block -match 'role "([^"]+)" does not exist') {
      $role = $matches[1]
      if ($SupabasePlatformRoles -contains $role -or $role -match '^(fid|fie)_') { $class = "skipped: object for role '$role' (role not present locally)" }
    } elseif ($block -match 'extension "([^"]+)" is not available') {
      if ($SupabaseOnlyExtensions -contains $matches[1]) { $class = "skipped: Supabase-only extension '$($matches[1])'" }
    } elseif ($command -match '^COMMENT ON EXTENSION (\w+)' -and $SupabaseOnlyExtensions -contains $matches[1]) {
      $class = "skipped: comment on Supabase-only extension '$($matches[1])'"
    } elseif ($block -match 'relation "vault\.[^"]+" does not exist' -or $command -match '^COPY vault\.') {
      $class = 'skipped: Supabase Vault data (vault schema unavailable locally)'
    }
    if ($null -eq $class) { $unknown.Add(($block -split "`n")[0] + ' | ' + $command.Substring(0, [Math]::Min(120, $command.Length))) } else { $summary[$class] = 1 + [int]$summary[$class] }
  }
  return @{ Total = $blocks.Count; Summary = $summary; Unknown = $unknown.ToArray() }
}

# Proves the Alembic child process will reach exactly the server and database this script
# verifies: it must have no local-mode override, and the identity (database name + server
# start time) seen through DATABASE_URL by Python must equal the one psql sees via PG*.
function Assert-AlembicTarget {
  foreach ($name in $DatabaseEnvironmentNames | Where-Object { $_ -like 'LBHT_LOCAL_DATABASE_*' }) { if ([Environment]::GetEnvironmentVariable($name, 'Process')) { Stop-Release "$name is set; Alembic would not use the verified target." } }
  if ([string]::IsNullOrEmpty($env:DATABASE_URL)) { Stop-Release 'DATABASE_URL is not set for the Alembic process.' }
  # Identity: database name + server start time as epoch (independent of client time zone).
  $expected = Get-SqlValue "SELECT current_database() || '|' || extract(epoch FROM pg_postmaster_start_time())::text;"
  $probe = Join-Path $env:TEMP ('lbht-alembic-target-probe-' + [Guid]::NewGuid().ToString('N') + '.py')
  @'
import os, sys
try:
    import sqlalchemy as sa
    url = os.environ["DATABASE_URL"]
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    engine = sa.create_engine(url)
    with engine.connect() as connection:
        print(connection.execute(sa.text("SELECT current_database() || '|' || extract(epoch FROM pg_postmaster_start_time())::text")).scalar())
    engine.dispose()
except Exception as error:  # never echo connection details
    print("PROBE-ERROR " + type(error).__name__)
    sys.exit(1)
'@ | Out-File -FilePath $probe -Encoding ascii
  try { $probeRun = Invoke-Native $Python @($probe); $actual = [string](@($probeRun.Lines) | Select-Object -Last 1); $probeExit = $probeRun.ExitCode } finally { Remove-Item -LiteralPath $probe -Force -ErrorAction SilentlyContinue }
  if ($probeExit -ne 0 -or [string]::IsNullOrWhiteSpace($actual)) { Stop-Release "The Alembic environment could not reach the target ($actual)." }
  if ($actual.Trim() -ne $expected) { Stop-Release 'The Alembic environment points at a different database than the verified target. Nothing was migrated.' }
  Write-Host "Alembic target confirmed: database $($expected.Split([char]124)[0]) on the verified server." -ForegroundColor Green
}

function Invoke-Alembic([string[]]$Arguments) {
  Assert-AlembicTarget
  Push-Location $RepositoryRoot
  try { $run = Invoke-Native $Python (@('-m', 'alembic') + $Arguments) -Show; if ($run.ExitCode -ne 0) { Stop-Release "alembic $($Arguments -join ' ') failed (exit $($run.ExitCode))." } } finally { Pop-Location }
}

$ExitCode = 1
try {
  switch ($Mode) {
    'Inspect' {
      Set-TargetConnection
      $revision = Get-Revision
      Write-Host "$TargetLabel Alembic revision: $revision"
      if ($revision -notin $KnownChain) { Stop-Release "Revision $revision is not on the known release chain; do not migrate. Report it for review." }
      $columns = Get-ProtectedColumns
      Show-Fingerprints (Get-Fingerprints $columns)
      Write-Host "  outside release scope      objects|catalog-md5 = $(Get-BoundaryFingerprint)"
      Write-Host 'Inspect PASS. Nothing was written.' -ForegroundColor Green
    }
    'Backup' {
      Set-TargetConnection
      $revision = Get-Revision
      $columns = Get-ProtectedColumns
      $before = Get-Fingerprints $columns
      New-Item -ItemType Directory -Force -Path $BackupDirectory | Out-Null
      $prefix = if ($Validation) { 'mds-validation' } else { 'mds-production' }
      $file = Join-Path $BackupDirectory ("{0}-{1}-{2}.dump" -f $prefix, $revision, (Get-Date -Format 'yyyyMMdd-HHmmss'))
      $dump = Invoke-Native $PgDump @('--format=custom', '--no-owner', '--no-privileges', '--file', $file) -Show
      if ($dump.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $file)) { Stop-Release "pg_dump failed (exit $($dump.ExitCode))." }
      $list = Invoke-Native $PgRestore @('--list', $file)
      if ($list.ExitCode -ne 0) { Stop-Release 'pg_restore --list could not read the backup.' }
      $listing = @($list.Lines)
      foreach ($table in $ProtectedTables + 'alembic_version') {
        $pattern = 'TABLE DATA public ' + [regex]::Escape($table) + '(\s|$)'
        if (-not ($listing | Select-String -Pattern $pattern)) { Stop-Release "Backup listing has no data entry for $table." }
      }
      $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash
      $manifest = [ordered]@{ file = (Split-Path -Leaf $file); sha256 = $hash; bytes = (Get-Item -LiteralPath $file).Length; revision = $revision; created = (Get-Date).ToString('o'); fingerprintMethod = 'rows|md5(concat(md5(row(pre-migration columns)) ordered by id))'; columns = $columns; fingerprints = $before }
      ($manifest | ConvertTo-Json -Depth 5) | Out-File -FilePath "$file.manifest.json" -Encoding utf8
      Compare-Fingerprints $before (Get-Fingerprints $columns) 'source unchanged during backup'
      Write-Host "Backup PASS: $file`nSHA-256 $hash`nManifest: $file.manifest.json" -ForegroundColor Green
    }
    'Rehearse' {
      if (-not $BackupFile -or -not (Test-Path -LiteralPath $BackupFile)) { Stop-Release 'Pass -BackupFile with a backup made by -Mode Backup.' }
      if (-not (Test-Path -LiteralPath "$BackupFile.manifest.json")) { Stop-Release 'The backup has no manifest.' }
      $manifest = Get-Content -Raw -LiteralPath "$BackupFile.manifest.json" | ConvertFrom-Json
      if ((Get-FileHash -Algorithm SHA256 -LiteralPath $BackupFile).Hash -ne $manifest.sha256) { Stop-Release 'Backup SHA-256 does not match its manifest.' }
      $restoreDb = if ($Validation) { 'lbht_tooling_restore_' + (Get-Date -Format 'yyyyMMddHHmmss') } else { 'lbht_prod_rehearsal_' + (Get-Date -Format 'yyyyMMddHHmmss') }
      Set-LocalConnection 'postgres' (Get-LocalPassword)
      $create = Invoke-Native $CreateDb @($restoreDb) -Show; if ($create.ExitCode -ne 0) { Stop-Release "Could not create local database $restoreDb." }
      Write-Host "Restoring into new disposable local database $restoreDb ..."
      Write-Host 'This is an MDS MIGRATION REHEARSAL on a partial local restore. It is NOT a disaster-recovery restore: Supabase roles, extensions, Vault, privileges and ownership are not reproduced.' -ForegroundColor Yellow
      $restore = Invoke-Native $PgRestore @('--no-owner', '--no-privileges', '--dbname', $restoreDb, $BackupFile)
      $classification = Get-RestoreErrorClassification $restore.Errors
      if ($classification.Total -gt 0) {
        Write-Host "pg_restore reported $($classification.Total) error(s); classification:" -ForegroundColor Yellow
        foreach ($key in $classification.Summary.Keys) { Write-Host ("  {0,4}  {1}" -f $classification.Summary[$key], $key) }
      }
      if ($classification.Unknown.Count) {
        foreach ($item in $classification.Unknown | Select-Object -First 10) { Write-Host "  UNCLASSIFIED: $item" -ForegroundColor Red }
        Stop-Release "$($classification.Unknown.Count) restore error(s) are not Supabase-only skips; the rehearsal cannot be trusted."
      }
      if ($restore.ExitCode -ne 0 -and $classification.Total -eq 0) { Stop-Release "pg_restore failed (exit $($restore.ExitCode)) without classifiable errors." }
      Set-LocalConnection $restoreDb $env:PGPASSWORD
      $restored = Get-Fingerprints $manifest.columns
      Compare-Fingerprints $manifest.fingerprints $restored 'backup integrity: restored copy vs manifest'
      $start = Get-Revision; if ($start -ne $ExpectedStartRevision) { Stop-Release "Restored revision $start, expected $ExpectedStartRevision." }
      $boundaryBefore = Get-BoundaryFingerprint
      Invoke-Alembic @('upgrade', $TargetRevision)
      if ((Get-Revision) -ne $TargetRevision) { Stop-Release 'Rehearsal did not reach the target revision.' }
      Compare-Fingerprints $restored (Get-Fingerprints $manifest.columns) 'after the rehearsal migration'
      Compare-Boundary $boundaryBefore (Get-BoundaryFingerprint) 'after the rehearsal migration'
      Assert-NewTables
      Write-Host "Rehearse PASS on $restoreDb ($ExpectedStartRevision -> $TargetRevision; MDS scope only, $($classification.Total) Supabase-only restore skip(s)). The source was not touched. Drop $restoreDb when no longer needed." -ForegroundColor Green
    }
    'Migrate' {
      Set-TargetConnection
      $start = Get-Revision
      if ($start -eq $TargetRevision) { Write-Host "$TargetLabel is already at $TargetRevision. Nothing to do." -ForegroundColor Green; Assert-NewTables; break }
      if ($start -ne $ExpectedStartRevision) { Stop-Release "$TargetLabel is at $start, expected $ExpectedStartRevision. Re-inspect and review before migrating." }
      $columns = Get-ProtectedColumns
      $before = Get-Fingerprints $columns; Show-Fingerprints $before
      $phrase = if ($Validation) { "MIGRATE VALIDATION $ExpectedStartRevision TO $TargetRevision" } else { "MIGRATE PRODUCTION $ExpectedStartRevision TO $TargetRevision" }
      $typed = if ($Validation -and $PSBoundParameters.ContainsKey('ValidationConfirmation')) { $ValidationConfirmation } else { Read-Host "A verified backup and rehearsal are required. Type exactly: $phrase" }
      if ($typed -ne $phrase) { Stop-Release 'Confirmation phrase did not match. Nothing was changed.' }
      $boundaryBefore = Get-BoundaryFingerprint
      Invoke-Alembic @('upgrade', $TargetRevision)
      if ((Get-Revision) -ne $TargetRevision) { Stop-Release "$TargetLabel did not reach the target revision. Use the rollback procedure." }
      Compare-Boundary $boundaryBefore (Get-BoundaryFingerprint) 'after the migration'
      if ($Validation -and $ValidationInjectContentChange) {
        $inject = Invoke-Native $Psql @('-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', "UPDATE public.players SET name = name || ' (validation change)' WHERE id = (SELECT min(id) FROM public.players);")
        if ($inject.ExitCode -ne 0) { Stop-Release 'Validation content change could not be applied.' }
        Write-Host 'Validation: one protected value was changed on purpose; the content check must stop the run.' -ForegroundColor Yellow
      }
      Compare-Fingerprints $before (Get-Fingerprints $columns) 'after the migration'
      Assert-NewTables
      Write-Host "Migrate PASS: $TargetLabel is at $TargetRevision with protected contents unchanged." -ForegroundColor Green
    }
  }
  $ExitCode = 0
} catch {
  if (-not $script:StopReported) { Write-Host "STOPPED: $($_.Exception.Message)" -ForegroundColor Red }
  $ExitCode = 1
} finally {
  Clear-Connection
  Restore-InheritedEnvironment
}
exit $ExitCode
