<#
LBHT MDS BETA-08 closeout: local access policy + backend-only restart (one run).
Windows PowerShell 5.1. Local, non-production only.

1. Preflight (stops on any failure, before anything changes):
   - both helper scripts exist and parse
   - the owner is the configured private-beta owner; the test account is different
   - frontend (127.0.0.1:5173) answers and returns 32 teams; its listener PID is recorded
   - the mobile port proxy configuration is recorded
2. Access policy (Set-LbhtLocalAccessPolicy.ps1; backs up the previous lists):
   owner -> content and promotion administrator; test account -> private-beta tester.
   Verified afterwards from the Windows User environment.
3. Backend-only restart (Start-P27LocalFunctionalTest.ps1 -BackendOnly): prompts for the
   local PostgreSQL password; verifies process lineage, the 401 gate and 32 teams.
4. Postflight: backend health, unauthenticated /beta/access = 401, frontend proxy = 32
   teams, frontend listener PID and mobile proxy unchanged.

Never changes: authentication settings, the private-beta owner list, DATABASE_URL, the
database, the frontend process, the mobile proxy, or anything in production.
Run:
  & "C:\Users\zeyga\NFL-Mock-Draft-Simulator-main\NFL-Mock-Draft-Simulator-main\frontend\scripts\Invoke-LbhtBeta08CloseoutActivation.ps1"
#>
[CmdletBinding()]
param(
  [string]$OwnerUserId = '2a096255-1172-4264-af6b-c55c1e6423bc',
  [string]$TestUserId = '3f94af08-c87f-4510-aa9f-6f2b3a225a0f',
  [int]$BackendPort = 8000,
  [int]$FrontendPort = 5173,
  [int]$TeamYear = 2026
)

$ErrorActionPreference = 'Stop'
$scripts = $PSScriptRoot
$policyScript = Join-Path $scripts 'Set-LbhtLocalAccessPolicy.ps1'
$startScript = Join-Path $scripts 'Start-P27LocalFunctionalTest.ps1'

function Write-Step([string]$Text) { Write-Host ''; Write-Host "== $Text" -ForegroundColor Cyan }
function Fail([string]$Text) { Write-Host "STOPPED: $Text" -ForegroundColor Red; throw $Text }

function Get-ListenerPid([int]$Port) {
  $rows = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Where-Object { $_.LocalAddress -in @('127.0.0.1', '0.0.0.0', '::', '::1') })
  if ($rows.Count -eq 0) { return $null }
  return [int]$rows[0].OwningProcess
}
function Get-ProxyConfiguration {
  return (@(netsh interface portproxy show v4tov4 2>$null) | Where-Object { $_ -match '\d+\.\d+\.\d+\.\d+' } | ForEach-Object { ($_ -replace '\s+', ' ').Trim() }) -join ' | '
}
function Get-TeamCount([string]$Uri) {
  $teams = Invoke-RestMethod -Uri $Uri -Method Get -TimeoutSec 15
  $rows = if ($teams -is [array]) { $teams } elseif ($null -ne $teams.teams) { $teams.teams } else { @($teams) }
  return @($rows | Where-Object { $_.name }).Count
}
function Get-Status([string]$Uri) {
  try { Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec 10 | Out-Null; return 200 }
  catch { if ($null -ne $_.Exception.Response) { return [int]$_.Exception.Response.StatusCode } return 0 }
}
function Test-UserList([string]$Variable, [string]$Id) {
  $raw = [Environment]::GetEnvironmentVariable($Variable, 'User')
  if ([string]::IsNullOrWhiteSpace($raw)) { return $false }
  return @($raw -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() }) -contains $Id
}

# ---------- 1. Preflight ----------
Write-Step 'Preflight'
foreach ($file in @($policyScript, $startScript)) {
  if (-not (Test-Path -LiteralPath $file)) { Fail "Missing $file" }
  $parseErrors = $null
  [System.Management.Automation.Language.Parser]::ParseFile($file, [ref]$null, [ref]$parseErrors) | Out-Null
  if ($parseErrors -and $parseErrors.Count) { Fail "$([IO.Path]::GetFileName($file)) does not parse." }
}
$owner = ([Guid]$OwnerUserId).ToString().ToLowerInvariant()
$tester = ([Guid]$TestUserId).ToString().ToLowerInvariant()
if ($owner -eq $tester) { Fail 'The test account must differ from the owner account.' }
if (-not (Test-UserList 'LBHT_PRIVATE_BETA_OWNER_USER_IDS' $owner)) { Fail 'The owner id is not the configured private-beta owner for this Windows user.' }
foreach ($name in @('LBHT_AUTH_SUPABASE_PROJECT_REF', 'LBHT_AUTH_SUPABASE_URL', 'LBHT_AUTH_SUPABASE_ANON_KEY')) {
  if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name, 'User'))) { Fail "$name is not set for this Windows user (authentication settings are not changed by this script)." }
}
$frontendPid = Get-ListenerPid $FrontendPort
if ($null -eq $frontendPid) { Fail "No frontend is listening on port $FrontendPort. Start it first; this script never starts or stops it." }
$proxyBefore = Get-ProxyConfiguration
$teamsBefore = Get-TeamCount "http://127.0.0.1:${FrontendPort}/api/teams/?year=${TeamYear}&limit=32"
if ($teamsBefore -ne 32) { Fail "Frontend proxy returned $teamsBefore teams before the restart (expected 32)." }
Write-Host "Frontend PID $frontendPid; proxy teams 32; mobile proxy entries recorded; owner and test account validated."

# ---------- 2. Access policy ----------
Write-Step 'Local access policy (owner = administrator, test account = tester)'
& $policyScript -AdminUserId $owner -AddTesterUserId $tester
foreach ($variable in @('LBHT_CONTENT_ADMIN_USER_IDS', 'LBHT_PROMOTION_ADMIN_USER_IDS')) {
  if (-not (Test-UserList $variable $owner)) { Fail "$variable does not contain the owner after the update." }
}
if (-not (Test-UserList 'LBHT_PRIVATE_BETA_TESTER_USER_IDS' $tester)) { Fail 'The tester list does not contain the test account after the update.' }
if (Test-UserList 'LBHT_CONTENT_ADMIN_USER_IDS' $tester) { Fail 'The test account must not be an administrator.' }
Write-Host 'Access policy saved and verified. (Undo: Set-LbhtLocalAccessPolicy.ps1 -RemoveTesterUserId / -RemoveAdminUserId, or restore the printed backup.)'

# ---------- 3. Backend-only restart ----------
Write-Step 'Backend-only restart (enter the local PostgreSQL password when asked)'
try {
  & $startScript -BackendOnly -BackendPort $BackendPort -FrontendPort $FrontendPort -TeamYear $TeamYear
} catch {
  Write-Host 'The backend restart did not complete. The access-policy change is saved for this Windows user and is harmless until a backend starts; the previous lists are in the printed backup.' -ForegroundColor Yellow
  throw
}

# ---------- 4. Postflight ----------
Write-Step 'Postflight'
$health = Get-Status "http://127.0.0.1:${BackendPort}/health"
if ($health -ne 200) { Fail "Backend /health returned $health." }
$gate = Get-Status "http://127.0.0.1:${BackendPort}/beta/access"
if ($gate -ne 401) { Fail "Unauthenticated /beta/access returned $gate (expected 401)." }
$teamsAfter = Get-TeamCount "http://127.0.0.1:${FrontendPort}/api/teams/?year=${TeamYear}&limit=32"
if ($teamsAfter -ne 32) { Fail "Frontend proxy returned $teamsAfter teams after the restart (expected 32)." }
if ((Get-ListenerPid $FrontendPort) -ne $frontendPid) { Fail 'The frontend listener changed during the backend-only restart.' }
if ((Get-ProxyConfiguration) -ne $proxyBefore) { Fail 'The mobile port proxy configuration changed.' }
$backendPid = Get-ListenerPid $BackendPort
Write-Host "Backend PID $backendPid healthy; unauthenticated 401; proxy 32 teams; frontend PID $frontendPid and mobile proxy unchanged." -ForegroundColor Green
Write-Host 'BETA-08 closeout activation complete. Tell Claude "Restart done".' -ForegroundColor Green
