# LBHT MDS BETA-13 Package B: recurring prospect refresh wrapper (Windows PowerShell 5.1). PREPARED, NOT SCHEDULED.
#
# Runs frontend/scripts/runBeta13ProspectRefresh.mjs. Without -Execute it makes no provider request (freshness,
# budget, pipeline and review signals from the private cache only). With -Execute it loads CFBD_API_KEY from the
# Windows User environment into THIS process only (never printed, never written) and sets the execution flag for
# this process only. Budget limits are enforced by the script (default 40 CFBD requests/month for automation).
#
# Manual run, from the repository root:
#   powershell -NoProfile -ExecutionPolicy Bypass -File frontend\scripts\Invoke-Beta13ProspectRefresh.ps1 -Pipeline
# Scheduling is an owner decision; see the operating plan (LBHT_MDS_BETA13_OPERATING_PLAN_20261204.md).
param(
  [switch]$Execute,
  [switch]$Pipeline,
  [switch]$Build,
  [string]$Jobs = 'stats,roster',
  [int]$StatsMaxAgeHours = 24,
  [int]$RosterMaxAgeHours = 168,
  [int]$MonthlyBudget = 40
)
$ErrorActionPreference = 'Stop'
$frontend = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$node = (Get-Command node -ErrorAction SilentlyContinue)
if (-not $node) { Write-Host 'STOPPED: node is not on PATH' -ForegroundColor Red; exit 1 }
$arguments = @('scripts/runBeta13ProspectRefresh.mjs', '--jobs', $Jobs, '--stats-max-age-hours', [string]$StatsMaxAgeHours, '--roster-max-age-hours', [string]$RosterMaxAgeHours, '--monthly-budget', [string]$MonthlyBudget)
if ($Pipeline) { $arguments += '--pipeline' }
if ($Build) { $arguments += '--build' }
$savedKey = $env:CFBD_API_KEY; $savedFlag = $env:LBHT_CFBD_EXECUTION_AUTHORIZED
try {
  if ($Execute) {
    $key = [Environment]::GetEnvironmentVariable('CFBD_API_KEY', 'User')
    if ([string]::IsNullOrWhiteSpace($key)) { Write-Host 'STOPPED: CFBD_API_KEY is not set in the Windows User environment' -ForegroundColor Red; exit 1 }
    $env:CFBD_API_KEY = $key; $env:LBHT_CFBD_EXECUTION_AUTHORIZED = 'YES'; $key = $null
    $arguments += '--execute'
  } else {
    Remove-Item Env:CFBD_API_KEY -ErrorAction SilentlyContinue; Remove-Item Env:LBHT_CFBD_EXECUTION_AUTHORIZED -ErrorAction SilentlyContinue
  }
  Push-Location $frontend
  try { & $node.Source @arguments; $code = $LASTEXITCODE } finally { Pop-Location }
  if ($code -eq 2) { Write-Host 'BUDGET STOP: nothing was requested.' -ForegroundColor Yellow }
  elseif ($code -ne 0) { Write-Host "FAILED (exit $code). The last good data is kept; see the run record." -ForegroundColor Red }
  exit $code
} finally {
  $env:CFBD_API_KEY = $savedKey; $env:LBHT_CFBD_EXECUTION_AUTHORIZED = $savedFlag
}
