<#
BETA-08 closeout: local (non-production) LBHT access policy for the MDS backend.
Windows PowerShell 5.1. Changes Windows *User* environment variables only; the running
backend picks them up at its next backend-only restart
(Start-P27LocalFunctionalTest.ps1 -BackendOnly).

What it can change (merged, never overwritten; other ids are preserved):
  LBHT_CONTENT_ADMIN_USER_IDS, LBHT_PROMOTION_ADMIN_USER_IDS   <- -AdminUserId
  LBHT_PRIVATE_BETA_TESTER_USER_IDS                             <- -AddTesterUserId / -RemoveTesterUserId
  LBHT_CONTENT_ADMIN_USER_IDS, LBHT_PROMOTION_ADMIN_USER_IDS   <- -RemoveAdminUserId
What it never touches: LBHT_AUTH_SUPABASE_*, LBHT_PRIVATE_BETA_OWNER_USER_IDS,
DATABASE_URL, passwords, tokens, production settings.

Account ids are LBHT account UUIDs (not secrets). Values are never printed; only
counts. A backup of the previous lists is written under
%LOCALAPPDATA%\LBHT\access-policy-backups before any change.

Examples:
  .\Set-LbhtLocalAccessPolicy.ps1 -AdminUserId <owner-uuid> -AddTesterUserId <test-uuid>
  .\Set-LbhtLocalAccessPolicy.ps1 -RemoveTesterUserId <test-uuid>        # cleanup
  .\Set-LbhtLocalAccessPolicy.ps1 -AdminUserId <owner-uuid> -WhatIf     # preview
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [string]$AdminUserId,
  [string]$AddTesterUserId,
  [string]$RemoveTesterUserId,
  [string]$RemoveAdminUserId
)

$ErrorActionPreference = 'Stop'
$AdminVariables = @('LBHT_CONTENT_ADMIN_USER_IDS', 'LBHT_PROMOTION_ADMIN_USER_IDS')
$TesterVariable = 'LBHT_PRIVATE_BETA_TESTER_USER_IDS'
$OwnerVariable = 'LBHT_PRIVATE_BETA_OWNER_USER_IDS'

function ConvertTo-LbhtUserId {
  param([string]$Value, [string]$Name)
  if ([string]::IsNullOrWhiteSpace($Value)) { return $null }
  $parsed = [Guid]::Empty
  if (-not [Guid]::TryParse($Value.Trim(), [ref]$parsed)) { throw "$Name is not a valid LBHT account id (UUID)." }
  return $parsed.ToString().ToLowerInvariant()
}

function Get-IdList {
  param([string]$Variable)
  $raw = [Environment]::GetEnvironmentVariable($Variable, 'User')
  if ([string]::IsNullOrWhiteSpace($raw)) { return @() }
  return @($raw -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ })
}

function Set-IdList {
  param([string]$Variable, [string[]]$Ids)
  $value = (@($Ids | Select-Object -Unique) -join ',')
  if ($PSCmdlet.ShouldProcess("$Variable (User scope)", "Set $(@($Ids | Select-Object -Unique).Count) account id(s)")) {
    [Environment]::SetEnvironmentVariable($Variable, $(if ($value) { $value } else { $null }), 'User')
  }
}

$admin = ConvertTo-LbhtUserId $AdminUserId 'AdminUserId'
$addTester = ConvertTo-LbhtUserId $AddTesterUserId 'AddTesterUserId'
$removeTester = ConvertTo-LbhtUserId $RemoveTesterUserId 'RemoveTesterUserId'
$removeAdmin = ConvertTo-LbhtUserId $RemoveAdminUserId 'RemoveAdminUserId'
if (-not ($admin -or $addTester -or $removeTester -or $removeAdmin)) { throw 'Nothing to do: pass -AdminUserId, -AddTesterUserId, -RemoveTesterUserId or -RemoveAdminUserId.' }

$owners = Get-IdList $OwnerVariable
if ($owners.Count -eq 0) { throw "$OwnerVariable is not set for this Windows user. Configure the private-beta owner first (LBHT_MDS_BETA07_PRIVATE_BETA_OPERATIONS.md)." }
if ($admin -and ($owners -notcontains $admin)) { throw 'AdminUserId must be an existing private-beta owner account on this machine.' }
if ($addTester -and ($owners -contains $addTester)) { throw 'The test account must be a different LBHT account from the owner.' }

# Backup of the lists this script may change (account ids only).
$backupDir = Join-Path $env:LOCALAPPDATA 'LBHT\access-policy-backups'
$backup = [ordered]@{ savedAt = (Get-Date).ToString('o') }
foreach ($name in ($AdminVariables + $TesterVariable)) { $backup[$name] = [Environment]::GetEnvironmentVariable($name, 'User') }
if (-not $WhatIfPreference) {
  New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
  $backupPath = Join-Path $backupDir ("access-policy-{0}.json" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
  ($backup | ConvertTo-Json) | Out-File -FilePath $backupPath -Encoding utf8
  Write-Host "Backup of the previous lists: $backupPath"
}

foreach ($variable in $AdminVariables) {
  $ids = Get-IdList $variable
  if ($admin) { $ids = @($ids) + $admin }
  if ($removeAdmin) { $ids = @($ids | Where-Object { $_ -ne $removeAdmin }) }
  if ($admin -or $removeAdmin) { Set-IdList $variable $ids }
}
if ($addTester -or $removeTester) {
  $ids = Get-IdList $TesterVariable
  if ($addTester) { $ids = @($ids) + $addTester }
  if ($removeTester) { $ids = @($ids | Where-Object { $_ -ne $removeTester }) }
  Set-IdList $TesterVariable $ids
}

foreach ($name in ($AdminVariables + $TesterVariable + $OwnerVariable)) {
  Write-Host ("{0}: {1} account id(s)" -f $name, @(Get-IdList $name).Count)
}
if ($WhatIfPreference) { Write-Host 'Preview only: nothing was changed.'; return }
Write-Host 'Saved for this Windows user. They take effect at the next backend-only restart:'
Write-Host '  .\frontend\scripts\Start-P27LocalFunctionalTest.ps1 -BackendOnly'
