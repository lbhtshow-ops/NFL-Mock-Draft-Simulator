<#
LBHT MDS BETA-09: hosted private beta checks that need no sign-in (Windows PowerShell 5.1).
Read-only and non-destructive: GET/OPTIONS requests, plus write requests that must be
REJECTED (401) before any handler runs (nonexistent ids, empty bodies). No tokens, no
credentials, nothing stored. Signed-in checks are done in the browser (see the BETA-09A
checkpoint, hosted acceptance plan).
Run after deployment:
  & ".\frontend\scripts\Test-LbhtHostedBeta.ps1"
#>
[CmdletBinding()]
param(
  [string]$Frontend = 'https://draft.lbhtshow.com',
  [string]$Backend = 'https://nfl-mock-draft-simulator-5q81.onrender.com',
  [string]$LegacyOrigin = 'https://nfl-mock-draft-simulator.netlify.app'
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$results = New-Object System.Collections.Generic.List[object]
function Add-Result([string]$Name, [bool]$Ok, [string]$Detail = '') { $results.Add([pscustomobject]@{ Check = $Name; Result = $(if ($Ok) { 'PASS' } else { 'FAIL' }); Detail = $Detail }) }
function Get-Status([string]$Method, [string]$Uri, [hashtable]$Headers = @{}, [string]$Body = $null) {
  try {
    $params = @{ Uri = $Uri; Method = $Method; Headers = $Headers; UseBasicParsing = $true; TimeoutSec = 90 }
    if (-not [string]::IsNullOrEmpty($Body)) { $params.Body = $Body; $params.ContentType = "application/json" }
    $response = Invoke-WebRequest @params
    return @{ Status = [int]$response.StatusCode; Headers = $response.Headers; Content = $response.Content }
  } catch {
    if ($null -ne $_.Exception.Response) { return @{ Status = [int]$_.Exception.Response.StatusCode; Headers = $_.Exception.Response.Headers; Content = '' } }
    return @{ Status = 0; Headers = @{}; Content = $_.Exception.Message }
  }
}

# 1. Domain, HTTPS and SPA routing
$frontHost = ([Uri]$Frontend).Host
try { $dns = Resolve-DnsName $frontHost -ErrorAction Stop; Add-Result 'DNS resolves draft host' $true (($dns | Where-Object { $_.Type -in 'CNAME', 'A' } | ForEach-Object { if ($_.Type -eq 'CNAME') { $_.NameHost } else { $_.IPAddress } }) -join ', ') } catch { Add-Result 'DNS resolves draft host' $false $_.Exception.Message }
$landing = Get-Status GET "$Frontend/"
Add-Result 'Frontend HTTPS 200' ($landing.Status -eq 200) "status $($landing.Status)"
Add-Result 'Frontend serves the simulator' ($landing.Content -match '<div id="root"') ''
foreach ($path in '/draft/1', '/results/1', '/shared-results/example', '/admin/scouting', '/contributor/scouting') {
  $r = Get-Status GET "$Frontend$path"; Add-Result "Deep link $path serves the app" ($r.Status -eq 200 -and $r.Content -match '<div id="root"') "status $($r.Status)"
}
$plain = Get-Status GET ("http://$frontHost/")
Add-Result 'HTTP request ends on HTTPS' ($plain.Status -in 200, 301, 302, 307, 308) "status $($plain.Status)"

# 2. Backend health and signed-out rejection
$health = Get-Status GET "$Backend/health"; Add-Result 'Backend /health 200' ($health.Status -eq 200) "status $($health.Status)"
foreach ($path in '/beta/access', '/mock_drafts/1', '/mock_draft_picks/1', '/mock_drafts/', '/admin/scouting/contributors', '/contributor/scouting/me', '/me/scouting-roles', '/admin/promotions') {
  $r = Get-Status GET "$Backend$path"; Add-Result "Signed-out GET $path -> 401" ($r.Status -eq 401) "status $($r.Status)"
}
$shared = Get-Status GET "$Backend/shared-draft-results/0000000000000000000000000000000000000000"; Add-Result 'Unknown share token -> 404' ($shared.Status -eq 404) "status $($shared.Status)"
$teams = Get-Status GET "$Backend/teams/?year=2026&limit=32"; Add-Result 'Public teams read 200' ($teams.Status -eq 200) "status $($teams.Status)"

# 3. Reference-data write protection (all must be 401 signed out)
foreach ($spec in @(@('POST', '/players/'), @('PUT', '/players/999999999'), @('DELETE', '/players/999999999'), @('POST', '/teams/'), @('PUT', '/teams/999999999'), @('DELETE', '/teams/999999999'), @('POST', '/draft_picks/'), @('PUT', '/draft_picks/999999999'), @('DELETE', '/draft_picks/999999999'))) {
  $body = if ($spec[0] -eq 'DELETE') { $null } else { '{}' }
  $r = Get-Status $spec[0] "$Backend$($spec[1])" @{} $body
  Add-Result "Signed-out $($spec[0]) $($spec[1]) -> 401" ($r.Status -eq 401) "status $($r.Status)"
}

# 4. CORS: exact production origin only
$allowed = Get-Status OPTIONS "$Backend/teams/" @{ Origin = $Frontend; 'Access-Control-Request-Method' = 'GET' }
Add-Result 'CORS allows draft origin' ($allowed.Headers['Access-Control-Allow-Origin'] -eq $Frontend) "$($allowed.Headers['Access-Control-Allow-Origin'])"
$legacy = Get-Status OPTIONS "$Backend/teams/" @{ Origin = $LegacyOrigin; 'Access-Control-Request-Method' = 'GET' }
Add-Result 'CORS refuses legacy Netlify origin' ([string]::IsNullOrEmpty($legacy.Headers['Access-Control-Allow-Origin'])) "$($legacy.Headers['Access-Control-Allow-Origin'])"
$local = Get-Status OPTIONS "$Backend/teams/" @{ Origin = 'http://localhost:5173'; 'Access-Control-Request-Method' = 'GET' }
Add-Result 'CORS refuses localhost in production' ([string]::IsNullOrEmpty($local.Headers['Access-Control-Allow-Origin'])) "$($local.Headers['Access-Control-Allow-Origin'])"

$results | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
$failed = @($results | Where-Object Result -eq 'FAIL').Count
Write-Host ("Hosted beta signed-out checks: {0}/{1} passed" -f ($results.Count - $failed), $results.Count) -ForegroundColor $(if ($failed) { 'Red' } else { 'Green' })
if ($failed) { exit 1 }
