param(
  [int]$BackendPort = 8000,
  [int]$FrontendPort = 5173,
  [string]$DatabaseHost = '127.0.0.1',
  [int]$DatabasePort = 55432,
  [string]$DatabaseName = 'lbht_g5_16_integration',
  [string]$DatabaseUser = 'postgres',
  [int]$TeamYear = 2026,
  [switch]$RecoverUniqueLocalTeamDataset,
  # BETA-07E: restart only the backend. The running frontend (and its API proxy) is
  # left untouched and only verified; it is never stopped by this mode.
  [switch]$BackendOnly,
  # BETA-09B3C: run the documented read-only depletion acceptance while the
  # verified local backend/frontend children are still alive. This switch
  # accepts no arbitrary command and does not materialize the prepared package.
  [switch]$RunBeta09B3CAcceptance,
  # BETA-07E: the known phone-testing port proxy (LAN address -> loopback frontend).
  # It is reported, never removed or changed by this script.
  [string]$MobileProxyListenAddress = '192.168.86.69',
  # BETA-13 H: a password already collected by Start-Beta13Acceptance.ps1 (one prompt per session).
  [Security.SecureString]$LocalDatabasePassword
)

$ErrorActionPreference = 'Stop'
$RepositoryRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if ($DatabaseHost -notin @('127.0.0.1', 'localhost', '::1')) { throw "Refusing non-local database destination: $DatabaseHost" }
if ($BackendPort -lt 1024 -or $FrontendPort -lt 1024 -or $DatabasePort -lt 1) { throw 'Invalid local port configuration.' }

$LogDirectory = Join-Path $RepositoryRoot 'frontend\staging\local-functional-test-logs'
$VerifiedDatabaseConfig = Join-Path $LogDirectory 'verified-local-simulator-database.json'
$DraftCapitalActivationConfig = Join-Path $LogDirectory 'p28-draft-capital-activation.json'
$DurableTransactionsActivationConfig = Join-Path $LogDirectory 'p28-durable-transactions-activation.json'
$DraftCapitalArtifact = Join-Path $RepositoryRoot 'frontend\data\p28-draft-capital-ownership-reconciliation.json'
$DurableTransactionsMigration = Join-Path $RepositoryRoot 'alembic\versions\a91c7e4d2b10_add_durable_trade_history_and_baselines.py'
$CompatibleDurableRevisions = @('a91c7e4d2b10','b82d41f0c321','c34f1e2a9b01','d45a6f3b8c21','f1a7c3d9e2b4','f2b8d4e0a6c5','a3c5e7f9b2d4','b13e5a7c9d21','c6e8a0b2d4f6')
$Python = Join-Path $RepositoryRoot 'venv\Scripts\python.exe'
$Preflight = Join-Path $RepositoryRoot 'backend\local_database_preflight.py'
if (-not (Test-Path -LiteralPath $Python -PathType Leaf)) { throw "Python runtime not found: $Python" }
if (-not (Test-Path -LiteralPath $Preflight -PathType Leaf)) { throw "Database preflight not found: $Preflight" }
New-Item -ItemType Directory -Force -Path $LogDirectory | Out-Null
if (-not $PSBoundParameters.ContainsKey('DatabaseName') -and -not $RecoverUniqueLocalTeamDataset -and (Test-Path -LiteralPath $VerifiedDatabaseConfig -PathType Leaf)) {
  $savedDatabase = Get-Content -LiteralPath $VerifiedDatabaseConfig -Raw | ConvertFrom-Json
  if ($savedDatabase.contract -eq 'P27_LOCAL_SIMULATOR_DATABASE_V1' -and -not [string]::IsNullOrWhiteSpace($savedDatabase.database)) {
    $DatabaseName = [string]$savedDatabase.database
  }
}

function Get-ProcessRecord {
  param([int]$ProcessId)
  if ($ProcessId -le 0) { return $null }
  Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction SilentlyContinue
}

function Get-PortOwner {
  param([int]$Port)
  # BETA-07E: only listeners that can collide with this script's loopback binding
  # (loopback or wildcard addresses) count. The known mobile port proxy listens on
  # the LAN address through the Windows IP Helper service; it forwards to the
  # loopback frontend, is not a conflict and must never be stopped here.
  $listenerPid = $null
  foreach ($protocol in @('tcp', 'tcpv6')) {
    foreach ($line in (netstat -ano -p $protocol)) {
      if ($line -match "^\s*TCP\s+(\S+):${Port}\s+\S+\s+LISTENING\s+(\d+)\s*$") {
        $address = $Matches[1]
        if ($address -in @('127.0.0.1', '0.0.0.0', '[::1]', '[::]')) {
          $listenerPid = [int]$Matches[2]
          break
        }
      }
    }
    if ($null -ne $listenerPid) { break }
  }
  if ($null -eq $listenerPid) { return $null }
  Get-ProcessRecord -ProcessId $listenerPid
}

function Get-KnownMobileProxyMapping {
  param([string]$ListenAddress, [int]$Port)
  # Read-only: "netsh interface portproxy show" needs no administrator rights.
  $lines = @()
  try { $lines = @(netsh interface portproxy show v4tov4 2>$null) } catch { $lines = @() }
  foreach ($line in $lines) {
    if ($line -match '^\s*(\S+)\s+(\d+)\s+(\S+)\s+(\d+)\s*$' -and $Matches[1] -eq $ListenAddress -and [int]$Matches[2] -eq $Port) {
      return [pscustomobject]@{ ListenAddress = $Matches[1]; ListenPort = [int]$Matches[2]; ConnectAddress = $Matches[3]; ConnectPort = [int]$Matches[4] }
    }
  }
  return $null
}

function Write-MobileProxyStatus {
  param([string]$ListenAddress, [int]$Port)
  if ([string]::IsNullOrWhiteSpace($ListenAddress)) { return }
  $mapping = Get-KnownMobileProxyMapping -ListenAddress $ListenAddress -Port $Port
  if ($null -eq $mapping) {
    Write-Host "Mobile proxy: no port proxy for ${ListenAddress}:${Port}. Phone testing at http://${ListenAddress}:${Port} is unavailable; desktop testing is unaffected."
    Write-Host '  To restore it, an administrator can run (unchanged by this script):'
    Write-Host "  netsh interface portproxy add v4tov4 listenaddress=${ListenAddress} listenport=${Port} connectaddress=127.0.0.1 connectport=${Port}"
    return
  }
  if ($mapping.ConnectAddress -eq '127.0.0.1' -and $mapping.ConnectPort -eq $Port) {
    Write-Host "Mobile proxy: ${ListenAddress}:${Port} -> 127.0.0.1:${Port} is present and left unchanged. Phone testing: http://${ListenAddress}:${Port}"
  } else {
    Write-Warning "Mobile proxy: ${ListenAddress}:${Port} forwards to $($mapping.ConnectAddress):$($mapping.ConnectPort), not 127.0.0.1:${Port}. It was left unchanged; phone testing may not reach this frontend."
  }
}

function Test-ProcessDescendsFrom {
  param([int]$ProcessId, [int]$AncestorProcessId)
  if ($ProcessId -le 0 -or $AncestorProcessId -le 0) { return $false }
  $current = Get-ProcessRecord -ProcessId $ProcessId
  $visited = @{}
  while ($null -ne $current -and -not $visited.ContainsKey([int]$current.ProcessId)) {
    $visited[[int]$current.ProcessId] = $true
    if ([int]$current.ProcessId -eq $AncestorProcessId) { return $true }
    if ([int]$current.ParentProcessId -le 0) { break }
    $current = Get-ProcessRecord -ProcessId ([int]$current.ParentProcessId)
  }
  return $false
}

function Test-RepositoryLineage {
  param($Process)
  $current = $Process
  $visited = @{}
  while ($null -ne $current -and -not $visited.ContainsKey([int]$current.ProcessId)) {
    $visited[[int]$current.ProcessId] = $true
    if (([string]$current.CommandLine) -match [Regex]::Escape($RepositoryRoot) -or ([string]$current.ExecutablePath) -match [Regex]::Escape($RepositoryRoot)) { return $true }
    if ([int]$current.ParentProcessId -le 0) { break }
    $current = Get-ProcessRecord -ProcessId ([int]$current.ParentProcessId)
  }
  return $false
}

function Test-ProcessRole {
  param($Process, [ValidateSet('Backend','Frontend')] [string]$Role)
  if ($null -eq $Process -or [string]::IsNullOrWhiteSpace($Process.CommandLine)) { return $false }
  if ($Role -eq 'Backend') { return ($Process.Name -ieq 'python.exe' -and $Process.CommandLine -match 'uvicorn.+backend\.main:app') }
  return ($Process.Name -ieq 'node.exe' -and $Process.CommandLine -match 'vite(?:\.js)?')
}

function Test-ApplicationProcess {
  param($Process, [ValidateSet('Backend','Frontend')] [string]$Role, [int]$ExpectedLauncherId = 0)
  if ($null -eq $Process) { return $false }
  # BETA-07E: parent-child verification. A virtual-environment python.exe is a
  # launcher that starts the base interpreter as a child; the child (the actual
  # listener) may not carry the repository path or the uvicorn arguments in its own
  # command line. The listener must be the role's executable (python.exe / node.exe),
  # and the role command must appear on the listener itself or on one of its
  # ancestors (at most 4 levels, all of the same executable name).
  $expectedName = if ($Role -eq 'Backend') { 'python.exe' } else { 'node.exe' }
  if ($Process.Name -ine $expectedName) { return $false }
  $roleMatches = $false
  $current = $Process
  $visited = @{}
  for ($depth = 0; $depth -lt 4 -and $null -ne $current -and -not $visited.ContainsKey([int]$current.ProcessId); $depth++) {
    $visited[[int]$current.ProcessId] = $true
    if ($current.Name -ine $expectedName) { break }
    if (Test-ProcessRole -Process $current -Role $Role) { $roleMatches = $true; break }
    if ([int]$current.ParentProcessId -le 0) { break }
    $current = Get-ProcessRecord -ProcessId ([int]$current.ParentProcessId)
  }
  if (-not $roleMatches) { return $false }
  if ($ExpectedLauncherId -gt 0) {
    $launcher = Get-ProcessRecord -ProcessId $ExpectedLauncherId
    if ($null -eq $launcher -or $Process.CreationDate -lt $launcher.CreationDate) { return $false }
    return Test-ProcessDescendsFrom -ProcessId ([int]$Process.ProcessId) -AncestorProcessId $ExpectedLauncherId
  }
  return Test-RepositoryLineage -Process $Process
}

function Stop-CurrentAttemptTree {
  param($Launcher, $Listener)
  $ids = @()
  if ($null -ne $Launcher) {
    $launcherId = [int]$Launcher.Id
    $allProcesses = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue)
    $pending = @($launcherId)
    while ($pending.Count -gt 0) {
      $parentId = [int]$pending[0]
      $pending = @($pending | Select-Object -Skip 1)
      $children = @($allProcesses | Where-Object { [int]$_.ParentProcessId -eq $parentId } | Select-Object -ExpandProperty ProcessId)
      $ids += $children
      $pending += $children
    }
    $ids += $launcherId
  }
  if ($null -ne $Listener) { $ids += [int]$Listener.ProcessId }
  foreach ($processId in @($ids | Select-Object -Unique | Sort-Object -Descending)) {
    Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
  }
}

function Stop-VerifiedApplicationListener {
  param([int]$Port, [ValidateSet('Backend','Frontend')] [string]$Role)
  $owner = Get-PortOwner -Port $Port
  if ($null -eq $owner) { return }
  if (-not (Test-ApplicationProcess -Process $owner -Role $Role)) {
    throw "Port $Port is owned by unverified process $($owner.ProcessId) ($($owner.Name)); refusing to stop it."
  }
  Stop-Process -Id $owner.ProcessId -Force
  $deadline = (Get-Date).AddSeconds(10)
  while ((Get-PortOwner -Port $Port) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 200 }
  if (Get-PortOwner -Port $Port) { throw "Verified $Role process did not release port $Port." }
}

# BETA-07E: the backend's LBHT authentication and access-policy settings live in the
# Windows User environment (configured in BETA-07C). A shell started before they were
# set (or by an app started earlier) does not inherit them, and the backend then fails
# closed with 503. Copy only these named settings from the User scope into this
# process when they are missing here. Values are never printed.
$LbhtBackendUserSettings = @(
  'LBHT_AUTH_SUPABASE_PROJECT_REF', 'LBHT_AUTH_SUPABASE_URL', 'LBHT_AUTH_SUPABASE_ANON_KEY',
  'LBHT_PRIVATE_BETA_OWNER_USER_IDS', 'LBHT_PRIVATE_BETA_TESTER_USER_IDS',
  'LBHT_CONTENT_ADMIN_USER_IDS', 'LBHT_PROMOTION_ADMIN_USER_IDS'
)
function Sync-LbhtBackendUserSettings {
  $loaded = @()
  foreach ($name in $LbhtBackendUserSettings) {
    # BETA-08: the saved Windows User value is authoritative. A value inherited by an
    # older terminal session must not hide an updated allowlist or administrator list.
    $current = [Environment]::GetEnvironmentVariable($name, 'Process')
    $userValue = [Environment]::GetEnvironmentVariable($name, 'User')
    if ([string]::IsNullOrWhiteSpace($userValue) -or $userValue -eq $current) { continue }
    if (-not [string]::IsNullOrWhiteSpace($userValue)) {
      [Environment]::SetEnvironmentVariable($name, $userValue, 'Process')
      $loaded += $name
    }
  }
  $missing = @('LBHT_AUTH_SUPABASE_PROJECT_REF', 'LBHT_AUTH_SUPABASE_URL', 'LBHT_AUTH_SUPABASE_ANON_KEY', 'LBHT_PRIVATE_BETA_OWNER_USER_IDS') | Where-Object { [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($_, 'Process')) }
  if ($loaded.Count) { Write-Host "Loaded backend settings from the Windows User environment: $($loaded -join ', ') (values not shown)." }
  if (@($missing).Count) { throw "Required backend settings are not configured: $(@($missing) -join ', '). Set them as Windows User environment variables (see LBHT_MDS_BETA07_PRIVATE_BETA_OPERATIONS.md); values are never read from this script's arguments." }
}

function Assert-BackendAuthenticationConfigured {
  param([int]$Port)
  # A request without credentials must be rejected as 401 (credentials missing).
  # 503 means the backend cannot see valid authentication configuration.
  $status = 0
  try {
    Invoke-WebRequest -Uri "http://127.0.0.1:${Port}/beta/access" -UseBasicParsing -TimeoutSec 10 | Out-Null
    $status = 200
  } catch {
    if ($null -ne $_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode } else { throw "Backend authentication check could not reach http://127.0.0.1:${Port}/beta/access." }
  }
  if ($status -eq 503) { throw 'Backend authentication configuration is unavailable (503). The backend process cannot see valid LBHT_AUTH_SUPABASE_* / private-beta settings.' }
  if ($status -ne 401) { throw "Unexpected unauthenticated /beta/access status $status (expected 401)." }
  Write-Host 'Backend authentication configured: unauthenticated request correctly rejected with 401.'
}

function Wait-ForJson {
  param([string]$Uri, [int]$TimeoutSeconds = 30)
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  do {
    try { return Invoke-RestMethod -Uri $Uri -Method Get -TimeoutSec 3 }
    catch { Start-Sleep -Milliseconds 500 }
  } while ((Get-Date) -lt $deadline)
  throw "Timed out retrieving $Uri"
}

function Assert-ValidNFLTeams {
  param($Teams, [string]$Source)
  $rows = @($Teams)
  $names = @($rows | ForEach-Object { [string]$_.name } | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
  $ids = @($rows | ForEach-Object { $_.id } | Where-Object { $null -ne $_ })
  if ($rows.Count -ne 32 -or ($names | Select-Object -Unique).Count -ne 32 -or ($ids | Select-Object -Unique).Count -ne 32) {
    throw "$Source returned $($rows.Count) rows, $(($names | Select-Object -Unique).Count) unique names, and $(($ids | Select-Object -Unique).Count) unique IDs; expected 32 of each."
  }
}

# Windows PowerShell can run under a reduced module path where Microsoft.PowerShell.Utility
# is unavailable and Get-FileHash is therefore not registered. Keep activation verification
# fail-closed by hashing directly with the framework instead of depending on that cmdlet.
function Get-LbhtSha256 {
  param([Parameter(Mandatory=$true)][string]$LiteralPath)
  $stream = $null
  $sha256 = $null
  try {
    $stream = [System.IO.File]::OpenRead($LiteralPath)
    $sha256 = [System.Security.Cryptography.SHA256]::Create()
    return ([System.BitConverter]::ToString($sha256.ComputeHash($stream))).Replace('-', '')
  } finally {
    if ($null -ne $sha256) { $sha256.Dispose() }
    if ($null -ne $stream) { $stream.Dispose() }
  }
}

$SecurePassword = if ($null -ne $LocalDatabasePassword) { $LocalDatabasePassword } else { Read-Host 'Local non-production PostgreSQL password' -AsSecureString }
$PasswordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecurePassword)
$backendProcess = $null
$frontendProcess = $null
$backendOwner = $null
$frontendOwner = $null
try {
  $PlainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($PasswordPointer)
  $env:LBHT_LOCAL_DATABASE_MODE = 'true'
  $env:LBHT_LOCAL_DATABASE_HOST = $DatabaseHost
  $env:LBHT_LOCAL_DATABASE_PORT = [string]$DatabasePort
  $env:LBHT_LOCAL_DATABASE_NAME = $DatabaseName
  $env:LBHT_LOCAL_DATABASE_USER = $DatabaseUser
  $env:LBHT_LOCAL_DATABASE_PASSWORD = $PlainPassword
  $env:LBHT_LOCAL_DATABASE_DISCOVERY = if ($RecoverUniqueLocalTeamDataset) { 'true' } else { 'false' }

  $preflightOutput = & $Python $Preflight 2>&1
  if ($LASTEXITCODE -ne 0) { throw ($preflightOutput -join [Environment]::NewLine) }
  $identity = ($preflightOutput -join '') | ConvertFrom-Json
  $identity | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $LogDirectory 'local-database-candidate-assessment.json') -Encoding UTF8
  if ($identity.status -ne 'authenticated' -or $identity.database -ne $DatabaseName -or $identity.user -ne $DatabaseUser) { throw 'Database preflight returned an unexpected authenticated identity.' }
  Write-Host "Authenticated local database identity: $($identity.user)@$($identity.database) on $($identity.serverAddress):$($identity.serverPort)"
  Write-Host "Effective search path: $($identity.searchPath)"
  $configuredAssessment = @($identity.candidateAssessments | Where-Object { $_.database -eq $DatabaseName -and $_.contractComplete -eq $true })
  if ($configuredAssessment.Count -ne 1) {
    $candidates = @($identity.candidateAssessments | Where-Object { $_.contractComplete -eq $true })
    if (-not $RecoverUniqueLocalTeamDataset) {
      throw "Configured database $DatabaseName does not satisfy the complete local simulator contract. See local-database-candidate-assessment.json and re-run with -RecoverUniqueLocalTeamDataset."
    }
    if ($candidates.Count -gt 1) {
      $priorSessionCandidates = @($candidates | Where-Object { $_.sessions.mockDrafts2027 -gt 0 -and $_.sessions.mockDraftPicks -ge 257 })
      if ($priorSessionCandidates.Count -eq 1) { $candidates = $priorSessionCandidates }
    }
    if ($candidates.Count -ne 1) {
      $names = @($candidates | ForEach-Object { $_.database }) -join ', '
      throw "Complete simulator dataset selection remains ambiguous ($($candidates.Count)): $names. Comparison saved to local-database-candidate-assessment.json."
    }
    $DatabaseName = [string]$candidates[0].database
    $env:LBHT_LOCAL_DATABASE_NAME = $DatabaseName
    Write-Host "Selected verified complete local simulator dataset: $DatabaseName"
  }

  if (-not $BackendOnly) { Stop-VerifiedApplicationListener -Port $FrontendPort -Role Frontend }
  Stop-VerifiedApplicationListener -Port $BackendPort -Role Backend
  $env:LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED = $null
  $env:LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED = $null
  if (Test-Path -LiteralPath $DraftCapitalActivationConfig -PathType Leaf) {
    $activation = Get-Content -LiteralPath $DraftCapitalActivationConfig -Raw | ConvertFrom-Json
    $artifactHash = if (Test-Path -LiteralPath $DraftCapitalArtifact -PathType Leaf) { Get-LbhtSha256 -LiteralPath $DraftCapitalArtifact } else { '' }
    if ($activation.contract -ne 'P28_LOCAL_DRAFT_CAPITAL_ACTIVATION_V1' -or $activation.enabled -ne $true -or
        $activation.database -ne $DatabaseName -or $activation.host -ne $DatabaseHost -or [int]$activation.port -ne $DatabasePort -or
        $activation.revision -ne 'f8d2c9a71b44' -or $activation.artifactSha256 -ne $artifactHash) {
      throw 'P28 draft-capital activation record does not match the selected local database or authorized artifact.'
    }
    $env:LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED = 'true'
  }
  if (Test-Path -LiteralPath $DurableTransactionsActivationConfig -PathType Leaf) {
    $durableActivation = Get-Content -LiteralPath $DurableTransactionsActivationConfig -Raw | ConvertFrom-Json
    $migrationHash = if (Test-Path -LiteralPath $DurableTransactionsMigration -PathType Leaf) { Get-LbhtSha256 -LiteralPath $DurableTransactionsMigration } else { '' }
    if ($durableActivation.contract -ne 'P28_LOCAL_DURABLE_TRANSACTIONS_V1' -or $durableActivation.enabled -ne $true -or
        $durableActivation.database -ne $DatabaseName -or $durableActivation.host -ne $DatabaseHost -or [int]$durableActivation.port -ne $DatabasePort -or
        $durableActivation.revision -ne 'a91c7e4d2b10' -or $identity.alembicRevision -notin $CompatibleDurableRevisions -or
        $durableActivation.migrationSha256 -ne $migrationHash) {
      throw 'P28 durable-transaction activation record does not match the selected local database, revision or migration.'
    }
    $env:LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED = 'true'
  }
  Sync-LbhtBackendUserSettings
  $env:VITE_API_PROXY_TARGET = "http://127.0.0.1:${BackendPort}"
  $env:VITE_ALLOW_REMOTE_API_MUTATION = 'false'

  $backendProcess = Start-Process -FilePath $Python -ArgumentList @('-m','uvicorn','backend.main:app','--host','127.0.0.1','--port',"$BackendPort") -WorkingDirectory $RepositoryRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $LogDirectory 'backend.stdout.log') -RedirectStandardError (Join-Path $LogDirectory 'backend.stderr.log') -PassThru
  # The backend receives its own inherited environment snapshot. Remove the
  # secret from the launcher before starting any process that does not need it.
  $env:LBHT_LOCAL_DATABASE_PASSWORD = $null
  $env:LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED = $null
  $env:LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED = $null
  $backendTeams = Wait-ForJson -Uri "http://127.0.0.1:${BackendPort}/teams/?year=${TeamYear}&limit=32"
  Assert-ValidNFLTeams -Teams $backendTeams -Source 'Backend'
  $backendOwner = Get-PortOwner -Port $BackendPort
  if (-not (Test-ApplicationProcess -Process $backendOwner -Role Backend -ExpectedLauncherId $backendProcess.Id)) {
    throw "Backend listener ownership verification failed. Launcher PID=$($backendProcess.Id); listener PID=$($backendOwner.ProcessId)."
  }
  Assert-BackendAuthenticationConfigured -Port $BackendPort

  if ($BackendOnly) {
    if ($null -eq (Get-PortOwner -Port $FrontendPort)) {
      Write-Warning "Backend restarted. No frontend is listening on 127.0.0.1:${FrontendPort}; start it separately (npm run dev -- --host 127.0.0.1)."
    } else {
      $proxyTeams = Wait-ForJson -Uri "http://127.0.0.1:${FrontendPort}/api/teams/?year=${TeamYear}&limit=32"
      Assert-ValidNFLTeams -Teams $proxyTeams -Source 'Existing frontend proxy'
      Write-Host "Existing frontend on 127.0.0.1:${FrontendPort} reaches the restarted backend (32 teams); frontend left running."
    }
    Write-Host 'Local backend-only restart verified successfully.'
    Write-Host "Backend: 32 teams, listener PID $($backendOwner.ProcessId), parent PID $($backendOwner.ParentProcessId), http://127.0.0.1:${BackendPort}"
    Write-Host 'Remote API mutation remains blocked.'
    Write-MobileProxyStatus -ListenAddress $MobileProxyListenAddress -Port $FrontendPort
    Write-Host "Logs: $LogDirectory"
    return
  }

  $frontendProcess = Start-Process -FilePath 'npm.cmd' -ArgumentList @('run','dev','--','--host','127.0.0.1','--port',"$FrontendPort") -WorkingDirectory (Join-Path $RepositoryRoot 'frontend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $LogDirectory 'frontend.stdout.log') -RedirectStandardError (Join-Path $LogDirectory 'frontend.stderr.log') -PassThru
  $proxyTeams = Wait-ForJson -Uri "http://127.0.0.1:${FrontendPort}/api/teams/?year=${TeamYear}&limit=32"
  Assert-ValidNFLTeams -Teams $proxyTeams -Source 'Frontend proxy'
  $frontendOwner = Get-PortOwner -Port $FrontendPort
  if (-not (Test-ApplicationProcess -Process $frontendOwner -Role Frontend -ExpectedLauncherId $frontendProcess.Id)) {
    throw "Frontend listener ownership verification failed. Launcher PID=$($frontendProcess.Id); listener PID=$($frontendOwner.ProcessId)."
  }

  if ($RunBeta09B3CAcceptance) {
    $simulation = Join-Path $RepositoryRoot 'frontend\scripts\runBeta09B3CDepletionSimulation.mjs'
    $report = Join-Path $RepositoryRoot 'frontend\data\research-beta09b3c\depletion_after.json'
    $expansion = Join-Path $RepositoryRoot 'frontend\data\beta09b3c-qualified-application-expansion.json'
    if (-not (Test-Path -LiteralPath $simulation -PathType Leaf) -or -not (Test-Path -LiteralPath $expansion -PathType Leaf)) {
      throw 'BETA-09B3C acceptance artifacts are unavailable.'
    }
    & node $simulation $report --expansion $expansion --api "http://127.0.0.1:${BackendPort}"
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $report -PathType Leaf)) {
      throw "BETA-09B3C depletion acceptance failed with exit code $LASTEXITCODE."
    }
    Write-Host "BETA-09B3C depletion acceptance completed: $report"
  }

  Write-Host 'Local functional-test startup verified successfully.'
  Write-Host "Backend: 32 teams, listener PID $($backendOwner.ProcessId), parent PID $($backendOwner.ParentProcessId), http://127.0.0.1:${BackendPort}"
  Write-Host "Frontend proxy: 32 teams, listener PID $($frontendOwner.ProcessId), parent PID $($frontendOwner.ParentProcessId), http://127.0.0.1:${FrontendPort}"
  Write-Host 'Remote API mutation remains blocked.'
  Write-MobileProxyStatus -ListenAddress $MobileProxyListenAddress -Port $FrontendPort
  Write-Host "Logs: $LogDirectory"
  [pscustomobject]@{ contract='P27_LOCAL_SIMULATOR_DATABASE_V1'; database=$DatabaseName; teamYear=$TeamYear; verifiedAt=(Get-Date).ToUniversalTime().ToString('o'); backendTeamCount=32; proxyTeamCount=32 } | ConvertTo-Json | Set-Content -LiteralPath $VerifiedDatabaseConfig -Encoding UTF8
} catch {
  Stop-CurrentAttemptTree -Launcher $frontendProcess -Listener $frontendOwner
  Stop-CurrentAttemptTree -Launcher $backendProcess -Listener $backendOwner
  $cleanupTargets = if ($BackendOnly) { @(@{ Port=$BackendPort; Role='Backend' }) } else { @(@{ Port=$FrontendPort; Role='Frontend' }, @{ Port=$BackendPort; Role='Backend' }) }
  foreach ($entry in $cleanupTargets) {
    try { Stop-VerifiedApplicationListener -Port $entry.Port -Role $entry.Role } catch { }
  }
  throw "Local functional-test startup failed safely: $($_.Exception.Message) Logs: $LogDirectory"
} finally {
  if ($PasswordPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($PasswordPointer) }
  $PlainPassword = $null
  $env:LBHT_LOCAL_DATABASE_PASSWORD = $null
  $env:LBHT_LOCAL_DATABASE_DISCOVERY = $null
  $env:LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED = $null
  $env:LBHT_P28_DURABLE_TRANSACTION_SCHEMA_ENABLED = $null
}
