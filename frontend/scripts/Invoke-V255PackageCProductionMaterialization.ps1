<#
Owner-operated V25.5 Package C production gate: Elijah Green and Jalyn Crawford (Windows PowerShell 5.1).
Derived from Invoke-Beta09B3DProductionMaterialization.ps1 (same credential handling and target checks).
This script never deploys code or runs schema migrations. It prompts for the production DATABASE_URL securely and
never writes or prints credentials. The materializer is insert-only, pinned by SHA-256, refuses to run unless the
complete 445-row inventory is present, and checks the protected-table fingerprints inside one transaction.
Run order in the V25.5 release: Backup -> Rehearse -> Migrate (e3a9c5d7f1b8) -> THIS (Inspect, then Activate) -> backend deploy.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][ValidateSet('Inspect','Activate')][string]$Mode,
  [string]$ExpectedHost,
  [string]$ExpectedDatabase,
  [string]$ExpectedUser,
  [string]$BackupManifest,
  [int]$MaximumBackupAgeMinutes = 180,
  [string]$EvidenceDirectory
)

$ErrorActionPreference='Stop'
$Root=Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Python=Join-Path $Root 'venv\Scripts\python.exe'
$Materializer=Join-Path $Root 'backend\scripts\materialize_fie_phase3_inventory_additions.py'
$Package=Join-Path $Root 'frontend\data\fie-phase3-inventory-additions.json'
function Stop-Safely([string]$Message){ throw "V25.5 Package C production gate stopped safely: $Message" }
function Sha256([string]$Path){ $s=[IO.File]::OpenRead($Path); try{$h=[Security.Cryptography.SHA256]::Create();try{return ([BitConverter]::ToString($h.ComputeHash($s))).Replace('-','')}finally{$h.Dispose()}}finally{$s.Dispose()} }
function SecureText([Security.SecureString]$Value){$p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value);try{return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p)}}
if(-not(Test-Path -LiteralPath $Python)-or-not(Test-Path -LiteralPath $Materializer)){Stop-Safely 'release tooling is incomplete'}
if($ExpectedHost -and $ExpectedHost -in @('localhost','127.0.0.1','::1')){Stop-Safely 'production host must not be loopback'}
$pkg=Get-Content -Raw -LiteralPath $Package|ConvertFrom-Json
if($pkg.authorizationStatus -ne 'OWNER_AUTHORIZED' -or -not $pkg.ownerAuthorization.authorizedBy -or -not $pkg.ownerAuthorization.authorizedAt){Stop-Safely 'the package does not record the owner authorization'}
if(-not $EvidenceDirectory){$EvidenceDirectory=Join-Path 'D:\LBHT\MDS Production Backups' ('V255-packagec-'+(Get-Date -Format 'yyyyMMdd-HHmmss'))}

if($Mode -eq 'Activate'){
  if(-not $BackupManifest -or -not(Test-Path -LiteralPath $BackupManifest -PathType Leaf)){Stop-Safely 'Activate requires the fresh pre-release backup manifest'}
  $manifest=Get-Content -Raw -LiteralPath $BackupManifest|ConvertFrom-Json
  $archive=Join-Path (Split-Path -Parent (Resolve-Path -LiteralPath $BackupManifest)) ([string]$manifest.file)
  if(-not(Test-Path -LiteralPath $archive -PathType Leaf)){Stop-Safely 'backup archive named by the manifest is unavailable'}
  if((Sha256 $archive) -ne ([string]$manifest.sha256).ToUpperInvariant()){Stop-Safely 'backup archive SHA-256 does not match its manifest'}
  if([string]$manifest.revision -ne 'c6e8a0b2d4f6'){Stop-Safely "backup revision is $($manifest.revision); the pre-release backup must be at c6e8a0b2d4f6"}
  if(((Get-Date)-(Get-Item -LiteralPath $archive).LastWriteTime).TotalMinutes -gt $MaximumBackupAgeMinutes){Stop-Safely 'backup is not from this release window'}
}

$names=@('DATABASE_URL','PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSSLMODE')
$old=@{};foreach($n in $names){$old[$n]=[Environment]::GetEnvironmentVariable($n,'Process')}
$url=SecureText (Read-Host 'Production DATABASE_URL (hidden; session/direct connection only)' -AsSecureString)
try{
  $uri=$null;$normalized=$url-replace '^postgresql(\+psycopg2)?://','postgres://'
  if(-not[Uri]::TryCreate($normalized,[UriKind]::Absolute,[ref]$uri)){Stop-Safely 'DATABASE_URL could not be parsed'}
  $port=if($uri.Port -gt 0){$uri.Port}else{5432};$parts=$uri.UserInfo.Split(':',2)
  $user=[Uri]::UnescapeDataString($parts[0]);$database=$uri.AbsolutePath.TrimStart('/')
  if($ExpectedHost -and $ExpectedDatabase -and $ExpectedUser){ if($uri.Host -ne $ExpectedHost -or $database -ne $ExpectedDatabase -or $user -ne $ExpectedUser){Stop-Safely 'authenticated target settings do not match the approved host/database/user'}}
  else{
    # No approved target given: show what the hidden URL names (never the password) and require it to be typed back.
    if($uri.Host -in @('localhost','127.0.0.1','::1')){Stop-Safely 'production host must not be loopback'}
    Write-Host "Target from DATABASE_URL: host $($uri.Host), port $port, database $database, user $user" -ForegroundColor Cyan
    if((Read-Host "If this is the production database, type its database name ($database)") -ne $database){Stop-Safely 'target was not confirmed; nothing was changed'}
  }
  if($port -eq 6543){Stop-Safely 'transaction pooler port 6543 is not allowed'}
  $env:PGHOST=$uri.Host;$env:PGPORT=[string]$port;$env:PGDATABASE=$database;$env:PGUSER=$user;$env:PGPASSWORD=if($parts.Count-gt 1){[Uri]::UnescapeDataString($parts[1])}else{''};$env:PGSSLMODE='require'
  New-Item -ItemType Directory -Path $EvidenceDirectory -Force|Out-Null
  $output=Join-Path $EvidenceDirectory (($Mode.ToLowerInvariant())+'.json')
  $previous=$ErrorActionPreference;$ErrorActionPreference='Continue'
  try{
    if($Mode -eq 'Inspect'){
      & $Python $Materializer --mode inspect --scope production --expected-database $database --output $output
    }else{
      $phrase="ADD FIE PHASE3 INVENTORY INTO $database"
      if((Read-Host "Type exactly: $phrase") -ne $phrase){Stop-Safely 'typed confirmation did not match; nothing was changed'}
      & $Python $Materializer --mode apply --scope production --expected-database $database --confirmation $phrase --output $output
    }
    $code=$LASTEXITCODE
  }finally{$ErrorActionPreference=$previous}
  if($code -ne 0){Stop-Safely "$Mode failed (nothing committed; see the message above)"}
  Write-Host "V25.5 Package C $Mode PASS. Evidence: $output" -ForegroundColor Green
}finally{
  $url=$null
  foreach($n in $names){[Environment]::SetEnvironmentVariable($n,$old[$n],'Process')}
}
