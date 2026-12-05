# LBHT MDS BETA-13: guarded startup for the consolidated owner acceptance session (Gates 2-4). Windows PowerShell 5.1.
# Revision V47 (V46 + transaction summary shows total, trades and restarts). Supersedes the Package H launcher, which upgraded the development database in place.
#
# WHAT RUNS
#   * Code: the RELEASE worktree (default ..\MDS-beta13-v19-verify: base 099a73d + the manifest files + the WITHHELD CFBD
#     snapshot stub), so Prospect Intelligence uses server-side fact delivery exactly as the release will.
#   * Database: lbht_mds_acceptance on the local cluster, cloned from the V21 reusable baseline lbht_mds_release_baseline
#     (MDS tables only, production uuid ownership column), upgraded with the real migrations to c6e8a0b2d4f6 and given the
#     435 materialized facts. The development database lbht_g4_12b_final_recovery is never contacted.
#     The acceptance database is kept between starts (your test drafts persist); -ResetAcceptanceDatabase rebuilds it.
#   * Backend 127.0.0.1:8002 (uvicorn), frontend 127.0.0.1:5175 (Vite dev server, /api proxy to 8002 only).
#
# ISOLATION
#   * Port 8000 and its process are only reported. A target port held by anything other than this launcher's own earlier
#     servers stops the script; nothing else is ever stopped.
#   * DATABASE_URL, PG*, LBHT_LOCAL_DATABASE_*, LBHT_FACTS_MATERIALIZE_REMOTE, CFBD_API_KEY and LBHT_CFBD_EXECUTION_AUTHORIZED
#     are removed from this process (Windows User settings are untouched), so neither server can reach production data or
#     CFBD. The backend gets only the local acceptance database; the frontend gets only the local proxy.
#   * Sign-in uses the LBHT Supabase Auth project (identity only, as in every earlier acceptance session); no production
#     database, API or deployment is addressed.
#   * Durable trades and draft-capital seeding are enabled only because the local activation records for the source
#     database verify (contract, database, revision, artifact/migration hash) and the baseline marker names that source.
#
# Run from the repository root (one local PostgreSQL password prompt; nothing is stored):
#   powershell -NoProfile -ExecutionPolicy Bypass -File frontend\scripts\Start-Beta13Acceptance.ps1
# Stop the acceptance servers afterwards:
#   powershell -NoProfile -ExecutionPolicy Bypass -File frontend\scripts\Start-Beta13Acceptance.ps1 -Stop
# Phone testing through the existing 192.168.86.69:5173 port proxy: add -FrontendPort 5173 (only if 127.0.0.1:5173 is free).
param(
  [int]$BackendPort = 8002,
  [int]$FrontendPort = 5175,
  [string]$AcceptanceDatabase = 'lbht_mds_acceptance',
  [string]$BaselineDatabase = 'lbht_mds_release_baseline',
  [string]$SourceDatabase = 'lbht_g4_12b_final_recovery',
  [int]$DatabasePort = 55432,
  [string]$DatabaseUser = 'postgres',
  [string]$PgBin = 'D:\Program Files\PostgreSQL\17\bin',
  [string]$ReleaseTree = '',
  [string]$FactRecords = (Join-Path $env:LOCALAPPDATA 'LBHT\ProspectAcquisition\delivery\fie_prospect_facts.jsonl'),
  [string]$StateDirectory = (Join-Path $env:LOCALAPPDATA 'LBHT\Acceptance'),
  [switch]$ResetAcceptanceDatabase,
  [switch]$Stop,
  [switch]$TrustAuthentication
)
$ErrorActionPreference = 'Stop'
$Revision = 'V47'; $TargetHead = 'c6e8a0b2d4f6'; $BaselineHead = 'f2b8d4e0a6c5'
$StubSha256 = '0a3834941b5806839f678c31f4ff6149d9778e552d25d66837549e03652c7795'
$SnapshotPath = 'frontend\src\data\footballIntelligence\prospectCatalog\generated\B13CFBDBulkFactsSnapshot.json'
$AcceptanceMarker = 'lbht-mds-acceptance'
function Stop-Safely([string]$Message) { throw "STOPPED: $Message" }
function Pass([string]$Message) { Write-Host "PASS  $Message" -ForegroundColor Green }
function Get-LfSha256([string]$Path) {
  $bytes = [IO.File]::ReadAllBytes($Path) | Where-Object { $_ -ne 13 }
  return -join ([Security.Cryptography.SHA256]::Create().ComputeHash([byte[]]$bytes) | ForEach-Object { $_.ToString('x2') })
}
function Get-Sha256([string]$Path) { $s = [IO.File]::OpenRead($Path); try { return -join ([Security.Cryptography.SHA256]::Create().ComputeHash($s) | ForEach-Object { $_.ToString('x2') }) } finally { $s.Dispose() } }

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
if (-not $ReleaseTree) { $ReleaseTree = Join-Path (Split-Path $repo -Parent) 'MDS-beta13-v19-verify' }
$python = Join-Path $repo 'venv\Scripts\python.exe'
$psql = Join-Path $PgBin 'psql.exe'; $createdb = Join-Path $PgBin 'createdb.exe'; $dropdb = Join-Path $PgBin 'dropdb.exe'
$stateFile = Join-Path $StateDirectory 'servers.json'; $logDir = Join-Path $StateDirectory 'logs'

function Get-Listener([int]$Port) {
  foreach ($line in (netstat -ano -p tcp)) {
    if ($line -match "^\s*TCP\s+(127\.0\.0\.1|0\.0\.0\.0):${Port}\s+\S+\s+LISTENING\s+(\d+)\s*$") { return Get-CimInstance Win32_Process -Filter "ProcessId=$($Matches[2])" -ErrorAction SilentlyContinue }
  }
  return $null
}
function Test-Descends([int]$ProcessId, [int]$AncestorId) {
  $seen = @{}; $cur = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction SilentlyContinue
  while ($cur -and -not $seen.ContainsKey([int]$cur.ProcessId)) {
    if ([int]$cur.ProcessId -eq $AncestorId) { return $true }
    $seen[[int]$cur.ProcessId] = $true
    $cur = Get-CimInstance Win32_Process -Filter "ProcessId=$($cur.ParentProcessId)" -ErrorAction SilentlyContinue
  }
  return $false
}
function Stop-OwnServers {
  # Stops only servers this launcher started (recorded launcher PID, listener descends from it, command line in the release tree).
  if (-not (Test-Path -LiteralPath $stateFile)) { return 0 }
  $state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json; $stopped = 0
  foreach ($s in @($state.servers)) {
    $listener = Get-Listener ([int]$s.port)
    $launcher = Get-CimInstance Win32_Process -Filter "ProcessId=$($s.launcherPid)" -ErrorAction SilentlyContinue
    if ($listener -and $launcher -and (Test-Descends ([int]$listener.ProcessId) ([int]$s.launcherPid))) {
      & cmd.exe /c "taskkill /T /F /PID $([int]$s.launcherPid) >nul 2>&1"
      Write-Host "      stopped acceptance $($s.role) on port $($s.port) (launcher PID $($s.launcherPid))"; $stopped++
    } elseif ($launcher -and -not $listener) { & cmd.exe /c "taskkill /T /F /PID $([int]$s.launcherPid) >nul 2>&1" }
  }
  Remove-Item -LiteralPath $stateFile -Force
  return $stopped
}

$p8000 = Get-Listener 8000
if ($p8000) { Write-Host "Port 8000: PID $($p8000.ProcessId) ($($p8000.Name)) left running, not touched." } else { Write-Host 'Port 8000: no listener (nothing to preserve).' }
if ($Stop) { $n = Stop-OwnServers; Write-Host "Acceptance servers stopped: $n. Port 8000 and every other process untouched. The acceptance database is kept (use -ResetAcceptanceDatabase on the next start to rebuild it)."; exit 0 }

# ---------- static preconditions ----------
$releaseFrontend = Join-Path $ReleaseTree 'frontend'
foreach ($p in @($python, $psql, $createdb, $dropdb, $FactRecords, (Join-Path $ReleaseTree 'backend\main.py'), (Join-Path $ReleaseTree 'alembic.ini'), (Join-Path $releaseFrontend 'node_modules'), (Join-Path $ReleaseTree $SnapshotPath), (Join-Path $repo 'frontend\.env.local'))) {
  if (-not (Test-Path -LiteralPath $p)) { Write-Host "STOPPED: missing $p" -ForegroundColor Red; exit 1 }
}
if (@(8000, $BackendPort) -contains $FrontendPort -or $BackendPort -eq 8000) { Write-Host 'STOPPED: port 8000 is never used; backend and frontend ports must differ' -ForegroundColor Red; exit 1 }
foreach ($n in @($AcceptanceDatabase, $BaselineDatabase, $SourceDatabase)) { if ($n -notmatch '^[a-z_][a-z0-9_]{0,62}$') { Write-Host "STOPPED: '$n' must be a plain lowercase identifier" -ForegroundColor Red; exit 1 } }
if ($AcceptanceDatabase -in @($BaselineDatabase, $SourceDatabase)) { Write-Host 'STOPPED: the acceptance database must be a separate database' -ForegroundColor Red; exit 1 }
foreach ($envFile in @((Join-Path $ReleaseTree '.env'), (Join-Path $ReleaseTree 'backend\.env'))) { if (Test-Path -LiteralPath $envFile) { Write-Host "STOPPED: $envFile exists; the backend would load it (load_dotenv). Remove it for an isolated session." -ForegroundColor Red; exit 1 } }
$snapshotHash = Get-Sha256 (Join-Path $ReleaseTree $SnapshotPath)
if ($snapshotHash -ne $StubSha256) { Write-Host 'STOPPED: the release tree does not carry the withheld CFBD snapshot stub (manifest [WH] hash mismatch)' -ForegroundColor Red; exit 1 }
Pass "release tree $ReleaseTree carries the withheld snapshot stub ($($StubSha256.Substring(0, 16))...): profiles use server-side fact delivery"
# activation provenance (read-only files of the source database's verified local activation)
$staging = Join-Path $repo 'frontend\staging\local-functional-test-logs'
$capital = Get-Content -LiteralPath (Join-Path $staging 'p28-draft-capital-activation.json') -Raw | ConvertFrom-Json
$durable = Get-Content -LiteralPath (Join-Path $staging 'p28-durable-transactions-activation.json') -Raw | ConvertFrom-Json
if ($capital.contract -ne 'P28_LOCAL_DRAFT_CAPITAL_ACTIVATION_V1' -or $capital.enabled -ne $true -or $capital.database -ne $SourceDatabase -or $capital.revision -ne 'f8d2c9a71b44' -or
    (Get-LfSha256 (Join-Path $ReleaseTree 'frontend\data\p28-draft-capital-ownership-reconciliation.json')) -ne (Get-LfSha256 (Join-Path $repo 'frontend\data\p28-draft-capital-ownership-reconciliation.json')) -or
    (Get-Sha256 (Join-Path $repo 'frontend\data\p28-draft-capital-ownership-reconciliation.json')) -ne "$($capital.artifactSha256)".ToLower()) { Write-Host 'STOPPED: draft-capital activation record does not verify for the source database and the release artifact' -ForegroundColor Red; exit 1 }
$durableMigration = 'alembic\versions\a91c7e4d2b10_add_durable_trade_history_and_baselines.py'
if ($durable.contract -ne 'P28_LOCAL_DURABLE_TRANSACTIONS_V1' -or $durable.enabled -ne $true -or $durable.database -ne $SourceDatabase -or $durable.revision -ne 'a91c7e4d2b10' -or
    (Get-LfSha256 (Join-Path $ReleaseTree $durableMigration)) -ne (Get-LfSha256 (Join-Path $repo $durableMigration)) -or
    (Get-Sha256 (Join-Path $repo $durableMigration)) -ne "$($durable.migrationSha256)".ToLower()) { Write-Host 'STOPPED: durable-transaction activation record does not verify for the source database and the release migration' -ForegroundColor Red; exit 1 }
Pass "local activation records verified for $SourceDatabase (draft capital f8d2c9a71b44, durable trades a91c7e4d2b10); release artifacts identical"
$authLines = @(Get-Content -LiteralPath (Join-Path $repo 'frontend\.env.local') | Where-Object { $_ -match '^\s*VITE_LBHT_AUTH_SUPABASE_(URL|ANON_KEY)\s*=' })
if ($authLines.Count -ne 2) { Write-Host 'STOPPED: frontend\.env.local must define VITE_LBHT_AUTH_SUPABASE_URL and VITE_LBHT_AUTH_SUPABASE_ANON_KEY (sign-in)' -ForegroundColor Red; exit 1 }

# ---------- ports ----------
if ((Stop-OwnServers) -gt 0) { $deadline = (Get-Date).AddSeconds(15); while (((Get-Listener $BackendPort) -or (Get-Listener $FrontendPort)) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 300 } }
foreach ($port in @($BackendPort, $FrontendPort)) {
  $owner = Get-Listener $port
  if ($owner) { Write-Host "STOPPED: port $port is held by PID $($owner.ProcessId) ($($owner.Name)), which this launcher did not start. Nothing was stopped." -ForegroundColor Red; exit 1 }
}

# ---------- isolated environment ----------
$isolated = @('PGHOST','PGPORT','PGUSER','PGPASSWORD','PGSSLMODE','PGDATABASE','PGSERVICE','PGPASSFILE','PGOPTIONS','DATABASE_URL','LBHT_LOCAL_DATABASE_MODE','LBHT_LOCAL_DATABASE_USER','LBHT_LOCAL_DATABASE_PASSWORD','LBHT_LOCAL_DATABASE_HOST','LBHT_LOCAL_DATABASE_PORT','LBHT_LOCAL_DATABASE_NAME','LBHT_LOCAL_DATABASE_DISCOVERY','LBHT_FACTS_MATERIALIZE_REMOTE','CFBD_API_KEY','LBHT_CFBD_EXECUTION_AUTHORIZED','LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED','LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED','VITE_API_PROXY_TARGET','VITE_ALLOW_REMOTE_API_MUTATION','VITE_API_URL','VITE_LBHT_FORCE_FACT_DELIVERY','VITE_LBHT_AUTH_SUPABASE_URL','VITE_LBHT_AUTH_SUPABASE_ANON_KEY')
$saved = @{}; foreach ($n in $isolated) { $saved[$n] = [Environment]::GetEnvironmentVariable($n, 'Process'); [Environment]::SetEnvironmentVariable($n, $null, 'Process') }
$password = ''
if (-not $TrustAuthentication) {
  $secure = Read-Host 'Local non-production PostgreSQL password' -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
$env:PGHOST = '127.0.0.1'; $env:PGPORT = [string]$DatabasePort; $env:PGUSER = $DatabaseUser; $env:PGSSLMODE = 'disable'; $env:PGOPTIONS = '-c client_min_messages=warning'
if ($password) { $env:PGPASSWORD = $password }
function Get-Url([string]$Database) { $auth = if ($password) { "${DatabaseUser}:$([uri]::EscapeDataString($password))" } else { $DatabaseUser }; return "postgresql://$auth@127.0.0.1:$DatabasePort/$Database" }
function Get-One([string]$Database, [string]$Sql) {
  $out = & $psql -X -A -t -q -v ON_ERROR_STOP=1 -d $Database -c $Sql
  if ($LASTEXITCODE -ne 0) { Stop-Safely "query failed on ${Database}: $Sql" }
  return (@($out) -join "`n").Trim()
}
function Get-Comment([string]$Database) { return Get-One postgres "select coalesce(shobj_description(oid, 'pg_database'), '') from pg_database where datname = '$Database'" }
function Test-Database([string]$Database) { return (Get-One postgres "select count(*) from pg_database where datname = '$Database'") -ne '0' }
$backendProc = $null; $frontendProc = $null; $ready = $false
try {
  if ((Get-One postgres 'select 1') -ne '1') { Stop-Safely 'cannot connect to the local PostgreSQL' }

  # ---------- acceptance database from the V21 baseline ----------
  if (-not (Test-Database $BaselineDatabase)) { Stop-Safely "the V21 baseline $BaselineDatabase does not exist; run Invoke-Beta13ReleaseMigrationRehearsal.ps1 first" }
  $baseMarker = Get-Comment $BaselineDatabase
  $fields = @{}; foreach ($kv in $baseMarker.Split(';')) { $pair = $kv.Split('=', 2); if ($pair.Count -eq 2) { $fields[$pair[0]] = $pair[1] } }
  if ($baseMarker -notlike 'lbht-mds-release-baseline;*' -or $fields['state'] -ne 'READY' -or $fields['rev'] -ne 'V21' -or $fields['head'] -ne $BaselineHead -or $fields['source'] -ne $SourceDatabase) { Stop-Safely "$BaselineDatabase is not a READY V21 baseline of $SourceDatabase ($baseMarker)" }
  if ((Get-One $BaselineDatabase 'select version_num from alembic_version') -ne $BaselineHead) { Stop-Safely "$BaselineDatabase is not at $BaselineHead" }
  Pass "V21 baseline verified: $BaselineDatabase (source $SourceDatabase, built $($fields['built']), basefp $($fields['basefp']))"
  if (Test-Database $AcceptanceDatabase) {
    $acc = Get-Comment $AcceptanceDatabase
    if ($acc -notlike "$AcceptanceMarker;*") { Stop-Safely "$AcceptanceDatabase exists without this launcher's marker; it was not touched" }
    $reuse = (-not $ResetAcceptanceDatabase) -and $acc -like '*state=READY*' -and $acc -like "*basefp=$($fields['basefp'])*"
    if (-not $reuse) {
      if ((Get-One postgres "select count(*) from pg_stat_activity where datname = '$AcceptanceDatabase'") -ne '0') { Stop-Safely "$AcceptanceDatabase has open connections; stop the acceptance servers first (-Stop)" }
      & $dropdb $AcceptanceDatabase; if ($LASTEXITCODE -ne 0) { Stop-Safely "dropdb $AcceptanceDatabase failed" }
      Write-Host "      removed earlier acceptance database ($(if ($ResetAcceptanceDatabase) { 'reset requested' } else { 'not READY or built from an older baseline' }))"
    }
  }
  if (-not (Test-Database $AcceptanceDatabase)) {
    & $createdb -T $BaselineDatabase $AcceptanceDatabase; if ($LASTEXITCODE -ne 0) { Stop-Safely "createdb $AcceptanceDatabase failed (is the baseline in use?)" }
    Get-One postgres "comment on database $AcceptanceDatabase is '$AcceptanceMarker;rev=$Revision;state=PREPARING;baseline=$BaselineDatabase;basefp=$($fields['basefp'])'" | Out-Null
    $env:DATABASE_URL = Get-Url $AcceptanceDatabase
    Push-Location $ReleaseTree
    try { & $python -m alembic upgrade $TargetHead; $code = $LASTEXITCODE } finally { Pop-Location; $env:DATABASE_URL = $null }
    if ($code -ne 0 -or (Get-One $AcceptanceDatabase 'select version_num from alembic_version') -ne $TargetHead) { Stop-Safely "release migrations to $TargetHead failed on $AcceptanceDatabase" }
    $out = & $python (Join-Path $ReleaseTree 'backend\scripts\materialize_fie_prospect_facts.py') $FactRecords (Get-Url $AcceptanceDatabase)
    if ($LASTEXITCODE -ne 0) { Stop-Safely 'fact materialization failed' }
    $m = ($out | Select-Object -Last 1) | ConvertFrom-Json
    if ($m.records -lt 1 -or $m.inserted -ne $m.records) { Stop-Safely "fact materialization inserted $($m.inserted) of $($m.records)" }
    Get-One postgres "comment on database $AcceptanceDatabase is '$AcceptanceMarker;rev=$Revision;state=READY;baseline=$BaselineDatabase;basefp=$($fields['basefp']);created=$((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))'" | Out-Null
    Pass "acceptance database $AcceptanceDatabase created from the baseline, migrated $BaselineHead -> a3c5e7f9b2d4 -> b13e5a7c9d21 -> $TargetHead with the release migrations, $($m.inserted) facts materialized"
  } else {
    if ((Get-One $AcceptanceDatabase 'select version_num from alembic_version') -ne $TargetHead) { Stop-Safely "$AcceptanceDatabase is not at $TargetHead; start with -ResetAcceptanceDatabase" }
    Pass "acceptance database $AcceptanceDatabase reused (earlier acceptance drafts kept; -ResetAcceptanceDatabase rebuilds it)"
  }
  $facts = Get-One $AcceptanceDatabase 'select count(*) from fie_prospect_fact_projections'
  $summary = Get-One $AcceptanceDatabase "select format('%s drafts (%s owned), %s transactions (%s trades, %s restarts), %s contributor reports, %s teams, %s players', (select count(*) from mock_drafts), (select count(*) from mock_drafts where owner_user_id is not null), (select count(*) from draft_transactions), (select count(*) from draft_transactions where transaction_type = 'TRADE'), (select count(*) from draft_transactions where transaction_type = 'RESTART'), (select count(*) from contributor_scouting_reports), (select count(*) from teams), (select count(*) from players))"
  if ([int]$facts -lt 1) { Stop-Safely 'no materialized facts in the acceptance database' }
  Pass "acceptance data: $summary; $facts fact projections; owner_user_id $(Get-One $AcceptanceDatabase "select format_type(atttypid, atttypmod) from pg_attribute where attrelid = 'public.mock_drafts'::regclass and attname = 'owner_user_id'") (production type)"

  # ---------- backend (release tree, acceptance database only) ----------
  New-Item -ItemType Directory -Force -Path $logDir | Out-Null
  foreach ($name in @('LBHT_AUTH_SUPABASE_PROJECT_REF','LBHT_AUTH_SUPABASE_URL','LBHT_AUTH_SUPABASE_ANON_KEY','LBHT_PRIVATE_BETA_OWNER_USER_IDS','LBHT_PRIVATE_BETA_TESTER_USER_IDS','LBHT_CONTENT_ADMIN_USER_IDS','LBHT_PROMOTION_ADMIN_USER_IDS')) {
    $u = [Environment]::GetEnvironmentVariable($name, 'User'); if ($u) { [Environment]::SetEnvironmentVariable($name, $u, 'Process') }
  }
  $missing = @('LBHT_AUTH_SUPABASE_PROJECT_REF','LBHT_AUTH_SUPABASE_URL','LBHT_AUTH_SUPABASE_ANON_KEY','LBHT_PRIVATE_BETA_OWNER_USER_IDS') | Where-Object { -not [Environment]::GetEnvironmentVariable($_, 'Process') }
  if ($missing.Count) { Stop-Safely "backend sign-in settings missing from the Windows User environment: $($missing -join ', ')" }
  $env:LBHT_LOCAL_DATABASE_MODE = 'true'; $env:LBHT_LOCAL_DATABASE_HOST = '127.0.0.1'; $env:LBHT_LOCAL_DATABASE_PORT = [string]$DatabasePort
  $env:LBHT_LOCAL_DATABASE_NAME = $AcceptanceDatabase; $env:LBHT_LOCAL_DATABASE_USER = $DatabaseUser; $env:LBHT_LOCAL_DATABASE_PASSWORD = $(if ($password) { $password } else { 'trust-authentication-test-cluster' }); $env:LBHT_LOCAL_DATABASE_DISCOVERY = 'false'
  $env:LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED = 'true'; $env:LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED = 'true'
  $backendProc = Start-Process -FilePath $python -ArgumentList @('-m','uvicorn','backend.main:app','--host','127.0.0.1','--port',"$BackendPort") -WorkingDirectory $ReleaseTree -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'backend.stdout.log') -RedirectStandardError (Join-Path $logDir 'backend.stderr.log') -PassThru
  foreach ($n in @('LBHT_LOCAL_DATABASE_MODE','LBHT_LOCAL_DATABASE_HOST','LBHT_LOCAL_DATABASE_PORT','LBHT_LOCAL_DATABASE_NAME','LBHT_LOCAL_DATABASE_USER','LBHT_LOCAL_DATABASE_PASSWORD','LBHT_LOCAL_DATABASE_DISCOVERY','LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED','LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED')) { [Environment]::SetEnvironmentVariable($n, $null, 'Process') }
  $teams = $null; $deadline = (Get-Date).AddSeconds(60)
  while (-not $teams -and (Get-Date) -lt $deadline) { try { $teams = Invoke-RestMethod -Uri "http://127.0.0.1:$BackendPort/teams/?year=2026&limit=32" -TimeoutSec 5 } catch { Start-Sleep -Milliseconds 700 } }
  if (@($teams).Count -ne 32) { Stop-Safely "backend did not serve 32 teams (see $logDir\backend.stderr.log)" }
  function Get-Status([string]$Uri) { try { Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec 10 | Out-Null; return 200 } catch { if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode } else { return 0 } } }
  $access = Get-Status "http://127.0.0.1:$BackendPort/beta/access"; if ($access -ne 401) { Stop-Safely "unauthenticated /beta/access returned $access (expected 401; 503 means sign-in settings are not visible)" }
  $factStatus = Get-Status "http://127.0.0.1:$BackendPort/prospect-intelligence/facts/probe"; if ($factStatus -ne 401) { Stop-Safely "unauthenticated fact delivery returned $factStatus (expected 401: members only)" }
  if ((Get-One postgres "select count(*) from pg_stat_activity where datname = '$AcceptanceDatabase' and pid <> pg_backend_pid()") -eq '0') { Stop-Safely 'the backend is not connected to the acceptance database' }
  $listener = Get-Listener $BackendPort; if (-not $listener -or -not (Test-Descends ([int]$listener.ProcessId) $backendProc.Id)) { Stop-Safely 'backend listener is not the process this launcher started' }
  Pass "backend http://127.0.0.1:$BackendPort (release tree, PID $($listener.ProcessId)): 32 teams; sign-in required (401); fact delivery members-only (401); connected to $AcceptanceDatabase only"

  # ---------- frontend (release tree, local proxy only) ----------
  foreach ($line in $authLines) { $kv = $line.Split('=', 2); [Environment]::SetEnvironmentVariable($kv[0].Trim(), $kv[1].Trim().Trim('"').Trim("'"), 'Process') }
  $env:VITE_API_PROXY_TARGET = "http://127.0.0.1:$BackendPort"; $env:VITE_ALLOW_REMOTE_API_MUTATION = 'false'
  $frontendProc = Start-Process -FilePath 'npm.cmd' -ArgumentList @('run','dev','--','--host','127.0.0.1','--port',"$FrontendPort",'--strictPort') -WorkingDirectory $releaseFrontend -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'frontend.stdout.log') -RedirectStandardError (Join-Path $logDir 'frontend.stderr.log') -PassThru
  foreach ($n in @('VITE_LBHT_AUTH_SUPABASE_URL','VITE_LBHT_AUTH_SUPABASE_ANON_KEY','VITE_API_PROXY_TARGET','VITE_ALLOW_REMOTE_API_MUTATION')) { [Environment]::SetEnvironmentVariable($n, $null, 'Process') }
  $proxyTeams = $null; $deadline = (Get-Date).AddSeconds(90)
  while (-not $proxyTeams -and (Get-Date) -lt $deadline) { try { $proxyTeams = Invoke-RestMethod -Uri "http://127.0.0.1:$FrontendPort/api/teams/?year=2026&limit=32" -TimeoutSec 5 } catch { Start-Sleep -Milliseconds 700 } }
  if (@($proxyTeams).Count -ne 32) { Stop-Safely "frontend proxy did not reach the backend (see $logDir\frontend.stderr.log)" }
  $page = (Invoke-WebRequest -Uri "http://127.0.0.1:$FrontendPort/" -UseBasicParsing -TimeoutSec 30).Content
  if ($page -notmatch '<div id="root">') { Stop-Safely 'frontend did not serve the application page' }
  $fl = Get-Listener $FrontendPort; if (-not $fl -or -not (Test-Descends ([int]$fl.ProcessId) $frontendProc.Id)) { Stop-Safely 'frontend listener is not the process this launcher started' }
  Pass "frontend http://127.0.0.1:$FrontendPort (release tree, PID $($fl.ProcessId)): application served; /api proxy -> 127.0.0.1:$BackendPort (32 teams); remote API mutation blocked"

  New-Item -ItemType Directory -Force -Path $StateDirectory | Out-Null
  [pscustomobject]@{ revision = $Revision; started = (Get-Date).ToUniversalTime().ToString('o'); database = $AcceptanceDatabase; releaseTree = $ReleaseTree; servers = @(
    [pscustomobject]@{ role = 'backend'; port = $BackendPort; launcherPid = $backendProc.Id },
    [pscustomobject]@{ role = 'frontend'; port = $FrontendPort; launcherPid = $frontendProc.Id }) } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $stateFile -Encoding UTF8
  $ready = $true
  Write-Host ''
  Write-Host "ACCEPTANCE SESSION READY: http://127.0.0.1:$FrontendPort  (backend http://127.0.0.1:$BackendPort, database $AcceptanceDatabase). Port 8000 untouched." -ForegroundColor Green
  if ($FrontendPort -eq 5173) { Write-Host 'Phone: http://192.168.86.69:5173 through the existing port proxy.' } else { Write-Host 'Mobile: use the browser device toolbar at 375 x 812, or restart with -FrontendPort 5173 for a real phone via 192.168.86.69:5173.' }
  Write-Host "Checklist: LBHT_MDS_GATES_2_4_ACCEPTANCE_20261204.md   Logs: $logDir   Stop: ...\Start-Beta13Acceptance.ps1 -Stop"
}
catch { Write-Host $_.Exception.Message -ForegroundColor Red }
finally {
  if (-not $ready) {
    foreach ($p in @($frontendProc, $backendProc)) { if ($p) { & cmd.exe /c "taskkill /T /F /PID $($p.Id) >nul 2>&1" } }
    if ($backendProc -or $frontendProc) { Write-Host 'Servers started by this attempt were stopped. Nothing else was touched.' }
  }
  foreach ($n in $saved.Keys) { [Environment]::SetEnvironmentVariable($n, $saved[$n], 'Process') }
  $password = $null; $env:PGPASSWORD = $null
}
if (-not $ready) { exit 1 }
exit 0
