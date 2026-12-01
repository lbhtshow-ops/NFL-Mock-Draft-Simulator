<#
LBHT MDS BETA-09B.1: read-only check of the saved-draft exposure on both Render backends
(Windows PowerShell 5.1). Use it before and after enabling Render Maintenance Mode, and
after the release deploy. GET requests only; prints status codes and response sizes,
never response contents.
  CONTAINED = the route does not return draft data (401/403/404/5xx/maintenance page)
  EXPOSED   = the route returns 200 with a JSON body
Run:
  & ".\frontend\scripts\Test-LbhtProductionExposure.ps1"
#>
[CmdletBinding()]
param(
  [string[]]$Backends = @('https://nfl-mock-draft-simulator-5q81.onrender.com', 'https://nfl-mock-draft-simulator.onrender.com'),
  # Run ONLY after Maintenance Mode is enabled (owner-authorized): write requests aimed at ids that do
  # not exist, so they cannot change data even if they reach the application. Must not return 2xx.
  [switch]$ProbeWritesWithNonexistentIds
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$rows = New-Object System.Collections.Generic.List[object]
foreach ($backend in $Backends) {
  foreach ($path in '/mock_drafts/', '/mock_drafts/1', '/mock_draft_picks/1', '/user_controlled_teams/1', '/health') {
    $status = 0; $bytes = 0; $json = $false
    try { $r = Invoke-WebRequest -Uri "$backend$path" -UseBasicParsing -TimeoutSec 90; $status = [int]$r.StatusCode; $bytes = $r.RawContentLength; $json = [string]$r.Headers['Content-Type'] -match 'json' }
    catch { if ($null -ne $_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode } }
    $verdict = if ($path -eq '/health') { 'info' } elseif ($status -eq 200 -and $json) { 'EXPOSED' } else { 'CONTAINED' }
    $rows.Add([pscustomobject]@{ Backend = ([Uri]$backend).Host; Route = $path; Status = $status; Bytes = $bytes; Verdict = $verdict })
  }
}
if ($ProbeWritesWithNonexistentIds) {
  foreach ($backend in $Backends) {
    foreach ($spec in @(@('DELETE', '/mock_drafts/999999999'), @('DELETE', '/players/999999999'), @('PUT', '/mock_draft_picks/999999999'))) {
      $status = 0
      try { $params = @{ Uri = "$backend$($spec[1])"; Method = $spec[0]; UseBasicParsing = $true; TimeoutSec = 90 }; if ($spec[0] -eq 'PUT') { $params.Body = '{}'; $params.ContentType = 'application/json' }; $status = [int](Invoke-WebRequest @params).StatusCode }
      catch { if ($null -ne $_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode } }
      $rows.Add([pscustomobject]@{ Backend = ([Uri]$backend).Host; Route = "$($spec[0]) $($spec[1])"; Status = $status; Bytes = 0; Verdict = $(if ($status -ge 200 -and $status -lt 300) { 'EXPOSED' } elseif ($status -eq 503) { 'CONTAINED' } else { 'REACHES-APP' }) })
    }
  }
}
$rows | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
$exposed = @($rows | Where-Object Verdict -eq 'EXPOSED').Count
Write-Host $(if ($exposed) { "$exposed saved-draft route(s) EXPOSED" } else { 'No saved-draft route returns data (CONTAINED)' }) -ForegroundColor $(if ($exposed) { 'Red' } else { 'Green' })
