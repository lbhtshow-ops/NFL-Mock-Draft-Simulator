<#
LBHT MDS BETA-09B3D application-inventory materialization rehearsal.

Creates and retains a new disposable local database copied from the authorized
local simulator database. The source is read only. Credentials are prompted
securely, held only in the process environment, never printed, and restored.
#>
[CmdletBinding()]
param(
  [string]$SourceDatabase = 'lbht_g4_12b_final_recovery',
  [string]$RehearsalDatabase = ('lbht_beta09b3d_rehearsal_' + (Get-Date -Format 'yyyyMMddHHmmss')),
  [string]$PgBin = 'D:\Program Files\PostgreSQL\17\bin',
  [int]$Port = 55432,
  [string]$User = 'postgres',
  [string]$EvidenceDirectory,
  [switch]$Plan,
  [switch]$RunIdentityValidationTests,
  [switch]$RunExpectedFailureHandlingTests
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Python = Join-Path $Root 'venv\Scripts\python.exe'
$Materializer = Join-Path $Root 'backend\scripts\materialize_beta09b3c_inventory.py'
$Preflight = Join-Path $Root 'backend\local_database_preflight.py'
if (-not $EvidenceDirectory) { $EvidenceDirectory = Join-Path $Root ('frontend\staging\beta09b3d-rehearsal-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) }

function Stop-Safely([string]$Message) { throw "BETA-09B3D rehearsal stopped safely: $Message" }
function Sha256([string]$Path) {
  $stream = [IO.File]::OpenRead($Path)
  try { $sha = [Security.Cryptography.SHA256]::Create(); try { return ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-', '') } finally { $sha.Dispose() } } finally { $stream.Dispose() }
}
function Native([string]$File, [string[]]$Arguments) {
  $prior = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { $lines = @(& $File @Arguments 2>&1 | ForEach-Object { [string]$_ }); $code = $LASTEXITCODE } finally { $ErrorActionPreference = $prior }
  return @{ Code=$code; Lines=$lines }
}
function Scalar([string]$Database, [string]$Query) {
  $r = Native $Psql @('-X','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',[string]$Port,'-U',$User,'-d',$Database,'-c',$Query)
  if ($r.Code -ne 0) { Stop-Safely (($r.Lines | Select-Object -Last 1) -join '') }
  return (($r.Lines | Where-Object { $_ -and $_ -notmatch '^(BEGIN|COMMIT)$' }) -join '').Trim()
}
function Test-SourceIdentity([string]$Identity, [string]$ExpectedDatabase, [string]$ExpectedUser, [int]$ExpectedPort) {
  $parts = @($Identity.Split([char]124))
  if ($parts.Count -ne 4) { return $false }
  # PostgreSQL's inet type renders a host address with its netmask. Accept only
  # the exact IPv4 loopback host, either plain or with the canonical /32 mask.
  # Other 127/8 addresses, non-host masks, IPv6, remote addresses and malformed
  # values remain rejected because this rehearsal connects explicitly by IPv4.
  $address = ([string]$parts[2]).Trim()
  if ($address -notmatch '^127\.0\.0\.1(?:/32)?$') { return $false }
  $port = 0
  if (-not [int]::TryParse(([string]$parts[3]).Trim(), [ref]$port)) { return $false }
  return (([string]$parts[0]).Trim() -ceq $ExpectedDatabase -and
          ([string]$parts[1]).Trim() -ceq $ExpectedUser -and
          $port -eq $ExpectedPort)
}

if ($RunIdentityValidationTests) {
  $expected = 'lbht_g4_12b_final_recovery'; $testUser = 'postgres'; $testPort = 55432
  $cases = @(
    @{ Name='plain IPv4 loopback'; Value="$expected|$testUser|127.0.0.1|$testPort"; Accept=$true },
    @{ Name='PostgreSQL IPv4 CIDR loopback'; Value="$expected|$testUser|127.0.0.1/32|$testPort"; Accept=$true },
    @{ Name='wrong database'; Value="other|$testUser|127.0.0.1/32|$testPort"; Accept=$false },
    @{ Name='wrong user'; Value="$expected|other|127.0.0.1/32|$testPort"; Accept=$false },
    @{ Name='remote address'; Value="$expected|$testUser|192.168.1.10/32|$testPort"; Accept=$false },
    @{ Name='other loopback address'; Value="$expected|$testUser|127.0.0.2/32|$testPort"; Accept=$false },
    @{ Name='non-host mask'; Value="$expected|$testUser|127.0.0.1/24|$testPort"; Accept=$false },
    @{ Name='IPv6 loopback on IPv4 target'; Value="$expected|$testUser|::1/128|$testPort"; Accept=$false },
    @{ Name='wrong port'; Value="$expected|$testUser|127.0.0.1/32|5432"; Accept=$false },
    @{ Name='malformed'; Value="$expected|$testUser|127.0.0.1/32"; Accept=$false }
  )
  foreach ($case in $cases) {
    $actual = Test-SourceIdentity $case.Value $expected $testUser $testPort
    if ($actual -ne $case.Accept) { Stop-Safely "identity validation test failed: $($case.Name)" }
  }
  Write-Host "BETA-09B3D source identity validation tests PASS ($($cases.Count)/$($cases.Count))." -ForegroundColor Green
  exit 0
}
if ($RunExpectedFailureHandlingTests) {
  $shellPath = (Get-Process -Id $PID).Path
  $probe = Native $shellPath @('-NoProfile','-Command','[Console]::Error.WriteLine("Injected failure after inserts; transaction must roll back"); exit 2')
  if ($probe.Code -ne 2 -or ($probe.Lines -join "`n") -notmatch 'Injected failure after inserts; transaction must roll back') {
    Stop-Safely 'expected native failure handling test failed'
  }
  Write-Host 'BETA-09B3D expected native failure handling test PASS.' -ForegroundColor Green
  exit 0
}

if ($SourceDatabase -ne 'lbht_g4_12b_final_recovery') { Stop-Safely 'source database must be lbht_g4_12b_final_recovery' }
if ($RehearsalDatabase -notmatch '^lbht_beta09b3d_rehearsal_\d{14}$') { Stop-Safely 'rehearsal database name is outside the approved disposable pattern' }
foreach($path in $Python,$Materializer,$Preflight) { if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { Stop-Safely "required file missing: $path" } }
foreach($name in 'psql.exe','pg_dump.exe','pg_restore.exe','createdb.exe') { if (-not (Test-Path -LiteralPath (Join-Path $PgBin $name))) { Stop-Safely "$name missing from $PgBin" } }
if ($Plan) {
  [pscustomobject]@{ Contract='LBHT_BETA09B3D_REHEARSAL_PLAN_V1'; Source=$SourceDatabase; Target=$RehearsalDatabase; Host='127.0.0.1'; Port=$Port; User=$User; WritesSource=$false; RetainsTarget=$true; PackageRows=96 } | ConvertTo-Json
  exit 0
}

$Psql=Join-Path $PgBin 'psql.exe'; $PgDump=Join-Path $PgBin 'pg_dump.exe'; $PgRestore=Join-Path $PgBin 'pg_restore.exe'; $CreateDb=Join-Path $PgBin 'createdb.exe'
$old = @{}; foreach($n in 'PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGSSLMODE'){ $old[$n]=[Environment]::GetEnvironmentVariable($n,'Process') }
$secure = Read-Host 'Local non-production PostgreSQL password' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $password=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }

try {
  $env:PGHOST='127.0.0.1'; $env:PGPORT=[string]$Port; $env:PGUSER=$User; $env:PGPASSWORD=$password; $env:PGSSLMODE='disable'
  $identity = Scalar $SourceDatabase "SELECT current_database()||'|'||current_user||'|'||COALESCE(inet_server_addr()::text,'local')||'|'||inet_server_port();"
  if (-not (Test-SourceIdentity $identity $SourceDatabase $User $Port)) { Stop-Safely "unexpected source identity: $identity" }
  if ((Scalar 'postgres' "SELECT count(*) FROM pg_database WHERE datname='$RehearsalDatabase';") -ne '0') { Stop-Safely 'rehearsal database already exists; choose a new timestamped name' }

  New-Item -ItemType Directory -Path $EvidenceDirectory -Force | Out-Null
  $dump = Join-Path $EvidenceDirectory "$SourceDatabase.dump"
  $sourceBefore = Scalar $SourceDatabase "BEGIN TRANSACTION READ ONLY; SELECT count(*)||'|'||md5(string_agg(md5(ROW(id,name,position,college,rank,year)::text),'' ORDER BY id)) FROM public.players; COMMIT;"
  $r = Native $PgDump @('-Fc','-h','127.0.0.1','-p',[string]$Port,'-U',$User,'-d',$SourceDatabase,'-f',$dump)
  if ($r.Code -ne 0) { Stop-Safely 'source backup failed' }
  $r = Native $CreateDb @('-h','127.0.0.1','-p',[string]$Port,'-U',$User,$RehearsalDatabase)
  if ($r.Code -ne 0) { Stop-Safely 'disposable rehearsal database creation failed' }
  $r = Native $PgRestore @('-h','127.0.0.1','-p',[string]$Port,'-U',$User,'-d',$RehearsalDatabase,'--exit-on-error',$dump)
  if ($r.Code -ne 0) { Stop-Safely 'rehearsal restore failed; retained target requires owner review' }

  $env:PGDATABASE=$RehearsalDatabase
  $confirm="MATERIALIZE BETA09B3C INTO $RehearsalDatabase"
  $inspectPath=Join-Path $EvidenceDirectory '01-inspect.json'
  & $Python $Materializer --mode inspect --scope rehearsal --expected-database $RehearsalDatabase --output $inspectPath
  if ($LASTEXITCODE -ne 0) { Stop-Safely 'initial materializer inspection failed' }
  # This command is expected to fail. PowerShell 5.1 promotes native stderr to
  # NativeCommandError when ErrorActionPreference is Stop, so use the guarded
  # native runner and validate both the exit code and the deliberate marker.
  $failure = Native $Python @($Materializer,'--mode','apply','--scope','rehearsal','--expected-database',$RehearsalDatabase,'--confirmation',$confirm,'--inject-failure')
  if ($failure.Code -eq 0) { Stop-Safely 'injected transactional failure unexpectedly succeeded' }
  if (($failure.Lines -join "`n") -notmatch 'Injected failure after inserts; transaction must roll back') {
    Stop-Safely 'failure-injection probe failed for an unexpected reason'
  }
  $postFailure=Join-Path $EvidenceDirectory '02-post-failure-inspect.json'
  & $Python $Materializer --mode inspect --scope rehearsal --expected-database $RehearsalDatabase --output $postFailure
  if ($LASTEXITCODE -ne 0 -or (Get-Content -Raw $postFailure | ConvertFrom-Json).plannedAdditions -ne 96) { Stop-Safely 'transaction rollback was not verified' }
  $applyPath=Join-Path $EvidenceDirectory '03-apply.json'
  & $Python $Materializer --mode apply --scope rehearsal --expected-database $RehearsalDatabase --confirmation $confirm --output $applyPath
  if ($LASTEXITCODE -ne 0) { Stop-Safely 'materialization failed' }
  $secondPath=Join-Path $EvidenceDirectory '04-idempotent-apply.json'
  & $Python $Materializer --mode apply --scope rehearsal --expected-database $RehearsalDatabase --confirmation $confirm --output $secondPath
  $second=Get-Content -Raw $secondPath | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or $second.inserted -ne 0 -or $second.idempotent -ne $true) { Stop-Safely 'idempotency verification failed' }

  $env:LBHT_LOCAL_DATABASE_HOST='127.0.0.1'; $env:LBHT_LOCAL_DATABASE_PORT=[string]$Port; $env:LBHT_LOCAL_DATABASE_NAME=$RehearsalDatabase; $env:LBHT_LOCAL_DATABASE_USER=$User; $env:LBHT_LOCAL_DATABASE_PASSWORD=$password
  $preflightPath=Join-Path $EvidenceDirectory '05-read-only-preflight.json'
  & $Python $Preflight | Set-Content -LiteralPath $preflightPath -Encoding UTF8
  if ($LASTEXITCODE -ne 0) { Stop-Safely 'post-materialization preflight failed' }
  $assessment=(Get-Content -Raw $preflightPath | ConvertFrom-Json).candidateAssessments[0]
  if ($assessment.contractComplete -ne $true -or $assessment.prospects2027.preparedExpansionMaterialized -ne $true -or $assessment.prospects2027.rows -ne 442) { Stop-Safely 'post-materialization contract is incomplete' }
  $sourceAfter = Scalar $SourceDatabase "BEGIN TRANSACTION READ ONLY; SELECT count(*)||'|'||md5(string_agg(md5(ROW(id,name,position,college,rank,year)::text),'' ORDER BY id)) FROM public.players; COMMIT;"
  if ($sourceAfter -ne $sourceBefore) { Stop-Safely 'source database player fingerprint changed' }

  $manifest=[ordered]@{ Contract='LBHT_BETA09B3D_REHEARSAL_EVIDENCE_V1'; SourceDatabase=$SourceDatabase; RehearsalDatabase=$RehearsalDatabase; SourcePlayersFingerprint=$sourceBefore; SourceUnchanged=$true; BackupSha256=(Sha256 $dump); PackageSha256='D8AD2A698E68A16D23DCA85146C682C366EC25E08F4A88412F681DB2CCD46920'; Added=96; TargetPlayers=442; Draftable=435; TransactionRollbackVerified=$true; IdempotencyVerified=$true; PreflightComplete=$true; TargetRetained=$true }
  $manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $EvidenceDirectory 'rehearsal-manifest.json') -Encoding UTF8
  Write-Host "BETA-09B3D rehearsal PASS. Disposable database retained: $RehearsalDatabase" -ForegroundColor Green
  Write-Host "Evidence: $EvidenceDirectory"
} finally {
  $password=$null; Remove-Variable secure -ErrorAction SilentlyContinue
  foreach($n in $old.Keys){ [Environment]::SetEnvironmentVariable($n,$old[$n],'Process') }
  foreach($n in 'LBHT_LOCAL_DATABASE_HOST','LBHT_LOCAL_DATABASE_PORT','LBHT_LOCAL_DATABASE_NAME','LBHT_LOCAL_DATABASE_USER','LBHT_LOCAL_DATABASE_PASSWORD'){ Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
}
