# LBHT MDS V25.5: guarded startup for the owner acceptance session (Windows PowerShell 5.1).
# Derived from Start-Beta13Acceptance.ps1 (V47) with the same isolation guarantees.
#
# WHAT RUNS
#   * Code: the V25.5 RELEASE worktree (default ..\MDS-v255-claude, base d021e79 = production backend 851c163 + docs).
#   * Database: a NEW local database cloned from the BETA-13 acceptance database lbht_mds_acceptance (your earlier
#     acceptance drafts, graded under engine 1.0.0, so saved-draft compatibility is tested on real saved drafts),
#     upgraded with the real release migration c6e8a0b2d4f6 -> e3a9c5d7f1b8, and given the two owner-authorized prospects
#     with the unmodified Package C materializer (insert-only). Its name follows the materializer's approved disposable
#     pattern lbht_fie_inventory_rehearsal_<14 digits>; the source database is only read (as a template).
#     The V25.5 acceptance database is kept between starts; -ResetAcceptanceDatabase rebuilds it.
#   * Backend 127.0.0.1:8003 (uvicorn), frontend 127.0.0.1:5176 (Vite dev server, /api proxy to 8003 only).
#
# ISOLATION
#   * Port 8000 and its process are only reported. A target port held by anything other than this launcher's own earlier
#     servers stops the script; nothing else is ever stopped.
#   * DATABASE_URL, PG*, LBHT_LOCAL_DATABASE_*, CFBD settings are removed from this process (Windows User settings are
#     untouched), so neither server can reach production data or CFBD. Sign-in uses the LBHT Supabase Auth project
#     (identity only, as in every earlier acceptance session); no production database, API or deployment is addressed.
#
# Run from any directory (one local PostgreSQL password prompt; nothing is stored):
#   powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Users\zeyga\NFL-Mock-Draft-Simulator-main\MDS-v255-claude\frontend\scripts\Start-V255Acceptance.ps1"
# Stop the acceptance servers afterwards: add -Stop. Real phone via the existing 192.168.86.69:5173 proxy: add -FrontendPort 5173.
param(
  [int]$BackendPort = 8003,
  [int]$FrontendPort = 5176,
  [string]$SourceDatabase = 'lbht_mds_acceptance',
  [int]$DatabasePort = 55432,
  [string]$DatabaseUser = 'postgres',
  [string]$PgBin = 'D:\Program Files\PostgreSQL\17\bin',
  [string]$AuthEnvFile = 'C:\Users\zeyga\NFL-Mock-Draft-Simulator-main\NFL-Mock-Draft-Simulator-main\frontend\.env.local',
  [string]$StateDirectory = (Join-Path $env:LOCALAPPDATA 'LBHT\AcceptanceV255'),
  [switch]$ResetAcceptanceDatabase,
  [switch]$Stop,
  # Optional, for unattended runs against a disposable test server; normally the password is prompted.
  [Security.SecureString]$LocalPassword
)
$ErrorActionPreference = 'Stop'
$Revision = 'V25.5-A1'; $SourceHead = 'c6e8a0b2d4f6'; $TargetHead = 'e3a9c5d7f1b8'; $ProductionBase = 'd021e79'
$Marker = 'lbht-mds-v255-acceptance'; $NamePattern = '^lbht_fie_inventory_rehearsal_\d{14}$'
$SnapshotPath = 'frontend\src\data\footballIntelligence\prospectCatalog\generated\B13CFBDBulkFactsSnapshot.json'
function Stop-Safely([string]$Message) { throw "STOPPED: $Message" }
# PowerShell 5.1: with ErrorActionPreference Stop, a native command's stderr line (Alembic INFO logs, warnings) becomes a
# terminating error whenever output is captured or redirected. Native commands run through Invoke-Native: errors are set
# to Continue for that call only, and success is judged ONLY by the exit code.
function Invoke-Native([string]$FilePath, [string[]]$Arguments) {
  $previous = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $lines = @(& $FilePath @Arguments 2>&1 | ForEach-Object { "$_" }); $code = $LASTEXITCODE } finally { $ErrorActionPreference = $previous }
  return @{ ExitCode = $code; Lines = $lines }
}
function Pass([string]$Message) { Write-Host "PASS  $Message" -ForegroundColor Green }

$ReleaseTree = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$python = Join-Path $ReleaseTree 'venv\Scripts\python.exe'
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
  if (-not (Test-Path -LiteralPath $stateFile)) { return 0 }
  $state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json; $stopped = 0
  foreach ($s in @($state.servers)) {
    $listener = Get-Listener ([int]$s.port)
    $launcher = Get-CimInstance Win32_Process -Filter "ProcessId=$($s.launcherPid)" -ErrorAction SilentlyContinue
    if ($listener -and $launcher -and (Test-Descends ([int]$listener.ProcessId) ([int]$s.launcherPid))) {
      & cmd.exe /c "taskkill /T /F /PID $([int]$s.launcherPid) >nul 2>&1"
      Write-Host "      stopped V25.5 acceptance $($s.role) on port $($s.port) (launcher PID $($s.launcherPid))"; $stopped++
    } elseif ($launcher -and -not $listener) { & cmd.exe /c "taskkill /T /F /PID $([int]$s.launcherPid) >nul 2>&1" }
  }
  Remove-Item -LiteralPath $stateFile -Force
  return $stopped
}

$p8000 = Get-Listener 8000
if ($p8000) { Write-Host "Port 8000: PID $($p8000.ProcessId) ($($p8000.Name)) left running, not touched." } else { Write-Host 'Port 8000: no listener (nothing to preserve).' }
if ($Stop) { $n = Stop-OwnServers; Write-Host "V25.5 acceptance servers stopped: $n. Port 8000 and every other process untouched. The acceptance database is kept."; exit 0 }

# ---------- static preconditions ----------
$releaseFrontend = Join-Path $ReleaseTree 'frontend'
foreach ($p in @($python, $psql, $createdb, $dropdb, $AuthEnvFile, (Join-Path $ReleaseTree 'backend\main.py'), (Join-Path $ReleaseTree 'alembic.ini'), (Join-Path $releaseFrontend 'node_modules'),
                 (Join-Path $ReleaseTree 'alembic\versions\e3a9c5d7f1b8_create_draft_evaluation_snapshots.py'), (Join-Path $ReleaseTree 'backend\scripts\materialize_fie_phase3_inventory_additions.py'))) {
  if (-not (Test-Path -LiteralPath $p)) { Write-Host "STOPPED: missing $p" -ForegroundColor Red; exit 1 }
}
if (@(8000, $BackendPort) -contains $FrontendPort -or $BackendPort -eq 8000) { Write-Host 'STOPPED: port 8000 is never used; backend and frontend ports must differ' -ForegroundColor Red; exit 1 }
if ($SourceDatabase -notmatch '^[a-z_][a-z0-9_]{0,62}$') { Write-Host 'STOPPED: source database must be a plain lowercase identifier' -ForegroundColor Red; exit 1 }
foreach ($envFile in @((Join-Path $ReleaseTree '.env'), (Join-Path $ReleaseTree 'backend\.env'))) { if (Test-Path -LiteralPath $envFile) { Write-Host "STOPPED: $envFile exists; the backend would load it (load_dotenv). Remove it for an isolated session." -ForegroundColor Red; exit 1 } }
Push-Location $ReleaseTree
try { & git diff --quiet $ProductionBase -- $SnapshotPath; $snapshotSame = ($LASTEXITCODE -eq 0) } finally { Pop-Location }
if (-not $snapshotSame) { Write-Host "STOPPED: the release tree's CFBD snapshot differs from the production baseline $ProductionBase" -ForegroundColor Red; exit 1 }
Pass "release tree $ReleaseTree; withheld CFBD snapshot identical to the production baseline $ProductionBase"
$package = Get-Content -LiteralPath (Join-Path $ReleaseTree 'frontend\data\fie-phase3-inventory-additions.json') -Raw | ConvertFrom-Json
if ($package.authorizationStatus -ne 'OWNER_AUTHORIZED' -or -not $package.ownerAuthorization.authorizedBy -or -not $package.ownerAuthorization.authorizedAt) { Write-Host 'STOPPED: the Package C additions do not record the owner authorization' -ForegroundColor Red; exit 1 }
Pass "Package C additions owner-authorized ($($package.ownerAuthorization.authorizedAt)): $((@($package.rows) | ForEach-Object { "$($_.displayName) ($($_.position), $($_.program))" }) -join ', ')"
$authLines = @(Get-Content -LiteralPath $AuthEnvFile | Where-Object { $_ -match '^\s*VITE_LBHT_AUTH_SUPABASE_(URL|ANON_KEY)\s*=' })
if ($authLines.Count -ne 2) { Write-Host "STOPPED: $AuthEnvFile must define VITE_LBHT_AUTH_SUPABASE_URL and VITE_LBHT_AUTH_SUPABASE_ANON_KEY (sign-in)" -ForegroundColor Red; exit 1 }

# ---------- ports ----------
if ((Stop-OwnServers) -gt 0) { $deadline = (Get-Date).AddSeconds(15); while (((Get-Listener $BackendPort) -or (Get-Listener $FrontendPort)) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 300 } }
foreach ($port in @($BackendPort, $FrontendPort)) {
  $owner = Get-Listener $port
  if ($owner) { Write-Host "STOPPED: port $port is held by PID $($owner.ProcessId) ($($owner.Name)), which this launcher did not start. Nothing was stopped." -ForegroundColor Red; exit 1 }
}

# ---------- isolated environment ----------
$isolated = @('PGHOST','PGPORT','PGUSER','PGPASSWORD','PGSSLMODE','PGDATABASE','PGSERVICE','PGPASSFILE','PGOPTIONS','DATABASE_URL','LBHT_LOCAL_DATABASE_MODE','LBHT_LOCAL_DATABASE_USER','LBHT_LOCAL_DATABASE_PASSWORD','LBHT_LOCAL_DATABASE_HOST','LBHT_LOCAL_DATABASE_PORT','LBHT_LOCAL_DATABASE_NAME','LBHT_LOCAL_DATABASE_DISCOVERY','LBHT_FACTS_MATERIALIZE_REMOTE','CFBD_API_KEY','LBHT_CFBD_EXECUTION_AUTHORIZED')
$saved = @{}; foreach ($n in $isolated) { $saved[$n] = [Environment]::GetEnvironmentVariable($n, 'Process'); [Environment]::SetEnvironmentVariable($n, $null, 'Process') }
$secure = if ($LocalPassword) { $LocalPassword } else { Read-Host 'Local non-production PostgreSQL password' -AsSecureString }
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
$env:PGHOST = '127.0.0.1'; $env:PGPORT = [string]$DatabasePort; $env:PGUSER = $DatabaseUser; $env:PGSSLMODE = 'disable'; $env:PGOPTIONS = '-c client_min_messages=warning'
$env:PGPASSWORD = $password
function Get-Url([string]$Database) { return "postgresql://${DatabaseUser}:$([uri]::EscapeDataString($password))@127.0.0.1:$DatabasePort/$Database" }
function Get-One([string]$Database, [string]$Sql) {
  $out = & $psql -X -A -t -q -v ON_ERROR_STOP=1 -d $Database -c $Sql
  if ($LASTEXITCODE -ne 0) { Stop-Safely "query failed on ${Database}: $Sql" }
  return (@($out) -join "`n").Trim()
}
function Test-Database([string]$Database) { return (Get-One postgres "select count(*) from pg_database where datname = '$Database'") -ne '0' }
$backendProc = $null; $frontendProc = $null; $ready = $false
try {
  if ((Get-One postgres 'select 1') -ne '1') { Stop-Safely 'cannot connect to the local PostgreSQL' }

  # ---------- V25.5 acceptance database ----------
  $existing = @((Get-One postgres "select datname from pg_database where coalesce(shobj_description(oid, 'pg_database'), '') like '$Marker;%' order by datname") -split "`n" | Where-Object { $_ })
  foreach ($name in $existing) { if ($name -notmatch $NamePattern) { Stop-Safely "a database marked $Marker has an unexpected name ($name); nothing was touched" } }
  $AcceptanceDatabase = $null
  if ($existing.Count -gt 0) {
    $candidate = $existing[-1]
    $comment = Get-One postgres "select shobj_description(oid, 'pg_database') from pg_database where datname = '$candidate'"
    if ($ResetAcceptanceDatabase -or $comment -notlike '*state=READY*') {
      foreach ($name in $existing) {
        if ((Get-One postgres "select count(*) from pg_stat_activity where datname = '$name'") -ne '0') { Stop-Safely "$name has open connections; stop the acceptance servers first (-Stop)" }
        if ((Invoke-Native $dropdb @($name)).ExitCode -ne 0) { Stop-Safely "dropdb $name failed" }
        Write-Host "      removed earlier V25.5 acceptance database $name ($(if ($ResetAcceptanceDatabase) { 'reset requested' } else { 'not READY' }))"
      }
    } else { $AcceptanceDatabase = $candidate }
  }
  if (-not $AcceptanceDatabase) {
    if (-not (Test-Database $SourceDatabase)) { Stop-Safely "source database $SourceDatabase does not exist" }
    if ((Get-One postgres "select coalesce(shobj_description(oid, 'pg_database'), '') from pg_database where datname = '$SourceDatabase'") -notlike 'lbht-mds-acceptance;*state=READY*') { Stop-Safely "$SourceDatabase is not a READY BETA-13 acceptance database" }
    if ((Get-One $SourceDatabase 'select version_num from alembic_version') -ne $SourceHead) { Stop-Safely "$SourceDatabase is not at the production revision $SourceHead" }
    if ((Get-One postgres "select count(*) from pg_stat_activity where datname = '$SourceDatabase'") -ne '0') { Stop-Safely "$SourceDatabase is in use (stop the BETA-13 acceptance servers: Start-Beta13Acceptance.ps1 -Stop); it is only read as a template" }
    $AcceptanceDatabase = 'lbht_fie_inventory_rehearsal_' + (Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmss')
    if ((Invoke-Native $createdb @("-T", $SourceDatabase, $AcceptanceDatabase)).ExitCode -ne 0) { Stop-Safely "createdb $AcceptanceDatabase failed" }
    Get-One postgres "comment on database $AcceptanceDatabase is '$Marker;rev=$Revision;state=PREPARING;source=$SourceDatabase'" | Out-Null
    $env:DATABASE_URL = Get-Url $AcceptanceDatabase
    Push-Location $ReleaseTree
    try { $r = Invoke-Native $python @('-m', 'alembic', 'upgrade', $TargetHead); $code = $r.ExitCode; $r.Lines | Where-Object { $_ -match 'Running upgrade|ERROR|Error' } | ForEach-Object { Write-Host "      $_" } } finally { Pop-Location; $env:DATABASE_URL = $null }
    if ($code -ne 0 -or (Get-One $AcceptanceDatabase 'select version_num from alembic_version') -ne $TargetHead) { Stop-Safely "release migration to $TargetHead failed on $AcceptanceDatabase" }
    Pass "acceptance database $AcceptanceDatabase cloned from $SourceDatabase and migrated $SourceHead -> $TargetHead with the release migration"
    $env:PGDATABASE = $AcceptanceDatabase
    $materializer = Join-Path $ReleaseTree 'backend\scripts\materialize_fie_phase3_inventory_additions.py'
    $r = Invoke-Native $python @($materializer, '--mode', 'apply', '--scope', 'rehearsal', '--expected-database', $AcceptanceDatabase, '--confirmation', "ADD FIE PHASE3 INVENTORY INTO $AcceptanceDatabase")
    $env:PGDATABASE = $null
    if ($r.ExitCode -ne 0) { Write-Host ($r.Lines | Select-Object -Last 5 | Out-String); Stop-Safely 'Package C materialization failed (the source must hold the complete 445-row inventory)' }
    Get-One postgres "comment on database $AcceptanceDatabase is '$Marker;rev=$Revision;state=READY;source=$SourceDatabase;created=$((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))'" | Out-Null
    Pass 'Package C: Elijah Green and Jalyn Crawford materialized (insert-only)'
  } else {
    if ((Get-One $AcceptanceDatabase 'select version_num from alembic_version') -ne $TargetHead) { Stop-Safely "$AcceptanceDatabase is not at $TargetHead; start with -ResetAcceptanceDatabase" }
    Pass "acceptance database $AcceptanceDatabase reused (earlier V25.5 acceptance drafts kept; -ResetAcceptanceDatabase rebuilds it)"
  }
  $added = Get-One $AcceptanceDatabase "select count(*) from players where year = 2027 and name in ('Elijah Green', 'Jalyn Crawford')"
  if ($added -ne '2') { Stop-Safely "expected both authorized prospects in $AcceptanceDatabase, found $added" }
  $summary = Get-One $AcceptanceDatabase "select format('%s players (2027), %s drafts (%s owned), %s evaluation snapshots', (select count(*) from players where year = 2027), (select count(*) from mock_drafts), (select count(*) from mock_drafts where owner_user_id is not null), (select count(*) from draft_evaluation_snapshots))"
  Pass "acceptance data: $summary"

  # ---------- backend (release tree, acceptance database only) ----------
  New-Item -ItemType Directory -Force -Path $logDir | Out-Null
  foreach ($name in @('LBHT_AUTH_SUPABASE_PROJECT_REF','LBHT_AUTH_SUPABASE_URL','LBHT_AUTH_SUPABASE_ANON_KEY','LBHT_PRIVATE_BETA_OWNER_USER_IDS','LBHT_PRIVATE_BETA_TESTER_USER_IDS','LBHT_CONTENT_ADMIN_USER_IDS','LBHT_PROMOTION_ADMIN_USER_IDS')) {
    $u = [Environment]::GetEnvironmentVariable($name, 'User'); if ($u) { [Environment]::SetEnvironmentVariable($name, $u, 'Process') }
  }
  $missing = @('LBHT_AUTH_SUPABASE_PROJECT_REF','LBHT_AUTH_SUPABASE_URL','LBHT_AUTH_SUPABASE_ANON_KEY','LBHT_PRIVATE_BETA_OWNER_USER_IDS') | Where-Object { -not [Environment]::GetEnvironmentVariable($_, 'Process') }
  if ($missing.Count) { Stop-Safely "backend sign-in settings missing from the Windows User environment: $($missing -join ', ')" }
  $env:LBHT_LOCAL_DATABASE_MODE = 'true'; $env:LBHT_LOCAL_DATABASE_HOST = '127.0.0.1'; $env:LBHT_LOCAL_DATABASE_PORT = [string]$DatabasePort
  $env:LBHT_LOCAL_DATABASE_NAME = $AcceptanceDatabase; $env:LBHT_LOCAL_DATABASE_USER = $DatabaseUser; $env:LBHT_LOCAL_DATABASE_PASSWORD = $password; $env:LBHT_LOCAL_DATABASE_DISCOVERY = 'false'
  $env:LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED = 'true'; $env:LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED = 'true'
  $backendProc = Start-Process -FilePath $python -ArgumentList @('-m','uvicorn','backend.main:app','--host','127.0.0.1','--port',"$BackendPort") -WorkingDirectory $ReleaseTree -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'backend.stdout.log') -RedirectStandardError (Join-Path $logDir 'backend.stderr.log') -PassThru
  foreach ($n in @('LBHT_LOCAL_DATABASE_MODE','LBHT_LOCAL_DATABASE_HOST','LBHT_LOCAL_DATABASE_PORT','LBHT_LOCAL_DATABASE_NAME','LBHT_LOCAL_DATABASE_USER','LBHT_LOCAL_DATABASE_PASSWORD','LBHT_LOCAL_DATABASE_DISCOVERY','LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED','LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED')) { [Environment]::SetEnvironmentVariable($n, $null, 'Process') }
  $teams = $null; $deadline = (Get-Date).AddSeconds(60)
  while (-not $teams -and (Get-Date) -lt $deadline) { try { $teams = Invoke-RestMethod -Uri "http://127.0.0.1:$BackendPort/teams/?year=2026&limit=32" -TimeoutSec 5 } catch { Start-Sleep -Milliseconds 700 } }
  if (@($teams).Count -ne 32) { Stop-Safely "backend did not serve 32 teams (see $logDir\backend.stderr.log)" }
  function Get-Status([string]$Uri) { try { Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec 10 | Out-Null; return 200 } catch { if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode } else { return 0 } } }
  $access = Get-Status "http://127.0.0.1:$BackendPort/beta/access"; if ($access -ne 401) { Stop-Safely "unauthenticated /beta/access returned $access (expected 401; 503 means sign-in settings are not visible)" }
  $snap = Get-Status "http://127.0.0.1:$BackendPort/mock_drafts/1/evaluation-snapshot"; if ($snap -ne 401) { Stop-Safely "unauthenticated evaluation snapshot read returned $snap (expected 401)" }
  if ((Get-One postgres "select count(*) from pg_stat_activity where datname = '$AcceptanceDatabase' and pid <> pg_backend_pid()") -eq '0') { Stop-Safely 'the backend is not connected to the acceptance database' }
  $listener = Get-Listener $BackendPort; if (-not $listener -or -not (Test-Descends ([int]$listener.ProcessId) $backendProc.Id)) { Stop-Safely 'backend listener is not the process this launcher started' }
  Pass "backend http://127.0.0.1:$BackendPort (release tree, PID $($listener.ProcessId)): 32 teams; sign-in required (401); evaluation snapshots members-only (401); connected to $AcceptanceDatabase only"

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
  Pass "frontend http://127.0.0.1:$FrontendPort (release tree, PID $($fl.ProcessId)): application served; /api proxy -> 127.0.0.1:$BackendPort; remote API mutation blocked"

  New-Item -ItemType Directory -Force -Path $StateDirectory | Out-Null
  [pscustomobject]@{ revision = $Revision; started = (Get-Date).ToUniversalTime().ToString('o'); database = $AcceptanceDatabase; releaseTree = $ReleaseTree; servers = @(
    [pscustomobject]@{ role = 'backend'; port = $BackendPort; launcherPid = $backendProc.Id },
    [pscustomobject]@{ role = 'frontend'; port = $FrontendPort; launcherPid = $frontendProc.Id }) } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $stateFile -Encoding UTF8
  $ready = $true
  Write-Host ''
  Write-Host "V25.5 ACCEPTANCE SESSION READY: http://127.0.0.1:$FrontendPort  (backend http://127.0.0.1:$BackendPort, database $AcceptanceDatabase). Port 8000 untouched." -ForegroundColor Green
  Write-Host "Checklist: docs\v255\V25_5_OWNER_ACCEPTANCE_PROCEDURE.md   Logs: $logDir   Stop: add -Stop"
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
