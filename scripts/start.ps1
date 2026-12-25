param([switch]$PreflightOnly,[int]$WaitForDesktopPid=0,[switch]$PackagedLaunch,[string]$ContextTraceThreadId=$env:CODEX_CONTEXT_TRACE_THREAD_ID,[string]$NodePath,[string]$InvocationId)
$ErrorActionPreference='Stop'
# Use this host's bundled utilities even with an inherited PowerShell 7 module path.
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1') -ErrorAction Stop
$repoRoot=Split-Path -Parent $PSScriptRoot
function Assert-AresNodeEnvironment {
  if(-not [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable('NODE_OPTIONS','Process'))) {
    throw 'NODE_OPTIONS can execute code before Ares validation. Start from a normal shell without Node preload or loader options. No environment settings were changed.'
  }
}
function Get-AresStartMutexName([string]$UserSid,[string]$PackageFamilyName) {
  if($UserSid -cnotmatch '^S-1-(?:[0-9]+-)*[0-9]+$' -or $PackageFamilyName -cnotmatch '^OpenAI\.Codex_[a-z0-9]+$') {
    throw 'Exact current user and Codex package identity are required for start serialization.'
  }
  $hash=[Security.Cryptography.SHA256]::Create()
  try {$key=([BitConverter]::ToString($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes($UserSid+'|'+$PackageFamilyName)))).Replace('-','').ToLowerInvariant()}
  finally {$hash.Dispose()}
  # Local is explicitly scoped to the current interactive Windows session.
  return 'Local\AresStart-'+$key
}
function Enter-AresStartMutex([string]$Name) {
  $mutex=[Threading.Mutex]::new($false,$Name)
  try {
    try {$acquired=$mutex.WaitOne(0)}
    catch [Threading.AbandonedMutexException] {
      # WaitOne grants ownership on abandonment; release it, but never start.
      $mutex.ReleaseMutex()
      $unknown=[InvalidOperationException]::new('Previous launcher ended without releasing its start mutex. Outcome UNKNOWN; inspect its children and receipts before retrying.')
      $unknown.Data['AresOutcome']='UNKNOWN'
      throw $unknown
    }
    if(-not $acquired){throw 'Another supported Ares start is in progress. No new Desktop was started.'}
    return $mutex
  } catch {$mutex.Dispose();throw}
}
function Assert-AresDesktopProtocolIdentity($Root,$Package,$Compat,[string]$CandidateNativePath,[string]$NodePath) {
  # Built-in bootstrap: no local JavaScript executes before its bytes are checked.
  function Get-AresVerifiedLocalPath([string]$RelativePath) {
    if(-not $RelativePath -or [IO.Path]::IsPathRooted($RelativePath) -or $RelativePath.Contains('\') -or
      @($RelativePath.Split('/') | Where-Object {$_ -in @('','.', '..')}).Count) {throw 'Invalid bootstrap relative path.'}
    $owner=[IO.Path]::GetFullPath($Root)
    $part=Get-Item -LiteralPath $owner -Force
    if(-not $part.PSIsContainer -or ($part.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Redirected bootstrap root.'}
    foreach($name in $RelativePath.Split('/')) {
      $part=Get-Item -LiteralPath (Join-Path $part.FullName $name) -Force
      if($part.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Redirected bootstrap artifact.'}
    }
    if($part.PSIsContainer){throw 'Bootstrap artifact must be a file.'}
    return $part.FullName
  }
  if(Test-Path -LiteralPath (Join-Path $Root 'bundle/protocol-binding.json')) {
    $binding=Get-Content -Raw -LiteralPath (Get-AresVerifiedLocalPath 'bundle/protocol-binding.json') | ConvertFrom-Json
    if($binding.schema -ne 1 -or $binding.path -cnotmatch '^build/desktop-protocol/[a-f0-9]{32}/proof\.json$' -or
      $binding.sha256 -cnotmatch '^[a-f0-9]{64}$'){throw 'Invalid local bootstrap binding.'}
    $proofPath=Get-AresVerifiedLocalPath $binding.path
    if((Get-FileHash -LiteralPath $proofPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $binding.sha256){throw 'Local bootstrap proof changed.'}
    $proof=Get-Content -Raw -LiteralPath $proofPath | ConvertFrom-Json
    $manifestPath=Get-AresVerifiedLocalPath 'bundle/candidate.json'
    if($proof.manifestSha256 -cnotmatch '^[a-f0-9]{64}$' -or
      (Get-FileHash -LiteralPath $manifestPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $proof.manifestSha256){throw 'Local bootstrap manifest changed.'}
    $manifest=Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json
    foreach($required in @('src/launch.mjs','scripts/verify-desktop-protocol.mjs','scripts/check-desktop-protocol.mjs','scripts/verify-native-source.mjs','scripts/backend-discovery.ps1')) {
      $entries=@(@($manifest.sidecar)+@($manifest.runtimeDependencies) | Where-Object {$_.path -ceq $required})
      if($entries.Count -ne 1 -or $entries[0].sha256 -cnotmatch '^[a-f0-9]{64}$'){throw 'Bootstrap module inventory is invalid.'}
      $modulePath=Get-AresVerifiedLocalPath $required
      if((Get-FileHash -LiteralPath $modulePath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $entries[0].sha256){throw 'Bootstrap module changed.'}
    }
    $verifier=Join-Path $Root 'scripts/verify-desktop-protocol.mjs'
    if(-not $NodePath){throw 'Exact Node executable is required for local contract evidence.'}
    & $NodePath $verifier --verify --desktop-native (Join-Path $Package.InstallLocation 'app/resources/codex.exe') --package-version $Package.Version.ToString() | Out-Null
    if($LASTEXITCODE -ne 0){throw 'Local Desktop protocol evidence is invalid. No Desktop was started.'}
    return
  }
  throw 'A fresh local Desktop protocol binding is required before Node execution. Historical static evidence cannot start this candidate.'
}
# Resolve Node before MSIX activation; that child does not inherit the caller's PATH.
function Resolve-AresNodePath([string]$NodePath,[bool]$PackagedLaunch) {
  if(-not $NodePath) {
    if($PackagedLaunch){throw 'Packaged launch requires the absolute NodePath selected by its caller.'}
    $NodePath=(Get-Command node -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
  }
  if(-not [IO.Path]::IsPathRooted($NodePath) -or ([IO.Path]::GetPathRoot($NodePath)).Length -lt 3) {
    throw 'NodePath must be an absolute executable path.'
  }
  $file=Get-Item -LiteralPath $NodePath -ErrorAction Stop
  if($file.PSIsContainer -or $file.Extension -ine '.exe'){throw 'NodePath must identify an existing executable.'}
  return $file.FullName
}
function Get-AresCompletionPath([string]$Root,[string]$InvocationId) {
  if($InvocationId -cnotmatch '^[a-f0-9]{32}$'){throw 'Launch invocation must be one exact GUID in N format.'}
  $owner=Get-Item -LiteralPath ([IO.Path]::GetFullPath($Root)) -Force
  if(-not $owner.PSIsContainer -or ($owner.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Launch completion owner must not be redirected.'
  }
  $directory=Join-Path $owner.FullName 'desktop-bindings'
  New-Item -ItemType Directory -Path $directory -Force | Out-Null
  $item=Get-Item -LiteralPath $directory -Force
  if(-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Launch completion directory must stay in the candidate owner folder without redirection.'
  }
  $path=Join-Path $directory ('launch-'+$InvocationId+'.json')
  if((Test-Path -LiteralPath $path) -and ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Launch completion file must not be redirected.'
  }
  return $path
}
function Confirm-AresLaunchIdentity($Result,[string]$Root,[string]$NativePath,[string]$DesktopPath) {
  $desktopPid=[uint32]0;$backendPid=[uint32]0
  if(-not [uint32]::TryParse([string]$Result.desktop.ProcessId,[ref]$desktopPid) -or $desktopPid -eq 0 -or
    -not [uint32]::TryParse([string]$Result.backend.ProcessId,[ref]$backendPid) -or $backendPid -eq 0 -or
    $Result.desktop.ExecutablePath -cne $DesktopPath -or $Result.desktop.CommandLine -match ' --type=' -or
    $Result.backend.ExecutablePath -cne $NativePath -or
    (Get-AresProcessRole $Result.backend) -ne 'app-server') {
    throw 'Packaged launch outcome UNKNOWN: completion does not identify the expected Desktop and candidate backend.'
  }
  $run=[IO.Path]::GetFullPath([string]$Result.runDir)
  $owner=[IO.Path]::GetFullPath($Root)
  if([IO.Path]::GetDirectoryName($run) -cne $owner -or [IO.Path]::GetFileName($run) -notlike 'run-*' -or
    -not (Test-Path -LiteralPath $run -PathType Container) -or
    ((Get-Item -LiteralPath $run -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Packaged launch outcome UNKNOWN: completion run directory is outside this candidate.'
  }
  $currentPath=Join-Path $owner 'current-run.json'
  if((Get-Item -LiteralPath $currentPath -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Current run pointer must not be redirected.'}
  $current=Get-Content -LiteralPath $currentPath -Raw | ConvertFrom-Json
  $files=Resolve-AresCurrentRunFiles $owner $current
  $runReceipt=Get-Content -LiteralPath $files.receiptPath -Raw | ConvertFrom-Json
  $state=Get-Content -LiteralPath $files.statusPath -Raw | ConvertFrom-Json
  if($files.runDir -cne $run -or -not(Test-AresRunStateBinding $runReceipt $state $files.statusPath $current) -or
    $runReceipt.status -eq 'stopped' -or $runReceipt.invocationId -cnotmatch '^[a-f0-9]{32}$' -or
    ([datetimeoffset]$runReceipt.startedAt) -gt [datetimeoffset]::UtcNow.AddSeconds(5)) {
    throw 'Packaged launch outcome UNKNOWN: run receipt is not the current active invocation.'
  }
  $recordedDesktops=@($runReceipt.processIdentities | Where-Object {$_.ProcessId -eq $desktopPid})
  $recordedDesktop=$recordedDesktops | Select-Object -First 1
  if($recordedDesktops.Count -ne 1 -or -not (Test-AresProcessIdentity $recordedDesktop $Result.desktop) -or
    [IO.Path]::GetFullPath([string]$runReceipt.manifestPath) -cne (Join-Path $owner 'bundle\candidate.json') -or
    $runReceipt.desktop.pid -ne $desktopPid) {
    throw 'Packaged launch outcome UNKNOWN: completion does not match its candidate run receipt.'
  }
  $recordedLaunchers=@($runReceipt.processIdentities | Where-Object {$_.ProcessId -eq $runReceipt.supervisor.pid})
  $recordedLauncher=$recordedLaunchers | Select-Object -First 1
  if($recordedLaunchers.Count -ne 1 -or $Result.desktop.ParentProcessId -ne $recordedLauncher.ProcessId -or
    [IO.Path]::GetFullPath([string]$runReceipt.supervisor.argv[1]) -cne (Join-Path $owner 'src\launch.mjs') -or
    ($Result.status -eq 'candidate_backend_verified' -and $runReceipt.invocationId -cne $Result.invocationId)) {
    throw 'Packaged launch outcome UNKNOWN: run does not identify this launcher and invocation.'
  }
  $liveLauncher=Get-CimInstance Win32_Process -Filter "ProcessId = $($recordedLauncher.ProcessId)" -ErrorAction Stop
  if(-not (Test-AresProcessIdentity $recordedLauncher $liveLauncher) -or
    $null -eq $liveLauncher.SessionId -or $liveLauncher.SessionId -ne $Result.desktop.SessionId -or
    (Get-AresProcessStartMilliseconds $liveLauncher.CreationDate) -gt (Get-AresProcessStartMilliseconds $Result.desktop.CreationDate)) {
    throw 'Packaged launch outcome UNKNOWN: launcher identity changed.'
  }
  $manifest=Get-Content -LiteralPath (Join-Path $owner 'bundle/candidate.json') -Raw | ConvertFrom-Json
  $binding=Get-Content -LiteralPath $runReceipt.bindingPath -Raw | ConvertFrom-Json
  $registered=@(Get-AppxPackage -Name OpenAI.Codex -ErrorAction Stop)
  if($registered.Count -ne 1 -or $binding.packageVersion -cne $registered[0].Version.ToString() -or
    [IO.Path]::GetFullPath((Join-Path $registered[0].InstallLocation 'app/ChatGPT.exe')) -cne $DesktopPath){
    throw 'Packaged launch outcome UNKNOWN: receipt does not bind the current registered Desktop version.'
  }
  $stock=[IO.Path]::GetFullPath((Join-Path $registered[0].InstallLocation 'app/resources/codex.exe'))
  if($binding.localExecutor.path -cne $stock -or $binding.localExecutor.sha256 -cnotmatch '^[a-f0-9]{64}$' -or
    (Get-FileHash -LiteralPath $stock -Algorithm SHA256).Hash.ToLowerInvariant() -cne $binding.localExecutor.sha256){
    throw 'Packaged launch outcome UNKNOWN: Local Work binding changed.'
  }
  $observed=Read-AresBackendObservation $DesktopPath $NativePath $stock
  $expected=[pscustomobject]@{desktop=$Result.desktop;middle=$Result.middle;backend=$Result.backend;kind='candidate'}
  if($observed.state -ne 'matched' -or $observed.kind -ne 'candidate' -or
    -not(Test-AresBackendChainIdentity $expected $observed.chain) -or
    -not(Test-AresOperationalBackendChain $observed.chain $registered[0].Version.ToString())) {
    throw 'Packaged launch outcome UNKNOWN: recorded Desktop/backend identities do not match live processes. No retry was attempted.'
  }
  Assert-AresChainHashes $observed.chain $binding.desktop.sha256 $manifest.native.sha256
  $ids=Get-AresExecutionIdentities $observed $NativePath $manifest.native.sha256 $stock $binding.localExecutor.sha256
  if($ids.modelBackend.identity -ne 'ares-candidate' -or $ids.localExecutor.identity -notin @('not-running','installed-stock')){
    throw 'Packaged launch outcome UNKNOWN: unexpected model or Local Work executable.'
  }
  $again=Read-AresBackendObservation $DesktopPath $NativePath $stock
  if($again.state -ne 'matched' -or -not(Test-AresBackendChainIdentity $observed.chain $again.chain)) {
    throw 'Packaged launch outcome UNKNOWN: Desktop/backend chain changed during identity recheck.'
  }
  if(-not(Test-AresSameExecutor $observed $again)) {
    # A lazy Local Work start may overlap hashing. Never retry an existing or invalid executor.
    if($ids.localExecutor.identity -cne 'not-running' -or -not $again.executorValid -or -not $again.executor) {
      throw 'Packaged launch outcome UNKNOWN: Local Work changed during identity recheck.'
    }
    $ids=Get-AresExecutionIdentities $again $NativePath $manifest.native.sha256 $stock $binding.localExecutor.sha256
    if($ids.modelBackend.identity -cne 'ares-candidate' -or $ids.localExecutor.identity -cne 'installed-stock') {
      throw 'Packaged launch outcome UNKNOWN: unexpected late Local Work executable or model backend.'
    }
    $stable=Read-AresBackendObservation $DesktopPath $NativePath $stock
    if($stable.state -ne 'matched' -or -not(Test-AresBackendChainIdentity $observed.chain $stable.chain) -or
      -not(Test-AresSameExecutor $again $stable)) {
      throw 'Packaged launch outcome UNKNOWN: late Local Work or backend did not stabilize.'
    }
  }
  $Result | Add-Member -NotePropertyMembers $ids -Force
}
function Write-AresLaunchCompletion([string]$Root,[string]$InvocationId,
  [ValidateSet('candidate_backend_verified','candidate_already_running','failed','unknown')][string]$Status,[string]$Message,$Desktop,$Backend,[string]$RunDir,
  [string]$ExpectedNativePath,[string]$ExpectedDesktopPath,$Middle) {
  if(-not $InvocationId){return}
  $path=Get-AresCompletionPath $Root $InvocationId
  $result=[ordered]@{schema=1;invocationId=$InvocationId;status=$Status;message=$Message;
    completedAt=[datetimeoffset]::UtcNow.ToString('o')}
  if($Status -in @('candidate_backend_verified','candidate_already_running')) {
    $result.desktop=$Desktop;$result.backend=$Backend;$result.middle=$Middle;$result.runDir=$RunDir
    if(-not $ExpectedNativePath -or -not $ExpectedDesktopPath){throw 'Packaged launch outcome UNKNOWN: expected executable identities are required before success publication.'}
    # The packaged child holds the start mutex here; the outer parent checks again.
    $confirmed=[pscustomobject]$result
    Confirm-AresLaunchIdentity $confirmed $Root $ExpectedNativePath $ExpectedDesktopPath
    $result.modelBackend=$confirmed.modelBackend;$result.localExecutor=$confirmed.localExecutor
    $result.registeredCoreSuppressedByCliOverride=$true
  }
  $stream=[IO.File]::Open($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
  try {
    $bytes=[Text.UTF8Encoding]::new($false).GetBytes(($result | ConvertTo-Json -Depth 6)+[Environment]::NewLine)
    $stream.Write($bytes,0,$bytes.Length);$stream.Flush()
  } finally {$stream.Dispose()}
}
function Wait-AresLaunchCompletion([string]$Path,[string]$InvocationId,[datetimeoffset]$NotBefore,[int]$TimeoutSeconds) {
  $timer=[Diagnostics.Stopwatch]::StartNew()
  do {
    $result=$null
    if(Test-Path -LiteralPath $Path -PathType Leaf) {
      try {$result=Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json} catch {}
    }
    if($result) {
      $validTime=$false
      try {$time=[datetimeoffset]$result.completedAt;$validTime=$time -ge $NotBefore -and $time -le [datetimeoffset]::UtcNow.AddSeconds(5)} catch {}
      if($result.schema -ne 1 -or $result.invocationId -cne $InvocationId -or -not $validTime -or
        $result.status -notin @('candidate_backend_verified','candidate_already_running','failed','unknown') -or
        $result.message -isnot [string] -or -not $result.message) {
        throw "Packaged launch outcome UNKNOWN: invalid or stale completion receipt at $Path. No retry was attempted."
      }
      if($result.status -eq 'unknown'){throw "Packaged launch outcome UNKNOWN: $($result.message) Completion receipt: $Path. No retry was attempted."}
      if($result.status -eq 'failed'){throw "Packaged launch failed: $($result.message) Completion receipt: $Path"}
      return $result
    }
    if($timer.Elapsed.TotalSeconds -ge $TimeoutSeconds){break}
    Start-Sleep -Milliseconds 200
  } while($true)
  throw "Packaged launch outcome UNKNOWN: completion was not observed within $TimeoutSeconds seconds. Inspect $Path. No relaunch or process termination was attempted."
}
$completionPath=$null
$launch=$null
$startMutex=$null
$activationAttempted=$false
try {
  if($PackagedLaunch -and -not $PreflightOnly -and -not $InvocationId){$InvocationId=[guid]::NewGuid().ToString('N')}
  if($InvocationId) {
    if(-not $PackagedLaunch -or $PreflightOnly){throw 'Launch invocation is internal to packaged activation.'}
    $completionPath=Get-AresCompletionPath $repoRoot $InvocationId
  }
Assert-AresNodeEnvironment
$principal=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Use normal, non-administrator PowerShell. No settings were changed.'
}
# Only one explicit UUID may cross the package activation boundary.
if($ContextTraceThreadId) {
  if($ContextTraceThreadId -cnotmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') {
    throw 'ContextTraceThreadId must be one exact Codex thread UUID; lists and wildcards are not accepted.'
  }
}
$packages=@(Get-AppxPackage -Name OpenAI.Codex)
if($packages.Count -ne 1){throw 'Exactly one Codex package registered for the current user is required.'}
$package=$packages[0]
$compat=Get-Content -LiteralPath (Join-Path $repoRoot 'patches/codex/upstream.lock.json') -Raw | ConvertFrom-Json
$validatedPackageVersion=if($compat.desktop.observedPackageVersion){$compat.desktop.observedPackageVersion}else{$compat.desktop.observedVersion}
if($package.Version.ToString() -ne $validatedPackageVersion){throw 'This Desktop version has not been validated with the locked native protocol. Use the installed app normally; no update or installation was changed.'}
$desktopPath=Join-Path $package.InstallLocation 'app\ChatGPT.exe'
if(-not(Test-Path -LiteralPath $desktopPath -PathType Leaf)){throw 'The registered Desktop executable is missing.'}
$manifestPath=Join-Path $repoRoot 'bundle\candidate.json'
$candidateManifest=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
$candidateManifest.native.path=[IO.Path]::GetFullPath((Join-Path $repoRoot $candidateManifest.native.path))
$node=Resolve-AresNodePath $NodePath ([bool]$PackagedLaunch)
Assert-AresDesktopProtocolIdentity $repoRoot $package $compat $candidateManifest.native.path $node
. (Join-Path $PSScriptRoot 'backend-discovery.ps1')
# The registered MSIX Desktop needs package identity. Direct EXE launch loses it.
# Keep this context within the Ares process tree; do not change installation or user settings.
if(-not $PreflightOnly -and -not $PackagedLaunch) {
  $InvocationId=[guid]::NewGuid().ToString('N')
  $completionPath=Get-AresCompletionPath $repoRoot $InvocationId
  if(Test-Path -LiteralPath $completionPath){throw 'Launch invocation already has a completion receipt.'}
  $notBefore=[datetimeoffset]::UtcNow
  $packagedArgs='-NoProfile -NonInteractive -WindowStyle Hidden -File "{0}" -PackagedLaunch -NodePath "{1}" -InvocationId {2}' -f $PSCommandPath,$node,$InvocationId
  if($WaitForDesktopPid){$packagedArgs+=' -WaitForDesktopPid '+$WaitForDesktopPid}
  if($ContextTraceThreadId){$packagedArgs+=' -ContextTraceThreadId '+$ContextTraceThreadId}
  Invoke-CommandInDesktopPackage -PackageFamilyName $package.PackageFamilyName -AppId App `
    -Command (Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe') -Args $packagedArgs -PreventBreakaway
  $timeout=if($WaitForDesktopPid){270}else{90}
  $result=Wait-AresLaunchCompletion $completionPath $InvocationId $notBefore $timeout
  Confirm-AresLaunchIdentity $result $repoRoot $candidateManifest.native.path $desktopPath
  Write-Output $result.message
  return
}
# Set the option only in the new packaged launcher process, never in its caller.
if(-not $PreflightOnly -and $PackagedLaunch -and $ContextTraceThreadId) {
  $env:CODEX_CONTEXT_TRACE_THREAD_ID=$ContextTraceThreadId
}
$stamp=Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$stockPath=[IO.Path]::GetFullPath((Join-Path $package.InstallLocation 'app/resources/codex.exe'))
$stockHash=(Get-FileHash -LiteralPath $stockPath -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()
if($stockHash -cne $compat.desktop.sourceProtocolBaseline.desktopNativeSha256){
  throw 'Installed Local Work CLI differs from the reviewed Desktop package.'
}
$bindingDir=Join-Path $repoRoot 'desktop-bindings'
New-Item -ItemType Directory -Path $bindingDir -Force | Out-Null
$bindingPath=Join-Path $bindingDir ($stamp+'.json')
$binding=[ordered]@{schema=1;observedAt=[DateTime]::UtcNow.ToString('o');packageName=$package.Name;
  packageFullName=$package.PackageFullName;packageVersion=$package.Version.ToString();
  localExecutor=@{path=$stockPath;sha256=$stockHash};registeredCoreSuppressedByCliOverride=$true
  registeredForCurrentUser=$true;desktop=@{path=$desktopPath;sha256=(Get-FileHash -LiteralPath $desktopPath -Algorithm SHA256).Hash.ToLowerInvariant()}}
$binding | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $bindingPath -Encoding utf8
$launcher=Join-Path $repoRoot 'src\launch.mjs'
$run=Join-Path $repoRoot ('run-'+$stamp)
& $node $launcher --manifest $manifestPath --desktop-binding $bindingPath --run-dir $run
if($LASTEXITCODE -ne 0){throw 'Candidate preflight failed. No Desktop was started.'}
if($PreflightOnly){return}
if($WaitForDesktopPid) {
  $expected=Get-CimInstance Win32_Process -Filter "ProcessId = $WaitForDesktopPid" | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine,ExecutablePath
  if(-not $expected -or $expected.ExecutablePath -cne $desktopPath -or $expected.CommandLine -match ' --type=') {
    throw 'The supplied process is not the registered root Codex Desktop.'
  }
  $waitReceipt=Join-Path $repoRoot ('start-wait-'+$PID+'.json')
  $waitState=[ordered]@{status='waiting_for_normal_desktop_exit';startedAt=[DateTime]::UtcNow.ToString('o');
    helper=(Get-CimInstance Win32_Process -Filter "ProcessId = $PID" | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine,ExecutablePath);
    desktop=$expected;forceTerminationUsed=$false;persistent=$false}
  $waitState | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $waitReceipt -Encoding utf8
  $oldDesktop=Get-Process -Id $WaitForDesktopPid
  if(-not $oldDesktop.WaitForExit(180000)) {
    $waitState.status='normal_exit_not_observed'
    $waitState | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $waitReceipt -Encoding utf8
    throw 'Desktop did not exit normally; candidate launch was not attempted.'
  }
  $waitState.status='normal_desktop_exit_observed'
  $waitState | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $waitReceipt -Encoding utf8
}
if($PackagedLaunch) {
  $mutexName=Get-AresStartMutexName ([Security.Principal.WindowsIdentity]::GetCurrent().User.Value) $package.PackageFamilyName
  $startMutex=Enter-AresStartMutex $mutexName
}
$existing=@(Get-CimInstance Win32_Process -Filter "Name = 'ChatGPT.exe'" -OperationTimeoutSec 5 -ErrorAction Stop | Where-Object {$_.CommandLine -notmatch ' --type='})
if($existing.Count -gt 0) {
  $observation=Read-AresBackendObservation $desktopPath $candidateManifest.native.path (Join-Path $package.InstallLocation 'app/resources/codex.exe')
  if($observation.state -eq 'matched' -and $observation.kind -eq 'candidate') {
    if($ContextTraceThreadId){throw 'Context diagnostics are selected at startup. Quit Codex normally first. The running app was not changed.'}
    $current=Get-Content -LiteralPath (Join-Path $repoRoot 'current-run.json') -Raw | ConvertFrom-Json
    $activeRun=[IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($current.receiptPath))
    $activeBackend=$observation.chain.backend
    $activeDesktop=$observation.chain.desktop
    $activeMiddle=$observation.chain.middle
    Confirm-AresLaunchIdentity ([pscustomobject]@{desktop=$activeDesktop;middle=$activeMiddle;backend=$activeBackend;runDir=$activeRun}) $repoRoot $candidateManifest.native.path $desktopPath
    $activationAttempted=$true # Opening the existing app is also an execution request.
    Start-Process -FilePath $desktopPath
    Write-AresLaunchCompletion $repoRoot $InvocationId 'candidate_already_running' 'This candidate is already running. Opened its existing window.' $activeDesktop $activeBackend $activeRun -ExpectedNativePath $candidateManifest.native.path -ExpectedDesktopPath $desktopPath -Middle $activeMiddle
    Write-Output 'This candidate is already running. Opened its existing window.'
    return
  }
  throw 'Another Codex backend is running. Finish local work, quit Codex normally from its app menu, then run this command again. No process was stopped.'
}
$activationAttempted=$true # A detached child may survive any subsequent observation failure.
$detachedOutput=& $node $launcher --manifest $manifestPath --desktop-binding $bindingPath --run-dir $run --activate --detach-supervisor --invocation-id $InvocationId
if($LASTEXITCODE -ne 0){throw 'Detached supervisor outcome UNKNOWN. Inspect current processes and evidence before any retry. No retry was attempted.'}
$detached=$detachedOutput | ConvertFrom-Json
$stdout=$detached.stdout
$stderr=$detached.stderr
$process=Get-Process -Id $detached.pid -ErrorAction Stop
$identity=Get-CimInstance Win32_Process -Filter "ProcessId = $($process.Id)" | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine,ExecutablePath
$launch=[ordered]@{startedAt=[DateTime]::UtcNow.ToString('o');status='starting';runDir=$run;identity=$identity;
  stdout=$stdout;stderr=$stderr;bindingPath=$bindingPath;trial=$false;persistentUntilDesktopExit=$true}
$launchPath=Join-Path $repoRoot 'activation-launch.json'
$launch | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $launchPath -Encoding utf8
$observedBackendChain=$null
$deadline=(Get-Date).AddSeconds(40)
do {
  Start-Sleep -Seconds 1
  $process.Refresh()
  if($process.HasExited) {
    $launch.status='supervisor_exited_before_backend_verified';$launch.exitCode=$process.ExitCode
    $launch | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $launchPath -Encoding utf8
    throw "Candidate start outcome UNKNOWN: the supervisor exited before verification and a Desktop may remain. Inspect current processes, $stderr and $run\run.json before any retry. No retry was attempted."
  }
  $receiptPath=Join-Path $run 'run.json'
  if(-not(Test-Path -LiteralPath $receiptPath)){$observedBackendChain=$null;continue}
  try {$receipt=Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json} catch {$observedBackendChain=$null;continue}
  $observation=Read-AresBackendObservation $desktopPath $candidateManifest.native.path (Join-Path $package.InstallLocation 'app/resources/codex.exe')
  if($observation.state -eq 'matched' -and $observation.kind -eq 'candidate' -and $observation.chain.desktop.ProcessId -eq $receipt.desktop.pid) {
    if(-not (Test-AresBackendChainIdentity $observedBackendChain $observation.chain)) {
      $observedBackendChain=$observation.chain
      continue
    }
    $chain=$observation.chain
    try {
      Write-AresLaunchCompletion $repoRoot $InvocationId 'candidate_backend_verified' "Ares candidate backend verified. Run: $run" $chain.desktop $chain.backend $run -ExpectedNativePath $candidateManifest.native.path -ExpectedDesktopPath $desktopPath -Middle $chain.middle
    } catch {
      $launch.status='backend_not_verified'
      $launch | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $launchPath -Encoding utf8
      throw
    }
    $launch.status='candidate_backend_verified';$launch.verifiedAt=[DateTime]::UtcNow.ToString('o')
    $launch.desktop=$chain.desktop;$launch.middle=$chain.middle;$launch.backend=$chain.backend
    $launch | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $launchPath -Encoding utf8
    Write-Output "Ares candidate backend verified. Run: $run"
    return
  } else {$observedBackendChain=$null}
} while((Get-Date) -lt $deadline)
$launch.status='backend_not_verified'
$launch | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $launchPath -Encoding utf8
throw 'Backend not verified within 40 seconds. Inspect the receipt and actual processes before retrying.'

} catch {
  $failure=$_
  if($PackagedLaunch -and $completionPath) {
    $unknownOutcome=$activationAttempted -or ($launch -and $launch.status -eq 'backend_not_verified')
    $exception=$failure.Exception
    while($null -ne $exception){if($exception.Data['AresOutcome'] -eq 'UNKNOWN'){$unknownOutcome=$true};$exception=$exception.InnerException}
    $completionStatus=if($unknownOutcome){'unknown'}else{'failed'}
    try {Write-AresLaunchCompletion $repoRoot $InvocationId $completionStatus $failure.Exception.Message}
    catch {Write-Warning "Could not record packaged launch failure at $completionPath. $($_.Exception.Message)"}
  }
  throw $failure
} finally {
  if($null -ne $startMutex) {
    try {$startMutex.ReleaseMutex()} finally {$startMutex.Dispose()}
  }
}
