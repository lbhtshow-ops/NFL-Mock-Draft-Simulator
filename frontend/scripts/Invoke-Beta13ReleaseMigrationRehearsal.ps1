# LBHT MDS BETA-13 release: complete local PostgreSQL rehearsal of the V19 migrations (Windows PowerShell 5.1).
# Revision V21 (V45 continuity). Supersedes V20, which compared the WHOLE development database with a migration-only
# reference and stopped on the integrated database's FIE/FID tables (133 differences, none of them MDS).
#
# DESIGN
#   * MDS scope = exactly the tables the Alembic chain creates at the source head (verified to be the 19 protected tables).
#     The MDS structure of the source must match the migration chain EXACTLY (columns, types, defaults, indexes,
#     constraints, sequences, triggers, policies). No allowlist: one MDS difference stops the run.
#   * Everything else in the source is classified, not copied: per-table object counts, attribution to the repository's
#     public-schema FIE migrations, and a dependency probe. Any dependency between a non-MDS object and an MDS table stops.
#   * Reusable baseline database (default lbht_mds_release_baseline), built from the migration chain on the PRODUCTION path:
#     f1a7c3d9e2b4, then mock_drafts.owner_user_id uuid + comment + btree index exactly as production added them outside
#     Alembic, then the real f2b8d4e0a6c5 (which verifies and keeps them). It then receives a data-only copy of the MDS
#     tables only, verified row-for-row and sequence-for-sequence. A provenance marker (COMMENT ON DATABASE) records the
#     script revision, pinned hashes and fingerprints; the baseline is reused while the source's MDS data is unchanged.
#   * Each rehearsal clones the baseline (lbht_b13_release_rehearsal), simulates Supabase Data API exposure, applies the real
#     a3c5e7f9b2d4 (production head) and then the V19 migrations, materialization, rollback and re-upgrade.
#   * Leftovers: a rehearsal database carrying this script's marker is removed. An unmarked one (the V20 copy) is removed
#     only if it is provably a pure copy of the source (same head, same tables in every schema, identical rows, owned by
#     -User, no connections), so no data can be lost. Pre-existing anon/authenticated roles are removed at the end only if
#     they have V20's exact attributes and no footprint anywhere in the cluster; otherwise they are kept untouched.
#   * The source is only read (catalog queries and pg_dump) and must be bit-for-bit unchanged at the end. 127.0.0.1 only.
#
# Run from the repository root (asks once for the local non-production PostgreSQL password; nothing is stored):
#   powershell -NoProfile -ExecutionPolicy Bypass -File frontend\scripts\Invoke-Beta13ReleaseMigrationRehearsal.ps1
# -RemoveRehearsalEnvironment removes the baseline, rehearsal leftovers and footprint-free Data API roles, then exits.
# -TrustAuthentication skips the password prompt; use it only against a disposable trust-authenticated test cluster.
param(
  [string]$SourceDatabase = 'lbht_g4_12b_final_recovery',
  [string]$RehearsalDatabase = 'lbht_b13_release_rehearsal',
  [string]$BaselineDatabase = 'lbht_mds_release_baseline',
  [int]$Port = 55432,
  [string]$User = 'postgres',
  [string]$PgBin = 'D:\Program Files\PostgreSQL\17\bin',
  [string]$FactRecords = (Join-Path $env:LOCALAPPDATA 'LBHT\ProspectAcquisition\delivery\fie_prospect_facts.jsonl'),
  [string]$ReportDirectory = (Join-Path $env:LOCALAPPDATA 'LBHT\MDSRehearsal\reports'),
  [switch]$KeepRehearsalDatabase,
  [switch]$RemoveRehearsalEnvironment,
  [switch]$TrustAuthentication
)
$ErrorActionPreference = 'Stop'
$Revision = 'V21'
$ProductionHead = 'a3c5e7f9b2d4'; $ParentHead = 'f2b8d4e0a6c5'; $PreOwnershipHead = 'f1a7c3d9e2b4'; $EpochHead = 'b13e5a7c9d21'; $V19Head = 'c6e8a0b2d4f6'
$PinnedMigrations = [ordered]@{
  'a3c5e7f9b2d4_protect_mds_tables_from_data_api.py'      = 'f045a9cbe2cc811bd0f1324d87d4cf663372edc7091142b666740f5963cc0605'
  'b13e5a7c9d21_add_mock_draft_variation_epoch.py'        = '328cbc6a42b05feea664800d477831462e6ec6c7136d7b65ec690ee88c7f3dfb'
  'c6e8a0b2d4f6_create_fie_prospect_fact_projections.py'  = '0572a581dbc21c085ebdff2b537ee7fe9a80c4446a51bc3dece9107c210f98b2'
}
$MdsTables = @('alembic_version','mock_drafts','mock_draft_picks','players','teams','draft_picks','user_controlled_teams','draft_capital_assets','draft_transactions','draft_transaction_assets','draft_ownership_baselines','scouting_contributor_organizations','scouting_contributors','contributor_scouting_reports','contributor_scouting_report_revisions','contributor_evidence_submissions','contributor_scouting_audit','lbht_promotions','draft_result_shares')
$FieMigrations = @('20260714_create_research_repository_tables.sql','20260826_create_nfl_canonical_games.sql','20260915030000_p1f_d4b4a_live_game_result_materialization_v1.sql')
$DataApiRoles = @('anon','authenticated')
# Production's owner column, added outside Alembic before BETA-09B1 (LBHT_MDS_BETA09B1_DEPLOYMENT_SAFEGUARDS section 12.1).
$ProductionOwnerSql = "alter table public.mock_drafts add column owner_user_id uuid null; create index ix_mock_drafts_owner_user_id on public.mock_drafts (owner_user_id); comment on column public.mock_drafts.owner_user_id is 'Verified LBHT Supabase Auth UUID; NULL denotes legacy unowned draft'"
$BaselineMarker = 'lbht-mds-release-baseline'; $RehearsalMarker = 'lbht-mds-release-rehearsal'; $ScratchMarker = 'lbht-mds-rehearsal-scratch'
$RefBuildDatabase = "${RehearsalDatabase}_refbuild"; $ReferenceDatabase = "${RehearsalDatabase}_reference"; $ShapeDatabase = "${RehearsalDatabase}_srcshape"
$ScratchDatabases = @($RefBuildDatabase, $ReferenceDatabase, $ShapeDatabase)
$script:passed = $false; $script:checks = 0; $script:createdRehearsal = $false; $script:buildingBaseline = $false
$script:removableRoles = @(); $script:report = New-Object System.Collections.Generic.List[string]

function Write-Log([string]$Line, [string]$Color = '') { $script:report.Add($Line); if ($Color) { Write-Host $Line -ForegroundColor $Color } else { Write-Host $Line } }
function Stop-Safely([string]$Message) { throw "STOPPED: $Message" }
function Pass([string]$Message) { $script:checks++; Write-Log "PASS  $Message" 'Green' }
function Note([string]$Message) { Write-Log "NOTE  $Message" 'Yellow' }
function Get-Sha256Text([string]$Text) { return -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($Text)) | ForEach-Object { $_.ToString('x2') }) }
function Get-SetDiff([string[]]$Expected, [string[]]$Actual) {
  # set difference without Compare-Object (which rejects empty collections in PowerShell 5.1)
  $e = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal); foreach ($x in @($Expected)) { if ($null -ne $x) { [void]$e.Add($x) } }
  $a = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal); foreach ($x in @($Actual)) { if ($null -ne $x) { [void]$a.Add($x) } }
  return [pscustomobject]@{ Missing = @($e | Where-Object { -not $a.Contains($_) } | Sort-Object); Extra = @($a | Where-Object { -not $e.Contains($_) } | Sort-Object) }
}

# ---------- static preconditions (no database contact) ----------
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$python = Join-Path $repo 'venv\Scripts\python.exe'
$psql = Join-Path $PgBin 'psql.exe'; $pgDump = Join-Path $PgBin 'pg_dump.exe'; $pgRestore = Join-Path $PgBin 'pg_restore.exe'; $createdb = Join-Path $PgBin 'createdb.exe'; $dropdb = Join-Path $PgBin 'dropdb.exe'
$fieFiles = @($FieMigrations | ForEach-Object { Join-Path $repo "frontend\supabase\migrations\$_" })
foreach ($p in @($psql, $pgDump, $pgRestore, $createdb, $dropdb, $python, $FactRecords) + $fieFiles) { if (-not (Test-Path -LiteralPath $p)) { Write-Host "STOPPED: missing $p" -ForegroundColor Red; exit 1 } }
$allNames = @($SourceDatabase, $RehearsalDatabase, $BaselineDatabase) + $ScratchDatabases
if (@($allNames | Select-Object -Unique).Count -ne $allNames.Count) { Write-Host 'STOPPED: source, baseline, rehearsal and scratch database names must all differ' -ForegroundColor Red; exit 1 }
foreach ($n in $allNames) { if ($n -notmatch '^[a-z_][a-z0-9_]{0,62}$') { Write-Host "STOPPED: database name '$n' must be a plain lowercase identifier" -ForegroundColor Red; exit 1 } }
$pinLines = @()
foreach ($name in $PinnedMigrations.Keys) {
  $bytes = [IO.File]::ReadAllBytes((Join-Path $repo "alembic\versions\$name")) | Where-Object { $_ -ne 13 }
  $hash = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([byte[]]$bytes) | ForEach-Object { $_.ToString('x2') })
  if ($hash -ne $PinnedMigrations[$name]) { Write-Host "STOPPED: $name does not match its pinned release hash" -ForegroundColor Red; exit 1 }
  $pinLines += "$name=$hash"
}
$PinSet = (Get-Sha256Text ($pinLines -join "`n")).Substring(0, 16)
foreach ($name in @('b13e5a7c9d21_add_mock_draft_variation_epoch.py','c6e8a0b2d4f6_create_fie_prospect_fact_projections.py')) {
  if (Select-String -LiteralPath (Join-Path $repo "alembic\versions\$name") -Pattern 'owner_user_id' -Quiet) { Write-Host "STOPPED: $name references owner_user_id (production column type differs)" -ForegroundColor Red; exit 1 }
}
Write-Log "LBHT MDS release rehearsal $Revision  $(Get-Date -Format o)  source=$SourceDatabase baseline=$BaselineDatabase rehearsal=$RehearsalDatabase 127.0.0.1:$Port"
Pass 'migration files match the pinned release hashes (a3c5e7f9b2d4 equals the production base commit 099a73d)'
Pass 'V19 migrations do not reference mock_drafts.owner_user_id (uuid in production, varchar(36) when created by f2b8d4e0a6c5)'

# ---------- credentials and an isolated process environment ----------
$password = ''
if (-not $TrustAuthentication) {
  $secure = Read-Host 'Local non-production PostgreSQL password' -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
$isolatedNames = @('PGHOST','PGPORT','PGUSER','PGPASSWORD','PGSSLMODE','PGDATABASE','PGSERVICE','PGPASSFILE','PGOPTIONS','DATABASE_URL','LBHT_LOCAL_DATABASE_MODE','LBHT_LOCAL_DATABASE_USER','LBHT_LOCAL_DATABASE_PASSWORD','LBHT_LOCAL_DATABASE_HOST','LBHT_LOCAL_DATABASE_PORT','LBHT_LOCAL_DATABASE_NAME','LBHT_FACTS_MATERIALIZE_REMOTE')
$saved = @{}; foreach ($n in $isolatedNames) { $saved[$n] = [Environment]::GetEnvironmentVariable($n, 'Process'); [Environment]::SetEnvironmentVariable($n, $null, 'Process') }
$env:PGHOST = '127.0.0.1'; $env:PGPORT = [string]$Port; $env:PGUSER = $User; $env:PGSSLMODE = 'disable'; $env:PGOPTIONS = '-c client_min_messages=warning'
if ($password) { $env:PGPASSWORD = $password }
function Get-Url([string]$Database) {
  $auth = if ($password) { "${User}:$([uri]::EscapeDataString($password))" } else { $User }
  return "postgresql://$auth@127.0.0.1:$Port/$Database"
}

function Invoke-Sql([string]$Database, [string]$Sql) {
  $out = & $psql -X -A -t -q -v ON_ERROR_STOP=1 -d $Database -c $Sql
  if ($LASTEXITCODE -ne 0) { Stop-Safely "query failed on ${Database}: $Sql" }
  return @($out | Where-Object { $_ -ne $null -and "$_" -ne '' } | ForEach-Object { "$_".TrimEnd() })
}
function Get-One([string]$Database, [string]$Sql) { return (@(Invoke-Sql $Database $Sql) -join "`n").Trim() }
function Test-Database([string]$Database) { return (Get-One postgres "select count(*) from pg_database where datname = '$Database'") -ne '0' }
function Get-DbComment([string]$Database) { return Get-One postgres "select coalesce(shobj_description(oid, 'pg_database'), '') from pg_database where datname = '$Database'" }
function Set-DbComment([string]$Database, [string]$Text) { Invoke-Sql postgres "comment on database $Database is '$Text'" | Out-Null }
function Get-Connections([string]$Database) { return Get-One postgres "select count(*) from pg_stat_activity where datname = '$Database' and pid <> pg_backend_pid()" }
function Remove-Database([string]$Database, [string]$Why) {
  if ((Get-Connections $Database) -ne '0') { Stop-Safely "$Database has open connections; it was not removed ($Why)" }
  & $dropdb $Database; if ($LASTEXITCODE -ne 0) { Stop-Safely "dropdb $Database failed" }
  Write-Log "      removed database ${Database}: $Why"
}
function New-Database([string]$Database, [string]$Template = '') {
  if ($Template) { & $createdb -T $Template $Database } else { & $createdb $Database }
  if ($LASTEXITCODE -ne 0) { Stop-Safely "createdb $Database failed" }
}
function Get-Head([string]$Database) { return Get-One $Database 'select version_num from public.alembic_version' }
function Get-UserTables([string]$Database) { return @(Invoke-Sql $Database "select schemaname || '.' || tablename from pg_tables where schemaname not in ('pg_catalog','information_schema') and schemaname not like 'pg\_%' order by 1") }
function Get-RowFingerprint([string]$Database, [string[]]$Tables) {
  # count and content hash per table; variation_epoch is excluded so rows compare across schema revisions
  return @($Tables | ForEach-Object {
    $parts = @($_.Split('.')); if ($parts.Count -eq 1) { $parts = @('public', $_) }
    $q = ($parts | ForEach-Object { '"' + $_ + '"' }) -join '.'
    "$_|" + (Get-One $Database "select count(*)::text || '|' || coalesce(md5(string_agg(x, '|' order by x)), '-') from (select (to_jsonb(t) - 'variation_epoch')::text as x from $q t) s")
  })
}
function Get-SequenceState([string]$Database, [string[]]$Sequences) {
  if (-not $Sequences.Count) { return @() }
  $list = ($Sequences | ForEach-Object { "'$_'" }) -join ','
  return @(Invoke-Sql $Database "select sequencename || '|' || coalesce(last_value::text, 'unset') from pg_sequences where schemaname = 'public' and sequencename = any(array[$list]) order by 1")
}
# Catalog lines 'TYPE|table|detail' for the public schema. C column, I index, K constraint, S sequence (owning table),
# T trigger, P policy; F function, V view/foreign table and Y type use table '-'. RLS flags are protection state, checked
# separately by Assert-Protected; they are not structure.
$CatalogSql = @"
with t as (select c.oid, c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p'))
select 'C|' || t.relname || '|' || a.attname || '|' || format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull || '|' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') || '|' || a.attidentity::text || a.attgenerated::text
  from t join pg_attribute a on a.attrelid = t.oid left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where a.attnum > 0 and not a.attisdropped
union all select 'I|' || t.relname || '|' || pg_get_indexdef(i.indexrelid) from t join pg_index i on i.indrelid = t.oid
union all select 'K|' || t.relname || '|' || k.conname || '|' || pg_get_constraintdef(k.oid) from t join pg_constraint k on k.conrelid = t.oid
union all select 'S|' || coalesce((select o.relname from pg_depend dp join pg_class o on o.oid = dp.refobjid where dp.classid = 'pg_class'::regclass and dp.objid = s.oid and dp.refclassid = 'pg_class'::regclass and dp.deptype in ('a','i') limit 1), '-') || '|' || s.relname || '|' || format_type(q.seqtypid, null) || '|' || q.seqstart || '|' || q.seqincrement || '|' || q.seqmin || '|' || q.seqmax || '|' || q.seqcache || '|' || q.seqcycle
  from pg_class s join pg_sequence q on q.seqrelid = s.oid where s.relnamespace = 'public'::regnamespace and s.relkind = 'S'
union all select 'T|' || t.relname || '|' || pg_get_triggerdef(g.oid) from t join pg_trigger g on g.tgrelid = t.oid where not g.tgisinternal
union all select 'P|' || t.relname || '|' || p.polname || '|' || p.polcmd::text || '|' || p.polpermissive || '|' || coalesce(pg_get_expr(p.polqual, p.polrelid), '') || '|' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') || '|' || (select coalesce(string_agg(case when r = 0 then 'public' else r::regrole::text end, ',' order by 1), '') from unnest(p.polroles) r)
  from t join pg_policy p on p.polrelid = t.oid
union all select 'F|-|' || p.oid::regprocedure::text || '|' || md5(coalesce(p.prosrc, '')) from pg_proc p where p.pronamespace = 'public'::regnamespace
union all select 'V|-|' || c.relname || '|' || c.relkind::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('v','m','f')
union all select 'Y|-|' || y.typname || '|' || y.typtype::text from pg_type y where y.typnamespace = 'public'::regnamespace and y.typrelid = 0 and y.typcategory <> 'A'
order by 1
"@
function Get-Catalog([string]$Database) { return @(Invoke-Sql $Database $CatalogSql) }
function Select-Scope([string[]]$Lines, [string[]]$Tables, [switch]$Outside) {
  $set = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal); foreach ($t in $Tables) { [void]$set.Add($t) }
  return @($Lines | Where-Object { $in = $set.Contains($_.Split('|')[1]); if ($Outside) { -not $in } else { $in } })
}
function Get-SourceFingerprint {
  $lines = @("head|$(Get-Head $SourceDatabase)")
  $lines += Get-Catalog $SourceDatabase
  $lines += "acl|" + (Get-One $SourceDatabase "select coalesce(md5(string_agg(n.nspname || '.' || c.relname || ':' || coalesce(c.relacl::text, '') || ':' || c.relrowsecurity::text || c.relforcerowsecurity::text, ',' order by n.nspname, c.relname)), '-') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg\_%'")
  $lines += "defacl|" + (Get-One $SourceDatabase "select count(*) from pg_default_acl")
  $lines += "settings|" + (Get-One postgres "select coalesce(string_agg(array_to_string(setconfig, ','), ';'), '-') from pg_db_role_setting s join pg_database d on d.oid = s.setdatabase where d.datname = '$SourceDatabase'")
  $lines += Get-RowFingerprint $SourceDatabase (Get-UserTables $SourceDatabase)
  return $lines
}
$script:sourceHead = $null
function Invoke-Alembic([string]$Database, [string]$Direction, [string]$Target) {
  $env:DATABASE_URL = Get-Url $Database
  try { & $python -m alembic $Direction $Target; $code = $LASTEXITCODE } finally { $env:DATABASE_URL = $null }
  if ($code -ne 0) { Stop-Safely "alembic $Direction $Target failed on $Database (its transaction rolled back)" }
  if ((Get-Head $Database) -ne $Target) { Stop-Safely "alembic $Direction $Target did not move $Database to $Target" }
  if ($script:sourceHead -and (Get-Head $SourceDatabase) -ne $script:sourceHead) { Stop-Safely "ISOLATION BREACH: the source database head changed during alembic $Direction $Target" }
}
function Copy-Database([string]$From, [string]$To, [string[]]$DumpArgs, [string[]]$RestoreArgs, [string]$Label) {
  $file = Join-Path $env:TEMP ("lbht-mds-" + [guid]::NewGuid().ToString('N') + '.dump')
  try {
    & $pgDump -Fc @DumpArgs -d $From -f $file; if ($LASTEXITCODE -ne 0) { Stop-Safely "pg_dump failed ($Label)" }
    & $pgRestore @RestoreArgs -d $To $file; if ($LASTEXITCODE -ne 0) { Stop-Safely "pg_restore failed ($Label)" }
  } finally { if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force } }
}
function Assert-Protected([string]$Database, [string[]]$Tables, [string]$Label) {
  $list = ($Tables | ForEach-Object { "'$_'" }) -join ','
  $missing = Get-One $Database "select count(*) from unnest(array[$list]) t(n) where to_regclass('public.' || n) is null"
  if ($missing -ne '0') { Stop-Safely "${Label}: $missing protected tables missing" }
  $open = Get-One $Database "select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = any(array[$list]) and not c.relrowsecurity"
  if ($open -ne '0') { Stop-Safely "${Label}: $open tables without row-level security" }
  $reach = Get-One $Database "select count(*) from pg_class c, unnest(array['anon','authenticated']) r where c.relnamespace = 'public'::regnamespace and ((c.relname = any(array[$list]) and has_table_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) or (c.relkind = 'S' and exists (select 1 from pg_depend d join pg_class t on t.oid = d.refobjid where d.objid = c.oid and d.deptype in ('a','i') and t.relname = any(array[$list])) and has_sequence_privilege(r, c.oid, 'USAGE,SELECT,UPDATE')))"
  if ($reach -ne '0') { Stop-Safely "${Label}: $reach table/sequence privileges still reachable by anon/authenticated" }
}
function Assert-Preserved([string[]]$Expected, [string[]]$Tables, [string]$Label) {
  $d = Get-SetDiff $Expected (Get-RowFingerprint $RehearsalDatabase $Tables)
  if ($d.Missing.Count -or $d.Extra.Count) { Stop-Safely "${Label}: existing records changed: $((@($d.Missing) + @($d.Extra) | Select-Object -First 6) -join '; ')" }
}
function Invoke-Materialize([ValidateSet('insert','repeat')][string]$Mode, [string]$Label) {
  $out = & $python (Join-Path $repo 'backend\scripts\materialize_fie_prospect_facts.py') $FactRecords (Get-Url $RehearsalDatabase)
  if ($LASTEXITCODE -ne 0) { Stop-Safely "${Label}: materialization failed" }
  $r = ($out | Select-Object -Last 1) | ConvertFrom-Json
  if ($Mode -eq 'insert' -and ($r.records -lt 1 -or $r.inserted -ne $r.records -or $r.updated -ne 0)) { Stop-Safely "${Label}: expected all $($r.records) records inserted, got $($r.inserted) inserted / $($r.updated) updated" }
  if ($Mode -eq 'repeat' -and ($r.inserted -ne 0 -or $r.updated -ne 0 -or $r.unchanged -ne $r.records)) { Stop-Safely "${Label}: repeat run was not idempotent ($($r.inserted)/$($r.updated)/$($r.unchanged))" }
  return $r
}
function Get-RoleFootprint([string]$Role) {
  return [int](Get-One postgres "select (select count(*) from pg_shdepend where refclassid = 'pg_authid'::regclass and refobjid = r.oid) + (select count(*) from pg_db_role_setting where setrole = r.oid) + (select count(*) from pg_auth_members where roleid = r.oid or member = r.oid) from pg_roles r where r.rolname = '$Role'")
}
function Test-V20RoleSignature([string]$Role) {
  # exactly what 'create role <name> nologin' produces, with no password, settings or comment
  return (Get-One postgres "select (not rolcanlogin and not rolsuper and rolinherit and not rolcreaterole and not rolcreatedb and not rolreplication and not rolbypassrls and rolconnlimit = -1 and rolvaliduntil is null and rolpassword is null and shobj_description(oid, 'pg_authid') is null)::text from pg_authid where rolname = '$Role'") -eq 'true'
}
function Resolve-Leftovers {
  foreach ($db in $ScratchDatabases) {
    if (Test-Database $db) {
      if ((Get-DbComment $db) -like "$ScratchMarker;*") { Remove-Database $db 'scratch database from an interrupted run of this script (marker verified)' }
      else { Stop-Safely "$db exists without this script's marker; it was not touched. Remove it yourself or choose another -RehearsalDatabase" }
    }
  }
  if (Test-Database $RehearsalDatabase) {
    $comment = Get-DbComment $RehearsalDatabase
    if ($comment -like "$RehearsalMarker;*") { Remove-Database $RehearsalDatabase "rehearsal database left by an earlier $Revision-family run ($comment)" }
    elseif ($comment) { Stop-Safely "$RehearsalDatabase carries an unrecognised comment ('$comment'); it was not touched" }
    else {
      # Unmarked: the V20 copy (pg_restore of the source; V20 stopped before writing to it). Removed only if it can hold no
      # unique data: either it is identical to the source, or no row in it was written after its restore finished (every
      # row is older than the newest index, which pg_restore builds after loading all data). Anything else stops untouched.
      $owner = Get-One postgres "select pg_get_userbyid(datdba) from pg_database where datname = '$RehearsalDatabase'"
      $why = @(); $basis = ''
      if ($owner -ne $User) { $why += "owner is $owner" }
      if ((Get-Connections $RehearsalDatabase) -ne '0') { $why += 'it has open connections' }
      $head = Get-One $RehearsalDatabase "select case when to_regclass('public.alembic_version') is null then '' else (select string_agg(version_num, ',') from public.alembic_version) end"
      if (@($ParentHead, $ProductionHead) -notcontains $head) { $why += "its head is '$head' (V20 never migrated its copy)" }
      $leftTables = Get-UserTables $RehearsalDatabase; $srcTables = Get-UserTables $SourceDatabase
      $td = Get-SetDiff $srcTables $leftTables
      if ($td.Extra.Count) { $why += "$($td.Extra.Count) table(s) that the source does not have" }
      if (-not $why.Count) {
        $rd = Get-SetDiff (Get-RowFingerprint $SourceDatabase $leftTables) (Get-RowFingerprint $RehearsalDatabase $leftTables)
        if (-not $rd.Extra.Count -and -not $td.Missing.Count -and $head -eq $script:sourceHead) { $basis = "a pure copy of ${SourceDatabase}: $($leftTables.Count) tables in every schema with identical rows" }
        else {
          $edge = Get-One $RehearsalDatabase "select coalesce(min(age(c.xmin))::text, '') from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'i' and n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg\_%'"
          $newer = @($leftTables | Where-Object {
            $parts = @($_.Split('.')); $q = ($parts | ForEach-Object { '"' + $_ + '"' }) -join '.'
            $m = Get-One $RehearsalDatabase "select coalesce(min(age(xmin)), 2147483647)::text from $q"
            (-not $edge) -or ([long]$m -le [long]$edge) })
          if (-not $edge) { $why += 'its restore point cannot be established (no indexes)' }
          elseif ($newer.Count) { $why += "$($newer.Count) table(s) hold rows written after the copy was restored ($(($newer | Select-Object -First 5) -join ', '))" }
          else { $basis = "unmodified since its restore (no row is newer than the restore's index builds; $($leftTables.Count) tables); a stale snapshot of $SourceDatabase, which has since changed in $([math]::Max($rd.Extra.Count, $td.Missing.Count)) table(s)" }
        }
      }
      if ($why.Count) { Stop-Safely "$RehearsalDatabase is not a recognisable V20 leftover ($($why -join '; ')); it was not touched. If you no longer need it: dropdb -h 127.0.0.1 -p $Port -U $User $RehearsalDatabase" }
      Remove-Database $RehearsalDatabase "unmarked V20 leftover (owner $owner, head $head, no connections), $basis"
    }
  }
}
function Resolve-DataApiRoles([switch]$Create) {
  foreach ($role in $DataApiRoles) {
    if ((Get-One postgres "select count(*) from pg_roles where rolname = '$role'") -eq '0') {
      if ($Create) { Invoke-Sql postgres "create role $role nologin" | Out-Null; $script:removableRoles += $role; Note "created NOLOGIN role $role for the Supabase simulation (removed again at the end)" }
      continue
    }
    $footprint = Get-RoleFootprint $role
    if ((Test-V20RoleSignature $role) -and $footprint -eq 0) {
      $script:removableRoles += $role
      Write-Log "      role ${role}: pre-existing, V20 signature (NOLOGIN, no attributes, password, settings, comment or memberships) and no footprint in any database; used for the simulation, removed at the end"
    } else {
      Write-Log "      role ${role}: pre-existing with $footprint dependency/membership entr(ies) or other attributes; kept unchanged"
    }
  }
}
function Remove-RemovableRoles {
  foreach ($role in @($script:removableRoles)) {
    if ((Get-One postgres "select count(*) from pg_roles where rolname = '$role'") -eq '0') { continue }
    $fp = Get-RoleFootprint $role
    if ($fp -eq 0) { Invoke-Sql postgres "drop role $role" | Out-Null; Write-Log "      removed role $role (no footprint in any database)" }
    else { Write-Log "      kept role $role ($fp dependency entr(ies) remain)" }
  }
}
function Get-BaselineFingerprint([string]$Database, [string[]]$DataTables, [string[]]$Sequences) {
  return Get-Sha256Text ((@("head|$(Get-Head $Database)") + (Select-Scope (Get-Catalog $Database) $MdsTables) + (Get-RowFingerprint $Database $DataTables) + (Get-SequenceState $Database $Sequences)) -join "`n")
}

$started = Get-Date
try {
  # ---------- connection and source guard (read-only) ----------
  $connect = & $psql -X -A -t -q -d postgres -c 'select 1'
  if ($LASTEXITCODE -ne 0 -or "$connect".Trim() -ne '1') { Stop-Safely 'cannot connect to the local PostgreSQL (check -Port / password)' }
  if ((Get-One postgres 'select rolsuper::text from pg_roles where rolname = current_user') -ne 'true') { Stop-Safely "$User must be a superuser of the local cluster (role inspection and trigger-disabled data copy)" }
  if (-not (Test-Database $SourceDatabase)) { Stop-Safely "source database $SourceDatabase not found" }
  $script:sourceHead = Get-Head $SourceDatabase
  if (@($ParentHead, $ProductionHead) -notcontains $script:sourceHead) { Stop-Safely "source head is '$($script:sourceHead)'; a production-equivalent baseline can be built only from $ProductionHead or its parent $ParentHead" }
  $databasesBefore = @(Invoke-Sql postgres 'select datname from pg_database order by 1')

  # ---------- leftovers from earlier runs (V20 copy, interrupted runs) ----------
  Write-Log 'Rehearsal environment:'
  Resolve-Leftovers
  if ($RemoveRehearsalEnvironment) {
    if (Test-Database $BaselineDatabase) {
      if ((Get-DbComment $BaselineDatabase) -like "$BaselineMarker;*") { Remove-Database $BaselineDatabase 'baseline (marker verified)' } else { Stop-Safely "$BaselineDatabase exists without this script's marker; it was not touched" }
    }
    Resolve-DataApiRoles; Remove-RemovableRoles; $script:removableRoles = @()
    $script:passed = $true
    Write-Log 'RESULT: rehearsal environment removed. The source and every other database and role were not touched.' 'Green'
    throw 'TEARDOWN-COMPLETE'
  }
  Resolve-DataApiRoles -Create

  $sourceBefore = Get-SourceFingerprint
  Pass "source $SourceDatabase at $($script:sourceHead) fingerprinted ($((Get-UserTables $SourceDatabase).Count) tables in all schemas; read-only from here on)"

  # ---------- references: migration chain (MDS scope) and repository FIE migrations (attribution) ----------
  New-Database $RefBuildDatabase; Set-DbComment $RefBuildDatabase "$ScratchMarker;rev=$Revision"
  Invoke-Alembic $RefBuildDatabase 'upgrade' $script:sourceHead
  $chainTables = @(Invoke-Sql $RefBuildDatabase "select tablename from pg_tables where schemaname = 'public' order by 1")
  $scope = Get-SetDiff $MdsTables $chainTables
  if ($scope.Missing.Count -or $scope.Extra.Count) { Stop-Safely "the migration chain at $($script:sourceHead) does not create exactly the 19 protected MDS tables (missing: $($scope.Missing -join ','); extra: $($scope.Extra -join ','))" }
  $refDirectAll = Get-Catalog $RefBuildDatabase
  if (@(Select-Scope $refDirectAll $MdsTables -Outside).Count) { Stop-Safely 'the migration chain creates public objects outside its tables; this script revision does not account for them' }
  $refDirectMds = Select-Scope $refDirectAll $MdsTables
  $fieApplied = @()
  foreach ($f in $fieFiles) {
    & $psql -X -q -v ON_ERROR_STOP=1 -d $RefBuildDatabase -f $f | Out-Null
    if ($LASTEXITCODE -eq 0) { $fieApplied += (Split-Path $f -Leaf) } else { Note "FIE attribution reference: $(Split-Path $f -Leaf) could not be applied; attribution is partial" }
  }
  $fieDirect = Select-Scope (Get-Catalog $RefBuildDatabase) $MdsTables -Outside
  New-Database $ReferenceDatabase; Set-DbComment $ReferenceDatabase "$ScratchMarker;rev=$Revision"
  # Round trip: PostgreSQL re-deparses some expressions (e.g. CHECK ... = ANY (ARRAY[...])) on restore.
  Copy-Database $RefBuildDatabase $ReferenceDatabase @() @('--no-owner','--no-acl') 'reference'
  $refAll = Get-Catalog $ReferenceDatabase
  $refMds = Select-Scope $refAll $MdsTables
  $fieRoundTrip = Select-Scope $refAll $MdsTables -Outside

  # ---------- source MDS shape (schema-only dump of the 19 tables, same round trip) ----------
  $absent = @($MdsTables | Where-Object { (Get-One $SourceDatabase "select (to_regclass('public.$_') is null)::text") -eq 'true' })
  if ($absent.Count) { Stop-Safely "MDS DRIFT: the source lacks MDS table(s) $($absent -join ', ')" }
  New-Database $ShapeDatabase; Set-DbComment $ShapeDatabase "$ScratchMarker;rev=$Revision"
  $tableArgs = @('--strict-names') + @($MdsTables | ForEach-Object { '-t'; "public.$_" })
  try { Copy-Database $SourceDatabase $ShapeDatabase (@('--schema-only') + $tableArgs) @('--no-owner','--no-acl','--exit-on-error') 'source MDS shape' }
  catch { Stop-Safely "MDS COUPLING OR DRIFT: the 19 MDS tables of $SourceDatabase cannot be reproduced on their own (they reference objects outside the MDS scope). $($_.Exception.Message)" }
  $srcMds = Select-Scope (Get-Catalog $ShapeDatabase) $MdsTables

  # ---------- classification ----------
  $mdsDiff = Get-SetDiff $refMds $srcMds
  $kinds = { param($lines) ($lines | Group-Object { $_.Substring(0, 1) } | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Count)" }) -join ' ' }
  Write-Log 'Classification of the source public schema:'
  if ($mdsDiff.Missing.Count -or $mdsDiff.Extra.Count) {
    $mdsDiff.Missing | ForEach-Object { Write-Log "  MDS drift, migrations only: $_" 'Red' }
    $mdsDiff.Extra | ForEach-Object { Write-Log "  MDS drift, source only:     $_" 'Red' }
    Stop-Safely "MDS DRIFT: $($mdsDiff.Missing.Count + $mdsDiff.Extra.Count) difference(s) between the MDS tables of $SourceDatabase and the migration chain at $($script:sourceHead). Nothing was copied."
  }
  Pass "MDS schema matches the migration chain at $($script:sourceHead) exactly: 19 tables, $($srcMds.Count) catalog lines ($(& $kinds $srcMds)); 0 differences"
  $mdsList = ($MdsTables | ForEach-Object { "'$_'" }) -join ','
  $couplingSql = @"
with m as (select c.oid, c.reltype from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and c.relname = any(array[$mdsList]))
select distinct pg_describe_object(d.classid, d.objid, d.objsubid) || ' -> ' || pg_describe_object(d.refclassid, d.refobjid, d.refobjsubid)
  from pg_depend d
 where d.deptype in ('n','a')
   and ((d.refclassid = 'pg_class'::regclass and d.refobjid in (select oid from m)) or (d.refclassid = 'pg_type'::regclass and d.refobjid in (select reltype from m)))
   and not ((d.classid = 'pg_class'::regclass and (d.objid in (select oid from m) or exists (select 1 from pg_index i where i.indexrelid = d.objid and i.indrelid in (select oid from m)) or (d.deptype = 'a' and exists (select 1 from pg_class s where s.oid = d.objid and s.relkind = 'S'))))
         or (d.classid = 'pg_constraint'::regclass and exists (select 1 from pg_constraint k where k.oid = d.objid and k.conrelid in (select oid from m)))
         or (d.classid = 'pg_attrdef'::regclass and exists (select 1 from pg_attrdef a where a.oid = d.objid and a.adrelid in (select oid from m)))
         or (d.classid = 'pg_trigger'::regclass and exists (select 1 from pg_trigger g where g.oid = d.objid and g.tgrelid in (select oid from m)))
         or (d.classid = 'pg_policy'::regclass and exists (select 1 from pg_policy p where p.oid = d.objid and p.polrelid in (select oid from m))))
 order by 1
"@
  $coupling = @(Invoke-Sql $SourceDatabase $couplingSql)
  if ($coupling.Count) {
    $coupling | ForEach-Object { Write-Log "  dependency on an MDS table from outside the MDS scope: $_" 'Red' }
    Stop-Safely "MDS COUPLING: $($coupling.Count) object(s) outside the MDS scope depend on MDS tables; the MDS tables cannot be rehearsed in isolation. Nothing was copied."
  }
  Pass 'dependency probe: no object outside the MDS scope depends on an MDS table (foreign keys, views, rules, functions, policies, row types)'
  $srcAll = Get-Catalog $SourceDatabase
  $foreign = Select-Scope $srcAll $MdsTables -Outside
  $fieKnown = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal); foreach ($x in @($fieDirect) + @($fieRoundTrip)) { [void]$fieKnown.Add($x) }
  $unattributed = @($foreign | Where-Object { -not $fieKnown.Contains($_) })
  $v20Equivalent = @($foreign | Where-Object { 'C','I','K','S' -contains $_.Substring(0, 1) }).Count
  $foreignTables = @($foreign | Where-Object { $_.Substring(0, 1) -eq 'C' } | ForEach-Object { $_.Split('|')[1] } | Select-Object -Unique)
  Write-Log "  Outside the MDS scope: $($foreign.Count) catalog lines ($(& $kinds $foreign)) on $($foreignTables.Count) table(s); $v20Equivalent of them are the column/index/constraint/sequence lines V20 reported as differences."
  foreach ($t in $foreignTables) {
    $lines = @($foreign | Where-Object { $_.Split('|')[1] -eq $t })
    $rows = Get-One $SourceDatabase "select count(*) from public.`"$t`""
    Write-Log ("    {0,-28} {1}; {2} rows (not copied)" -f $t, (& $kinds $lines), $rows)
  }
  $globals = @($foreign | Where-Object { $_.Split('|')[1] -eq '-' })
  foreach ($g in $globals) { Write-Log "    $g" }
  Write-Log "  Attributed to the repository FIE migrations ($($fieApplied -join ', ')): $($foreign.Count - $unattributed.Count) of $($foreign.Count) lines."
  if ($unattributed.Count) {
    $unattributed | ForEach-Object { Write-Log "    not attributable to a repository FIE migration (outside the MDS scope, independent of it, not copied): $_" 'Yellow' }
  }
  Pass "classification: $($srcMds.Count) MDS lines identical to the migration chain; $($foreign.Count) non-MDS lines on $($foreignTables.Count) non-MDS table(s), $($unattributed.Count) unattributed, 0 dependencies on MDS; non-MDS tables excluded from the rehearsal"

  # ---------- ownership column precondition ----------
  $ownerType = Get-One $SourceDatabase "select format_type(atttypid, atttypmod) from pg_attribute where attrelid = 'public.mock_drafts'::regclass and attname = 'owner_user_id'"
  $badOwners = Get-One $SourceDatabase "select count(*) from public.mock_drafts where owner_user_id is not null and owner_user_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'"
  if ($badOwners -ne '0') { Stop-Safely "MISSING PREREQUISITE: $badOwners mock_drafts.owner_user_id value(s) in $SourceDatabase are not canonical lowercase UUIDs; production's uuid column could not hold them unchanged" }
  $owned = Get-One $SourceDatabase 'select count(*) from public.mock_drafts where owner_user_id is not null'
  Pass "mock_drafts.owner_user_id is $ownerType in the source; all $owned stored owner(s) are canonical UUIDs (production column: uuid)"

  # ---------- reusable production-path baseline ----------
  $dataTables = @($MdsTables | Where-Object { $_ -ne 'alembic_version' })
  $sequences = @($srcMds | Where-Object { $_.StartsWith('S|') } | ForEach-Object { $_.Split('|')[2] })
  $sourceMdsRows = Get-RowFingerprint $SourceDatabase $dataTables
  $sourceMdsFp = (Get-Sha256Text ((@("head|$($script:sourceHead)") + $srcMds + $sourceMdsRows + (Get-SequenceState $SourceDatabase $sequences)) -join "`n")).Substring(0, 16)
  $reuse = $false
  if (Test-Database $BaselineDatabase) {
    $marker = Get-DbComment $BaselineDatabase
    if ($marker -notlike "$BaselineMarker;*") { Stop-Safely "$BaselineDatabase exists without this script's marker; it was not touched. Choose another -BaselineDatabase" }
    $fields = @{}; foreach ($kv in $marker.Split(';')) { $pair = $kv.Split('=', 2); if ($pair.Count -eq 2) { $fields[$pair[0]] = $pair[1] } }
    $stale = @()
    if ($fields['state'] -ne 'READY') { $stale += "state $($fields['state'])" }
    if ($fields['rev'] -ne $Revision) { $stale += "built by $($fields['rev'])" }
    if ($fields['pins'] -ne $PinSet) { $stale += 'pinned migration set changed' }
    if ($fields['source'] -ne $SourceDatabase -or $fields['sourcefp'] -ne $sourceMdsFp) { $stale += 'source MDS data or structure changed since it was built' }
    if (-not $stale.Count) {
      if ((Get-Head $BaselineDatabase) -ne $ParentHead) { $stale += 'head moved' }
      elseif ((Get-BaselineFingerprint $BaselineDatabase $dataTables $sequences).Substring(0, 16) -ne $fields['basefp']) { $stale += 'baseline content changed since it was built' }
    }
    if ($stale.Count) { Remove-Database $BaselineDatabase "stale baseline ($($stale -join '; '))" } else { $reuse = $true }
  }
  if ($reuse) {
    Pass "baseline $BaselineDatabase reused: marker verified (built $($fields['built']); source MDS fingerprint $sourceMdsFp unchanged; content unchanged)"
  } else {
    $script:buildingBaseline = $true
    New-Database $BaselineDatabase; Set-DbComment $BaselineDatabase "$BaselineMarker;rev=$Revision;state=BUILDING"
    Invoke-Alembic $BaselineDatabase 'upgrade' $PreOwnershipHead
    Invoke-Sql $BaselineDatabase $ProductionOwnerSql | Out-Null
    Invoke-Alembic $BaselineDatabase 'upgrade' $ParentHead
    $baseMds = Select-Scope (Get-Catalog $BaselineDatabase) $MdsTables
    $bd = Get-SetDiff $refDirectMds $baseMds
    $expectedMissing = 'C|mock_drafts|owner_user_id|character varying(36)|false||'; $expectedExtra = 'C|mock_drafts|owner_user_id|uuid|false||'
    if ($bd.Missing.Count -ne 1 -or $bd.Extra.Count -ne 1 -or $bd.Missing[0] -ne $expectedMissing -or $bd.Extra[0] -ne $expectedExtra) {
      Stop-Safely "baseline structure differs from the migration chain by more than the documented owner_user_id type: $((@($bd.Missing) + @($bd.Extra)) -join '; ')"
    }
    Pass "baseline structure: migration chain to $ParentHead on the production path (owner_user_id uuid + btree index added before f2b8d4e0a6c5, which verified and kept them); the only difference from a pure migration build is owner_user_id uuid vs varchar(36)"
    Copy-Database $SourceDatabase $BaselineDatabase (@('--data-only','--strict-names') + @($dataTables | ForEach-Object { '-t'; "public.$_" })) @('--data-only','--disable-triggers','--single-transaction','--exit-on-error') 'MDS data copy'
    $cd = Get-SetDiff $sourceMdsRows (Get-RowFingerprint $BaselineDatabase $dataTables)
    if ($cd.Missing.Count -or $cd.Extra.Count) { Stop-Safely "MDS data copy differs from the source: $((@($cd.Missing) + @($cd.Extra) | Select-Object -First 6) -join '; ')" }
    $sd = Get-SetDiff (Get-SequenceState $SourceDatabase $sequences) (Get-SequenceState $BaselineDatabase $sequences)
    if ($sd.Missing.Count -or $sd.Extra.Count) { Stop-Safely "MDS sequence positions differ from the source: $((@($sd.Missing) + @($sd.Extra)) -join '; ')" }
    $orphans = Get-One $BaselineDatabase "select (select count(*) from public.mock_draft_picks p where not exists (select 1 from public.mock_drafts d where d.id = p.mock_draft_id)) + (select count(*) from public.draft_transaction_assets a where not exists (select 1 from public.draft_transactions t where t.id = a.transaction_id)) + (select count(*) from public.draft_transactions t where not exists (select 1 from public.mock_drafts d where d.id = t.mock_draft_id))"
    if ($orphans -ne '0') { Stop-Safely "MDS data copy has $orphans orphaned child row(s)" }
    $basefp = (Get-BaselineFingerprint $BaselineDatabase $dataTables $sequences).Substring(0, 16)
    Set-DbComment $BaselineDatabase "$BaselineMarker;rev=$Revision;state=READY;head=$ParentHead;source=$SourceDatabase;sourcefp=$sourceMdsFp;basefp=$basefp;pins=$PinSet;built=$((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))"
    $script:buildingBaseline = $false
    Pass "baseline $BaselineDatabase built: $($dataTables.Count) MDS tables copied row-for-row from $SourceDatabase (no FIE/FID tables), $($sequences.Count) sequence positions equal, no orphans; provenance marker written"
  }

  # ---------- rehearsal clone ----------
  New-Database $RehearsalDatabase $BaselineDatabase; $script:createdRehearsal = $true
  Set-DbComment $RehearsalDatabase "$RehearsalMarker;rev=$Revision;state=RUNNING;baseline=$BaselineDatabase"
  if ((Get-Head $RehearsalDatabase) -ne $ParentHead) { Stop-Safely 'the rehearsal clone does not carry the baseline head' }

  # ---------- Supabase simulation: pre-BETA-09B1 Data API exposure ----------
  Invoke-Sql $RehearsalDatabase "grant all on all tables in schema public to anon, authenticated; grant all on all sequences in schema public to anon, authenticated; alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant all on sequences to anon, authenticated" | Out-Null
  if ((Get-One $RehearsalDatabase "select has_table_privilege('anon', 'public.mock_drafts', 'SELECT')::text") -ne 'true') { Stop-Safely 'Supabase exposure simulation did not take effect' }
  Pass 'Supabase simulation: anon/authenticated hold full privileges and default privileges on the clone (as before BETA-09B1)'

  # ---------- production-equivalent head ----------
  Invoke-Alembic $RehearsalDatabase 'upgrade' $ProductionHead
  Assert-Protected $RehearsalDatabase $MdsTables 'production baseline'
  Pass "production-equivalent baseline: head $ProductionHead reached through the real migration; 19 MDS tables RLS-on and closed to anon/authenticated (production state since BETA-09B1 R5)"
  $baseTables = $dataTables
  $s0 = Get-RowFingerprint $RehearsalDatabase $baseTables
  $pd = Get-SetDiff $sourceMdsRows $s0
  if ($pd.Missing.Count -or $pd.Extra.Count) { Stop-Safely "records differ from the source after $ProductionHead" }
  $counts = Get-One $RehearsalDatabase "select format('%s drafts (%s owned), %s draft picks, %s user-controlled teams, %s transactions / %s transaction assets, %s ownership baselines, %s capital assets, %s contributor organisations / %s contributors / %s reports / %s revisions / %s evidence / %s audit, %s promotions, %s result shares, %s players, %s teams, %s draft-order picks', (select count(*) from mock_drafts), (select count(*) from mock_drafts where owner_user_id is not null), (select count(*) from mock_draft_picks), (select count(*) from user_controlled_teams), (select count(*) from draft_transactions), (select count(*) from draft_transaction_assets), (select count(*) from draft_ownership_baselines), (select count(*) from draft_capital_assets), (select count(*) from scouting_contributor_organizations), (select count(*) from scouting_contributors), (select count(*) from contributor_scouting_reports), (select count(*) from contributor_scouting_report_revisions), (select count(*) from contributor_evidence_submissions), (select count(*) from contributor_scouting_audit), (select count(*) from lbht_promotions), (select count(*) from draft_result_shares), (select count(*) from players), (select count(*) from teams), (select count(*) from draft_picks))"
  Pass "MDS records identical to the source at ${ProductionHead}: $counts"
  if ((Get-One $RehearsalDatabase 'select count(*) from mock_drafts') -eq '0') { Note 'the source has no drafts; preservation of pre-existing drafts is checked on the rows the epoch verification creates' }

  # ---------- V19 migration 1: b13e5a7c9d21 ----------
  Invoke-Alembic $RehearsalDatabase 'upgrade' $EpochHead
  if ((Get-One $RehearsalDatabase "select column_default || '|' || is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'mock_drafts' and column_name = 'variation_epoch'") -ne '0|NO') { Stop-Safely 'variation_epoch definition unexpected' }
  if ((Get-One $RehearsalDatabase 'select count(*) from mock_drafts where variation_epoch <> 0') -ne '0') { Stop-Safely 'existing drafts must all be at epoch 0' }
  Assert-Preserved $s0 $baseTables 'after b13e5a7c9d21'
  Assert-Protected $RehearsalDatabase $MdsTables 'after b13e5a7c9d21'
  Pass "upgrade $ProductionHead -> ${EpochHead}: variation_epoch NOT NULL DEFAULT 0; every existing draft at 0; all records preserved; protection intact"
  & $python (Join-Path $repo 'backend\scripts\verify_beta13_variation_epoch.py') (Get-Url $RehearsalDatabase); if ($LASTEXITCODE -ne 0) { Stop-Safely 'restart-epoch backend verification failed' }
  Pass 'restart-epoch backend verification on PostgreSQL'
  $s1 = Get-RowFingerprint $RehearsalDatabase $baseTables

  # ---------- V19 migration 2: c6e8a0b2d4f6 ----------
  Invoke-Alembic $RehearsalDatabase 'upgrade' $V19Head
  if ((Get-One $RehearsalDatabase "select count(*) from pg_default_acl a where a.defaclobjtype = 'r' and a.defaclacl::text like '%anon=%'") -eq '0') { Stop-Safely 'default-privilege simulation missing; the protection test would be meaningless' }
  Assert-Protected $RehearsalDatabase ($MdsTables + 'fie_prospect_fact_projections') 'after c6e8a0b2d4f6'
  Assert-Preserved $s1 $baseTables 'after c6e8a0b2d4f6'
  Pass "upgrade $EpochHead -> ${V19Head}: projection table created RLS-on with no anon/authenticated privilege despite Supabase default privileges; records preserved"
  $m1 = Invoke-Materialize 'insert' 'first materialization'
  $rows = Get-One $RehearsalDatabase 'select count(*) from fie_prospect_fact_projections'
  if ($rows -ne "$($m1.records)") { Stop-Safely "projection holds $rows rows for $($m1.records) records" }
  $m2 = Invoke-Materialize 'repeat' 'second materialization'
  Pass "fact materialization: $rows rows from $($m2.records) records; second run unchanged (idempotent)"

  # ---------- rollback and re-upgrade ----------
  Invoke-Alembic $RehearsalDatabase 'downgrade' $EpochHead
  if ((Get-One $RehearsalDatabase "select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'fie_prospect_fact_projections'") -ne '0') { Stop-Safely 'downgrade left the projection table' }
  Assert-Preserved $s1 $baseTables 'after downgrade to b13e5a7c9d21'
  Invoke-Alembic $RehearsalDatabase 'downgrade' $ProductionHead
  if ((Get-One $RehearsalDatabase "select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'mock_drafts' and column_name = 'variation_epoch'") -ne '0') { Stop-Safely 'downgrade left variation_epoch' }
  Assert-Preserved $s1 $baseTables 'after downgrade to a3c5e7f9b2d4'
  Assert-Protected $RehearsalDatabase $MdsTables 'after rollback'
  Pass "rollback ${V19Head} -> ${EpochHead} -> ${ProductionHead}: table and column removed; records preserved; production protection intact"
  Invoke-Alembic $RehearsalDatabase 'upgrade' $V19Head
  Assert-Protected $RehearsalDatabase ($MdsTables + 'fie_prospect_fact_projections') 'after re-upgrade'
  Assert-Preserved $s1 $baseTables 'after re-upgrade'
  $m3 = Invoke-Materialize 'insert' 're-materialization'
  $m4 = Invoke-Materialize 'repeat' 're-materialization repeat'
  Pass "re-upgrade to ${V19Head}: protection re-applied; records preserved; $($m3.inserted) rows re-materialized, repeat unchanged"

  # ---------- isolation ----------
  $sourceAfter = Get-SourceFingerprint
  $sc = Get-SetDiff $sourceBefore $sourceAfter
  if ($sc.Missing.Count -or $sc.Extra.Count) { Stop-Safely "ISOLATION BREACH: the source database changed: $((@($sc.Missing) + @($sc.Extra) | Select-Object -First 5) -join '; ')" }
  $marker = Get-DbComment $BaselineDatabase; $basefpNow = (Get-BaselineFingerprint $BaselineDatabase $dataTables $sequences).Substring(0, 16)
  if ($marker -notlike "*;basefp=$basefpNow;*") { Stop-Safely 'the baseline changed during the rehearsal' }
  Pass "isolation: $SourceDatabase unchanged (head, schema, ACLs, settings, every table's rows in every schema); baseline unchanged; only 127.0.0.1:$Port was contacted"
  $script:passed = $true
  Write-Log ("RESULT: PASS ({0} checks, {1:n0} s). Gate 1 migration rehearsal complete. Production was not contacted." -f $script:checks, ((Get-Date) - $started).TotalSeconds) 'Green'
}
catch {
  if ($_.Exception.Message -ne 'TEARDOWN-COMPLETE') { $script:passed = $false; Write-Log $_.Exception.Message 'Red' }
}
finally {
  try {
    Write-Log 'Cleanup:'
    foreach ($db in $ScratchDatabases) { if ((Test-Database $db) -and (Get-DbComment $db) -like "$ScratchMarker;*") { & $dropdb $db | Out-Null } }
    Write-Log '      scratch reference databases dropped'
    if ($script:buildingBaseline -and (Test-Database $BaselineDatabase) -and (Get-DbComment $BaselineDatabase) -like "$BaselineMarker;*state=BUILDING*") { & $dropdb $BaselineDatabase | Out-Null; Write-Log "      incomplete baseline $BaselineDatabase dropped" }
    if ($script:createdRehearsal -and (Test-Database $RehearsalDatabase)) {
      if ($script:passed -and -not $KeepRehearsalDatabase) { & $dropdb $RehearsalDatabase | Out-Null; Write-Log "      rehearsal clone $RehearsalDatabase dropped" }
      else {
        $state = if ($script:passed) { 'KEPT' } else { 'FAILED' }
        Set-DbComment $RehearsalDatabase "$RehearsalMarker;rev=$Revision;state=$state;baseline=$BaselineDatabase"
        Write-Log "      kept $RehearsalDatabase for inspection (marked $state; the next run removes it automatically, or run with -RemoveRehearsalEnvironment)"
      }
    }
    Remove-RemovableRoles
    if ($script:passed -and -not $RemoveRehearsalEnvironment -and (Test-Database $BaselineDatabase)) { Write-Log "      kept reusable baseline $BaselineDatabase ($(Get-DbComment $BaselineDatabase))" }
    if ($databasesBefore) {
      $now = @(Invoke-Sql postgres 'select datname from pg_database order by 1')
      $gone = @($databasesBefore | Where-Object { $now -notcontains $_ -and @($RehearsalDatabase, $BaselineDatabase) + $ScratchDatabases -notcontains $_ })
      if ($gone.Count) { Write-Log "      WARNING: database(s) no longer present: $($gone -join ', ')" 'Red'; $script:passed = $false }
      else { Write-Log '      every other database is still present and was not touched' }
    }
  } catch { Write-Log "Cleanup incomplete: $($_.Exception.Message)" 'Yellow' }
  foreach ($n in $saved.Keys) { [Environment]::SetEnvironmentVariable($n, $saved[$n], 'Process') }
  $password = $null
  try {
    New-Item -ItemType Directory -Force -Path $ReportDirectory | Out-Null
    $reportFile = Join-Path $ReportDirectory ("mds-release-rehearsal-{0}.txt" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
    [IO.File]::WriteAllLines($reportFile, $script:report, (New-Object Text.UTF8Encoding($false)))
    Write-Host "Report: $reportFile"
  } catch { Write-Host "Report not written: $($_.Exception.Message)" -ForegroundColor Yellow }
}
if (-not $script:passed) { exit 1 }
exit 0
