<#
Owner-operated BETA-09B3D production materialization gate (Windows PowerShell 5.1).
This script never deploys code or runs schema migrations. It prompts for the
production DATABASE_URL securely and never writes or prints credentials.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][ValidateSet('Inspect','Activate')][string]$Mode,
  [Parameter(Mandatory=$true)][string]$ExpectedHost,
  [Parameter(Mandatory=$true)][string]$ExpectedDatabase,
  [Parameter(Mandatory=$true)][string]$ExpectedUser,
  [string]$BackupManifest,
  [int]$MaximumBackupAgeMinutes = 120,
  [string]$EvidenceDirectory
)

$ErrorActionPreference='Stop'
$Root=Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Python=Join-Path $Root 'venv\Scripts\python.exe'
$Materializer=Join-Path $Root 'backend\scripts\materialize_beta09b3c_inventory.py'
function Stop-Safely([string]$Message){ throw "BETA-09B3D production gate stopped safely: $Message" }
function Sha256([string]$Path){ $s=[IO.File]::OpenRead($Path); try{$h=[Security.Cryptography.SHA256]::Create();try{return ([BitConverter]::ToString($h.ComputeHash($s))).Replace('-','')}finally{$h.Dispose()}}finally{$s.Dispose()} }
function SecureText([Security.SecureString]$Value){$p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value);try{return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p)}}
if(-not(Test-Path -LiteralPath $Python)-or-not(Test-Path -LiteralPath $Materializer)){Stop-Safely 'release tooling is incomplete'}
if($ExpectedHost -in @('localhost','127.0.0.1','::1')){Stop-Safely 'production host must not be loopback'}
if(-not $EvidenceDirectory){$EvidenceDirectory=Join-Path $Root ('frontend\staging\beta09b3d-production-'+(Get-Date -Format 'yyyyMMdd-HHmmss'))}

if($Mode -eq 'Activate'){
  if(-not $BackupManifest -or -not(Test-Path -LiteralPath $BackupManifest -PathType Leaf)){Stop-Safely 'Activate requires a fresh backup manifest'}
  $manifest=Get-Content -Raw -LiteralPath $BackupManifest|ConvertFrom-Json
  $archive=[string]$manifest.backup_file
  if(-not $archive){$archive=[string]$manifest.backupFile}
  if(-not $archive -and $manifest.file){$archive=Join-Path (Split-Path -Parent (Resolve-Path -LiteralPath $BackupManifest)) ([string]$manifest.file)}
  $recorded=[string]$manifest.sha256
  if(-not $recorded){$recorded=[string]$manifest.backup_sha256}
  if(-not(Test-Path -LiteralPath $archive -PathType Leaf)){Stop-Safely 'backup archive named by the manifest is unavailable'}
  if((Sha256 $archive) -ne $recorded.ToUpperInvariant()){Stop-Safely 'backup archive SHA-256 does not match its manifest'}
  if(((Get-Date)-(Get-Item -LiteralPath $archive).LastWriteTime).TotalMinutes -gt $MaximumBackupAgeMinutes){Stop-Safely 'backup is not immediately pre-activation'}
}

$names=@('DATABASE_URL','PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSSLMODE')
$old=@{};foreach($n in $names){$old[$n]=[Environment]::GetEnvironmentVariable($n,'Process')}
$url=SecureText (Read-Host 'Production DATABASE_URL (hidden; session/direct connection only)' -AsSecureString)
try{
  $uri=$null;$normalized=$url-replace '^postgresql(\+psycopg2)?://','postgres://'
  if(-not[Uri]::TryCreate($normalized,[UriKind]::Absolute,[ref]$uri)){Stop-Safely 'DATABASE_URL could not be parsed'}
  $port=if($uri.Port -gt 0){$uri.Port}else{5432};$parts=$uri.UserInfo.Split(':',2)
  $user=[Uri]::UnescapeDataString($parts[0]);$database=$uri.AbsolutePath.TrimStart('/')
  if($uri.Host -ne $ExpectedHost -or $database -ne $ExpectedDatabase -or $user -ne $ExpectedUser){Stop-Safely 'authenticated target settings do not match the approved host/database/user'}
  if($port -eq 6543){Stop-Safely 'transaction pooler port 6543 is not allowed'}
  $env:PGHOST=$uri.Host;$env:PGPORT=[string]$port;$env:PGDATABASE=$database;$env:PGUSER=$user;$env:PGPASSWORD=if($parts.Count-gt 1){[Uri]::UnescapeDataString($parts[1])}else{''};$env:PGSSLMODE='require'
  New-Item -ItemType Directory -Path $EvidenceDirectory -Force|Out-Null
  $output=Join-Path $EvidenceDirectory (($Mode.ToLowerInvariant())+'.json')
  if($Mode -eq 'Inspect'){
    & $Python $Materializer --mode inspect --scope production --expected-database $database --output $output
  }else{
    $phrase="MATERIALIZE BETA09B3C INTO $database"
    if((Read-Host "Type exactly: $phrase") -ne $phrase){Stop-Safely 'typed confirmation did not match'}
    & $Python $Materializer --mode apply --scope production --expected-database $database --confirmation $phrase --output $output
  }
  if($LASTEXITCODE -ne 0){Stop-Safely "$Mode failed"}
  Write-Host "BETA-09B3D $Mode PASS. Evidence: $output" -ForegroundColor Green
}finally{
  $url=$null
  foreach($n in $names){[Environment]::SetEnvironmentVariable($n,$old[$n],'Process')}
}
