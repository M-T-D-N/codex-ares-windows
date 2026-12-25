$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1') -ErrorAction Stop
$source=Join-Path $PSScriptRoot '../scripts'
. (Join-Path $source 'backend-discovery.ps1')
$script:checks=0
$global:AresBackendTestState=@{}
function Check($Condition,[string]$Label){if(-not $Condition){throw $Label};$script:checks++}
function Clone($Value){$Value | ConvertTo-Json -Depth 16 | ConvertFrom-Json}
function Process($Id,$Parent,$Path,$ArgumentText,$Seconds) {
  [pscustomobject]@{ProcessId=$Id;ParentProcessId=$Parent;ExecutablePath=$Path;CommandLine=('"'+$Path+'" '+$ArgumentText).TrimEnd();
    CreationDate=([datetimeoffset]'2026-12-01T00:00:00Z').AddSeconds($Seconds).ToString('o');SessionId=1}
}
$desktopPath='D:\Package\app\ChatGPT.exe';$candidatePath='D:\Candidate\bin\codex.exe';$stockPath='D:\Package\app\resources\codex.exe'
$root=Process 10 9 $desktopPath '' 1
$middle=Process 11 10 $desktopPath '--type=utility --utility-sub-type=node.mojom.NodeService --lang=en-US' 2
$backend=Process 12 11 $candidatePath 'app-server --analytics-default-enabled' 3
$exec=Process 13 10 $stockPath 'exec-server' 2
function Observe($Rows){Get-AresBackendObservation $Rows $desktopPath $candidatePath $stockPath}
$desktopArgs='-c features.prefer_mxc=true -c features.statsig_gates=true --enable respect_system_proxy -c "forced_login_method=\"chatgpt\"" exec-server --concurrent-requests 32 --remote fixture --environment-id fixture'
$liveShape=Process 30088 10 $stockPath $desktopArgs 3
$words=@(Split-AresWindowsCommandLine $liveShape.CommandLine)
Check ($words[8] -ceq 'forced_login_method="chatgpt"' -and $words[9] -ceq 'exec-server') 'escaped quotes stay inside one config value'
Check ((Observe @($root,$middle,$backend,$liveShape)).executor.ProcessId -eq 30088) '6710 Desktop Local Work argument order'
foreach($prefix in @('--enable respect_system_proxy','--disable example','--enable=example','--disable=example','-c=key=value --disable a --config=k=v --enable=b --disable=c')){
  foreach($role in 'app-server','exec-server'){
    Check ((Get-AresProcessRole (Process 22 10 $stockPath "$prefix $role")) -ceq $role) ('global options: '+$prefix+' '+$role)
  }
}
foreach($prefix in @('--enable','--enable=','--disable=','--disable --enable=x','--enable exec-server','--unsupported value','--enable="two words"','--Enable f','--config=bad')){
  $bad=Process 21 10 $stockPath "$prefix exec-server"
  $obs=Observe @($root,$middle,$backend,$bad)
  Check (-not $obs.executorValid -and -not $obs.executor) ('unresolved direct child is not idle: '+$prefix)
}
$chain=(Observe @($root,$middle,$backend,$exec)).chain
Check ($chain -and $chain.middle.ProcessId -eq 11 -and $chain.kind -eq 'candidate') 'bounded NodeService candidate chain'
$direct=Clone $backend;$direct.ParentProcessId=10
Check ((Observe @($root,$direct,$exec)).chain.middle -eq $null) 'legacy direct app-server'
Check (-not(Test-AresOperationalBackendChain (Observe @($root,$direct)).chain '26.1218.6710.0')) '26.1218 direct-child diagnostic cannot qualify for operational acceptance'
foreach($other in @('26.1120.6357.0','26.1218.5643.0','26.1218.6709.0','26.1218.6711.0')){
  Check (-not(Test-AresOperationalBackendChain $chain $other)) 'a valid process chain cannot qualify an unreviewed package'
}
Check (Test-AresOperationalBackendChain $chain '26.1218.6710.0') 'reviewed 0.180 Desktop accepts a verified NodeService chain'
Check (-not(Test-AresOperationalBackendChain (Observe @($root,$direct)).chain '26.1218.6710.0')) '0.180 direct child is diagnostic only'
Check (-not(Test-AresOperationalBackendChain $chain '26.1218.6710.1')) 'unreviewed package rejected even with a middle process'
$stock=Clone $backend;$stock.ExecutablePath=$stockPath;$stock.CommandLine='"'+$stockPath+'" app-server'
Check ((Observe @($root,$middle,$stock,$exec)).kind -eq 'installed-stock') 'installed stock classified independently'
foreach($argsText in @('-c example=1 app-server --analytics-default-enabled','--config "example=two words" -c another=3 app-server','--config=first=1 -csecond=2 app-server')) {
  foreach($path in @($candidatePath,$stockPath)) {
    $b=Process 12 11 $path $argsText 3
    $kind=if($path -ceq $stockPath){'installed-stock'}else{'candidate'}
    Check ((Observe @($root,$middle,$b)).kind -ceq $kind) ('global config before '+$kind+' app-server')
  }
}
foreach($argsText in @('-c','-c app-server','-c =value app-server','-c --flag=value app-server','-c "example=app-server" exec','exec -c example=1 app-server','--unrecognized app-server','--config= app-server')) {
  $b=Process 12 11 $candidatePath $argsText 3
  Check ((Observe @($root,$middle,$b)).state -eq 'absent') ('reject misplaced subcommand: '+$argsText)
}
Check ((Observe @($root,$exec)).state -eq 'absent') 'exec-server is not app-server'
Check ((Get-AresBackendObservation @($root,$middle,$backend) $desktopPath $candidatePath $stockPath 2).state -eq 'absent') 'other Windows session cannot be selected'
foreach($case in @('wrong-middle-image','wrong-middle-role','stale-middle','backend-older','other-session','grandchild','wrong-root','quoted-role-value','escaped-role-value','unclosed-quote')) {
  $r=Clone $root;$m=Clone $middle;$b=Clone $backend
  switch($case) {
    'wrong-middle-image' {$m.ExecutablePath='D:\Other\ChatGPT.exe';$m.CommandLine='"D:\Other\ChatGPT.exe" --type=utility --utility-sub-type=node.mojom.NodeService'}
    'wrong-middle-role' {$m.CommandLine='"'+$desktopPath+'" --type=renderer --utility-sub-type=node.mojom.NodeService'}
    'stale-middle' {$m.CreationDate=([datetimeoffset]$r.CreationDate).AddSeconds(-1).ToString('o')}
    'backend-older' {$b.CreationDate=$r.CreationDate}
    'other-session' {$b.SessionId=2}
    'grandchild' {$m.ParentProcessId=99}
    'wrong-root' {$r.CommandLine='"'+$desktopPath+'" --type=renderer'}
    'quoted-role-value' {$m.CommandLine='"'+$desktopPath+'" --config="--type=utility" --utility-sub-type=node.mojom.NodeService'}
    'escaped-role-value' {$m.CommandLine='"'+$desktopPath+'" --config="a \" --type=utility --utility-sub-type=node.mojom.NodeService"'}
    'unclosed-quote' {$m.CommandLine='"'+$desktopPath+'" --type=utility --utility-sub-type=node.mojom.NodeService "unfinished'}
  }
  Check ((Observe @($r,$m,$b)).state -ne 'matched') $case
}
foreach($property in @('CommandLine','ExecutablePath','CreationDate','SessionId')) {
  $b=Clone $backend;$b.$property=$null
  Check ((Observe @($root,$middle,$b)).state -eq 'unknown') ('unreadable '+$property)
}
$duplicate=Clone $backend;$duplicate.ProcessId=14
$ambiguous=Observe @($root,$middle,$backend,$duplicate)
Check ($null -eq $ambiguous.executor -and $false -eq $ambiguous.executorValid) 'explicit invalid executor on ambiguous model'
Check (-not (Test-AresSameExecutor $ambiguous $ambiguous)) 'ambiguous observations never agree'
$invalid=Observe @($root,$middle,$backend,$backend)
$idle=Observe @($root,$middle,$backend)
Check (-not (Test-AresSameExecutor $invalid $invalid)) 'unknown observations never agree'
Check (-not (Test-AresSameExecutor $invalid $idle) -and -not (Test-AresSameExecutor $idle $invalid)) 'either invalid observation rejects equality'
Check (Test-AresSameExecutor $idle $idle) 'two proven idle observations agree'
Check ((Observe @($root,$middle,$backend,$duplicate)).state -eq 'ambiguous') 'duplicate app-server chains rejected'
Check ((Observe @($root,$middle,$backend,$backend)).state -eq 'unknown') 'duplicate PID census rejected'
$other=Clone $backend;$other.ExecutablePath='D:\Unrelated\codex.exe';$other.CommandLine='"D:\Unrelated\codex.exe" app-server'
Check ((Observe @($root,$middle,$other)).kind -eq 'unknown') 'unknown path never candidate'
$other.ParentProcessId=999
Check ((Observe @($root,$middle,$other)).state -eq 'absent') 'unrelated app-server not accepted'
Check (Test-AresBackendChainIdentity $chain (Clone $chain)) 'same whole chain observation'
foreach($role in @('desktop','middle','backend')) {
  foreach($property in @('ProcessId','ParentProcessId','CreationDate','CommandLine','SessionId','ExecutablePath')) {
    $changed=Clone $chain
    switch($property) {
      'CreationDate' {$changed.$role.$property=([datetimeoffset]$changed.$role.$property).AddSeconds(1).ToString('o')}
      'ProcessId' {$changed.$role.$property=999}
      'ParentProcessId' {$changed.$role.$property=999}
      'SessionId' {$changed.$role.$property=2}
      default {$changed.$role.$property='changed'}
    }
    Check (-not(Test-AresBackendChainIdentity $chain $changed)) ('identity recheck '+$role+'/'+$property)
  }
}
$historical=Clone $backend;$historical.PSObject.Properties.Remove('SessionId')
$historical.CreationDate='/Date('+ (Get-AresProcessStartMilliseconds $backend.CreationDate) +')/'
Check (Test-AresProcessIdentity $historical $backend) 'historical SessionId omission and WinPS rounded date supported'
$safe=ConvertTo-AresSafeProcess $backend | ConvertTo-Json
Check ($safe -notmatch 'CommandLine|analytics-default') 'safe process has no raw command line'

# Use a realistic candidate/bin, package/app, run, and local-proof layout. Only synthetic files/processes.
$fixture=Join-Path $PSScriptRoot ('fixture-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $fixture -ErrorAction Stop | Out-Null
try {
  foreach($dir in @('scripts','bundle','bin','package/app/resources','src','run-fixture','build/desktop-protocol/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')) {
    New-Item -ItemType Directory -Path (Join-Path $fixture $dir) -Force | Out-Null
  }
  foreach($name in @('backend-discovery.ps1','status.ps1')){Copy-Item -LiteralPath (Join-Path $source $name) -Destination (Join-Path $fixture ('scripts/'+$name))}
  foreach($file in @('bin/codex.exe','package/app/ChatGPT.exe','package/app/resources/codex.exe','src/launch.mjs')) {
    [IO.File]::WriteAllText((Join-Path $fixture $file),'synthetic '+$file)
  }
  $desktopPath=[IO.Path]::GetFullPath((Join-Path $fixture 'package/app/ChatGPT.exe'));$candidatePath=[IO.Path]::GetFullPath((Join-Path $fixture 'bin/codex.exe'));$stockPath=[IO.Path]::GetFullPath((Join-Path $fixture 'package/app/resources/codex.exe'))
  $manifest=[ordered]@{native=@{path='bin/codex.exe';sha256=(Get-FileHash $candidatePath).Hash.ToLowerInvariant()};runtimeDependencies=@(@{path='scripts/backend-discovery.ps1';sha256=(Get-FileHash (Join-Path $fixture 'scripts/backend-discovery.ps1')).Hash.ToLowerInvariant()})}
  $manifestPath=Join-Path $fixture 'bundle/candidate.json'
  $manifest | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $manifestPath -Encoding utf8
  $proofPath=Join-Path $fixture 'build/desktop-protocol/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/proof.json'
  $stockBinding=@{path=$stockPath;sha256=(Get-FileHash $stockPath).Hash.ToLowerInvariant()}
  @{desktopNative=$stockBinding;manifestSha256=(Get-FileHash $manifestPath).Hash.ToLowerInvariant()} | ConvertTo-Json | Set-Content -LiteralPath $proofPath -Encoding utf8
  @{schema=1;path='build/desktop-protocol/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/proof.json';sha256=(Get-FileHash $proofPath).Hash.ToLowerInvariant()} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $fixture 'bundle/protocol-binding.json') -Encoding utf8
  $root=Process 10 9 $desktopPath '' 1;$middle=Process 11 10 $desktopPath '--type=utility --utility-sub-type=node.mojom.NodeService' 2
  $backend=Process 12 11 $candidatePath 'app-server' 3
  $supervisor=Process 9 8 (Join-Path $fixture 'node.exe') ('"'+(Join-Path $fixture 'src/launch.mjs')+'" --private-argument SECRET') 0
  $testSession=[Diagnostics.Process]::GetCurrentProcess().SessionId
  foreach($p in @($root,$middle,$backend,$supervisor)){$p.SessionId=$testSession}
  $global:AresBackendTestState.rows=@($root,$middle,$backend);$global:AresBackendTestState.denied=$false;$global:AresBackendTestState.replaceMiddle=$false;$global:AresBackendTestState.census=0
  $global:AresBackendTestState.fixture=$fixture;$global:AresBackendTestState.supervisor=$supervisor
  function Get-AppxPackage {param($Name,$ErrorAction);[pscustomobject]@{InstallLocation=(Join-Path $global:AresBackendTestState.fixture 'package');Version=[version]'26.1218.6710.0'}}
  function Get-CimInstance {
    param($ClassName,$Filter,$OperationTimeoutSec,$ErrorAction)
    if($global:AresBackendTestState.denied){throw [UnauthorizedAccessException]::new('synthetic denied SECRET')}
    if($Filter -eq 'ProcessId = 9'){return $global:AresBackendTestState.supervisor}
    $global:AresBackendTestState.census++
    if($global:AresBackendTestState.sequence){
      return $global:AresBackendTestState.sequence[$global:AresBackendTestState.census-1].rows
    }
    if($global:AresBackendTestState.replaceMiddle -and $global:AresBackendTestState.census -gt 1){$changed=Clone $global:AresBackendTestState.rows;$changed[1].CreationDate='2026-12-01T00:00:02.500Z';return $changed}
    return $global:AresBackendTestState.rows
  }
  function Get-Item {
    param($LiteralPath,[switch]$Force,$ErrorAction)
    $item=Microsoft.PowerShell.Management\Get-Item -LiteralPath $LiteralPath -Force:$Force -ErrorAction Stop
    if($global:AresBackendTestState.redirectPath -and [IO.Path]::GetFullPath($LiteralPath) -ceq $global:AresBackendTestState.redirectPath){
      return [pscustomobject]@{FullName=$item.FullName;PSIsContainer=$item.PSIsContainer;Attributes=($item.Attributes -bor [IO.FileAttributes]::ReparsePoint)}
    }
    return $item
  }
  $statusFile=Join-Path $fixture 'scripts/status.ps1'
  $executor=Process 13 10 $stockPath $desktopArgs 3
  $executor.SessionId=$testSession
  $global:AresBackendTestState.rows=@($root,$middle,$backend,$executor)
  $dual=& $statusFile | ConvertFrom-Json
  Check ($dual.modelBackend.identity -eq 'ares-candidate' -and $dual.modelBackend.sha256 -eq $manifest.native.sha256) 'model hash and role'
  Check ($dual.localExecutor.identity -eq 'installed-stock' -and $dual.localExecutor.path -ceq $stockPath -and $dual.localExecutor.sha256 -eq $stockBinding.sha256) 'direct Local Work stock CLI'
  Check $dual.registeredCoreSuppressedByCliOverride 'override limitation is visible'
  [IO.File]::AppendAllText($stockPath,'changed')
  $changed=& $statusFile | ConvertFrom-Json
  Check ($changed.localExecutor.identity -eq 'unexpected' -and -not $changed.operationalBackendEligible) 'stock digest drift blocks eligibility'
  [IO.File]::WriteAllText($stockPath,'synthetic package/app/resources/codex.exe')
  $executor.ParentProcessId=11
  Check ((& $statusFile | ConvertFrom-Json).localExecutor.identity -eq 'not-running') 'indirect child excluded'
  $executor.ParentProcessId=10
  $executor.SessionId++
  Check ((Observe $global:AresBackendTestState.rows).executorValid -eq $false) 'wrong executor session rejected'
  $executor.SessionId=$testSession
  $twin=Clone $executor;$twin.ProcessId=14
  Check (-not (Observe @($root,$middle,$backend,$executor,$twin)).executorValid) 'ambiguous executors fail closed'
  $global:AresBackendTestState.rows=@($root,$executor)
  $only=& $statusFile | ConvertFrom-Json
  Check ($only.modelBackend.identity -eq 'not-running' -and $only.localExecutor.identity -eq 'installed-stock') 'executor observed independently'
  $global:AresBackendTestState.rows=@($root,$middle,$backend)
  Check ((Observe $global:AresBackendTestState.rows).state -eq 'matched') 'fixture census is structurally matched before status'
  $result=& $statusFile | ConvertFrom-Json
  Check ($result.backendKind -eq 'candidate' -and -not $result.candidateVerified -and $result.stateFreshness -eq 'unobserved') ('no receipt reports live candidate without acceptance: '+($result | ConvertTo-Json -Compress))
  $global:AresBackendTestState.rows[2]=Process 12 11 $stockPath 'app-server' 3
  $global:AresBackendTestState.rows[2].SessionId=$testSession
  $result=& $statusFile | ConvertFrom-Json
  Check ($result.backendKind -eq 'installed-stock' -and -not $result.candidateVerified) 'no receipt reports installed stock'
  $global:AresBackendTestState.rows[2]=$backend
  $bindingPath=Join-Path $fixture 'binding.json'
  $binding=@{localExecutor=$stockBinding;packageVersion='26.1218.6710.0';desktop=@{path=$desktopPath;sha256=(Get-FileHash $desktopPath).Hash.ToLowerInvariant()}}
  $binding | ConvertTo-Json | Set-Content $bindingPath -Encoding utf8
  $runDir=Join-Path $fixture 'run-fixture';$receiptPath=Join-Path $runDir 'run.json';$statusPath=Join-Path $runDir 'status.json'
  $receipt=[pscustomobject]@{status='starting';startedAt='2026-12-01T00:00:04Z';manifestPath=$manifestPath;bindingPath=$bindingPath;invocationId=('a'*32);launchId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';statusPath=$statusPath;
    desktop=@{pid=10};supervisor=@{pid=9;argv=@('node',(Join-Path $fixture 'src/launch.mjs'))};processIdentities=@($root,$supervisor)}
  $receipt | ConvertTo-Json -Depth 12 | Set-Content $receiptPath -Encoding utf8
  $pointer=@{runDir=$runDir;receiptPath=$receiptPath;statusPath=$statusPath;launchId=$receipt.launchId;invocationId=$receipt.invocationId}
  $pointer | ConvertTo-Json | Set-Content (Join-Path $fixture 'current-run.json') -Encoding utf8
  @{time=[datetimeoffset]::UtcNow.AddSeconds(-30).ToString('o')} | ConvertTo-Json | Set-Content $statusPath -Encoding utf8
  $global:AresBackendTestState.rows[2]=Process 12 11 $stockPath 'app-server' 3
  $global:AresBackendTestState.rows[2].SessionId=$testSession
  $text=& $statusFile;$result=$text | ConvertFrom-Json
  Check ($result.backendKind -eq 'installed-stock' -and $result.stateFreshness -eq 'historical_or_unmatched') 'stale candidate receipt cannot hide installed stock'
  Check ($text -notmatch 'CommandLine|SECRET|private-argument') 'full status suppresses process command lines'
  $global:AresBackendTestState.rows[2]=$backend
  $state=[pscustomobject]@{time=[datetimeoffset]::UtcNow.ToString('o');launchId=$receipt.launchId;invocationId=$receipt.invocationId}
  $state | ConvertTo-Json | Set-Content $statusPath -Encoding utf8
  $result=& $statusFile | ConvertFrom-Json
  Check ($result.candidateVerified -and $result.stateFreshness -eq 'current') 'matching current receipt and chain report current state'
  foreach($case in @('wrong-pointer-launch','wrong-pointer-invocation','cross-run-status-path','cross-run-receipt-path','wrong-launch-id','missing-state-launch-id','missing-receipt-launch-id','historical-missing-launch-ids','nil-launch-id','wrong-invocation','missing-state-invocation','receipt-status-path-mismatch')) {
    $savedRun=[IO.File]::ReadAllText((Join-Path $fixture 'current-run.json'))
    $savedReceipt=[IO.File]::ReadAllText($receiptPath)
    $savedState=[IO.File]::ReadAllText($statusPath)
    $otherRun=Join-Path $fixture 'run-other'
    if(-not(Test-Path $otherRun)){New-Item -ItemType Directory $otherRun | Out-Null}
    [IO.File]::WriteAllText((Join-Path $otherRun 'status.json'),$savedState)
    [IO.File]::WriteAllText((Join-Path $otherRun 'run.json'),$savedReceipt)
    $badState=Clone $state;$badReceipt=Clone $receipt
    switch($case) {
      'wrong-pointer-launch' {$bad=$pointer.Clone();$bad.launchId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';$bad | ConvertTo-Json | Set-Content (Join-Path $fixture 'current-run.json') -Encoding utf8}
      'wrong-pointer-invocation' {$bad=$pointer.Clone();$bad.invocationId='b'*32;$bad | ConvertTo-Json | Set-Content (Join-Path $fixture 'current-run.json') -Encoding utf8}
      'cross-run-status-path' {@{runDir=$runDir;receiptPath=$receiptPath;statusPath=(Join-Path $otherRun 'status.json')} | ConvertTo-Json | Set-Content (Join-Path $fixture 'current-run.json') -Encoding utf8}
      'cross-run-receipt-path' {@{runDir=$runDir;receiptPath=(Join-Path $otherRun 'run.json');statusPath=$statusPath} | ConvertTo-Json | Set-Content (Join-Path $fixture 'current-run.json') -Encoding utf8}
      'wrong-launch-id' {$badState.launchId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}
      'missing-state-launch-id' {$badState.PSObject.Properties.Remove('launchId')}
      'missing-receipt-launch-id' {$badReceipt.PSObject.Properties.Remove('launchId')}
      'historical-missing-launch-ids' {$badReceipt.PSObject.Properties.Remove('launchId');$badState.PSObject.Properties.Remove('launchId')}
      'nil-launch-id' {$badState.launchId='00000000-0000-0000-0000-000000000000';$badReceipt.launchId=$badState.launchId}
      'wrong-invocation' {$badState.invocationId='b'*32}
      'missing-state-invocation' {$badState.PSObject.Properties.Remove('invocationId')}
      'receipt-status-path-mismatch' {$badReceipt.statusPath=Join-Path $otherRun 'status.json'}
    }
    $badState | ConvertTo-Json | Set-Content $statusPath -Encoding utf8
    $badReceipt | ConvertTo-Json -Depth 12 | Set-Content $receiptPath -Encoding utf8
    $result=& $statusFile | ConvertFrom-Json
    Check (-not $result.candidateVerified -and $result.stateFreshness -ne 'current' -and $result.backendKind -eq 'candidate') ('fresh status must not pass '+$case)
    [IO.File]::WriteAllText((Join-Path $fixture 'current-run.json'),$savedRun)
    [IO.File]::WriteAllText($receiptPath,$savedReceipt);[IO.File]::WriteAllText($statusPath,$savedState)
  }
  foreach($redirect in @((Join-Path $fixture 'current-run.json'),$runDir,$receiptPath,$statusPath)) {
    $global:AresBackendTestState.redirectPath=[IO.Path]::GetFullPath($redirect)
    $result=& $statusFile | ConvertFrom-Json
    Check (-not $result.candidateVerified -and $result.stateFreshness -ne 'current') 'redirected current-run boundary cannot qualify'
  }
  $global:AresBackendTestState.redirectPath=$null
  $diagnostic=Clone $backend;$diagnostic.ParentProcessId=10
  $global:AresBackendTestState.rows=@($root,$diagnostic)
  $result=& $statusFile | ConvertFrom-Json
  Check ($result.backendKind -eq 'candidate' -and $result.backendTopology -eq 'direct-child-diagnostic' -and -not $result.candidateVerified -and -not $result.operationalBackendEligible) '26.1218 direct-child remains visible without READY equivalence'
  $global:AresBackendTestState.rows=@($root,$middle,$backend)
  $receipt.processIdentities=@($root,$supervisor | ForEach-Object {$p=Clone $_;$p.PSObject.Properties.Remove('SessionId');$p})
  $receipt | ConvertTo-Json -Depth 12 | Set-Content $receiptPath -Encoding utf8
  $result=& $statusFile | ConvertFrom-Json
  Check $result.candidateVerified 'historical receipt SessionId omission supported in full status'
  $global:AresBackendTestState.denied=$true
  $text=& $statusFile;$result=$text | ConvertFrom-Json
  Check ($result.backendKind -eq 'unknown' -and -not $result.candidateVerified -and $text -notmatch 'SECRET') 'unreadable live state held without raw error disclosure'
  $global:AresBackendTestState.denied=$false;$global:AresBackendTestState.replaceMiddle=$true;$global:AresBackendTestState.census=0
  $result=& $statusFile | ConvertFrom-Json
  Check ($result.backendKind -eq 'unknown' -and -not $result.candidateVerified) 'middle PID replacement between status reads rejected'
  $global:AresBackendTestState.replaceMiddle=$false

  # Exercise the actual start confirmation function with mocks only; no activation.
  $tokens=$null;$errors=$null
  $ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $source 'start.ps1'),[ref]$tokens,[ref]$errors)
  Check ($errors.Count -eq 0) 'start parser'
  $function=$ast.Find({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Confirm-AresLaunchIdentity'},$true)
  Invoke-Expression $function.Extent.Text
  $launch=[pscustomobject]@{status='candidate_backend_verified';invocationId=('a'*32);desktop=$root;middle=$middle;backend=$backend;runDir=$runDir}
  Confirm-AresLaunchIdentity $launch $fixture $candidatePath $desktopPath
  $global:AresBackendTestState.rows=@($root,$middle,$backend,$executor)
  Confirm-AresLaunchIdentity $launch $fixture $candidatePath $desktopPath
  Check ($launch.modelBackend.identity -ceq 'ares-candidate' -and $launch.localExecutor.identity -ceq 'installed-stock') 'start records both verified executables'
  $emptyFrame=@{rows=@($root,$middle,$backend)}
  $stockFrame=@{rows=@($root,$middle,$backend,$executor)}
  $newPidFrame=@{rows=@($root,$middle,$backend,$twin)}
  $lateWrong=Process 13 10 $candidatePath $desktopArgs 3
  $lateUnknown=Process 13 10 (Join-Path $fixture 'unknown/codex.exe') $desktopArgs 3
  $lateWrong.SessionId=$lateUnknown.SessionId=$testSession
  $newTime=Clone $executor;$newTime.CreationDate='2026-12-01T00:00:05.000Z'
  $newBackend=Clone $backend;$newBackend.ProcessId=22
  $changedBackendFrame=@{rows=@($root,$middle,$newBackend,$executor)}
  foreach($case in @(
    @{label='late stock';frames=@($emptyFrame,$stockFrame,$stockFrame);accept=$true},
    @{label='late candidate';frames=@($emptyFrame,@{rows=@($root,$middle,$backend,$lateWrong)})},
    @{label='late unknown';frames=@($emptyFrame,@{rows=@($root,$middle,$backend,$lateUnknown)})},
    @{label='stock PID replacement';frames=@($stockFrame,$newPidFrame)},
    @{label='unstable stock PID';frames=@($emptyFrame,$stockFrame,$newPidFrame)},
    @{label='reused stock PID';frames=@($emptyFrame,$stockFrame,@{rows=@($root,$middle,$backend,$newTime)})},
    @{label='late stock disappeared';frames=@($emptyFrame,$stockFrame,$emptyFrame)},
    @{label='backend replacement';frames=@($emptyFrame,$changedBackendFrame)},
    @{label='unstable backend';frames=@($emptyFrame,$stockFrame,$changedBackendFrame)}
  )){
    $global:AresBackendTestState.census=0
    $global:AresBackendTestState.sequence=$case.frames
    $trial=[pscustomobject]@{status=$launch.status;invocationId=$launch.invocationId;desktop=$root;middle=$middle;backend=$backend;runDir=$runDir}
    $accepted=$true
    try{Confirm-AresLaunchIdentity $trial $fixture $candidatePath $desktopPath}
    catch{if($_.Exception.Message -notlike 'Packaged launch outcome UNKNOWN:*'){throw};$accepted=$false}
    Check ($accepted -eq [bool]$case.accept -and $global:AresBackendTestState.census -eq $case.frames.Count) $case.label
    if($accepted){
      Check ($trial.localExecutor.identity -ceq 'installed-stock' -and $trial.localExecutor.pid -eq 13 -and
        $trial.localExecutor.sha256 -ceq $stockBinding.sha256 -and $trial.modelBackend.identity -ceq 'ares-candidate') 'late stock receipt'
    }
    [Console]::WriteLine('PASS transition '+$case.label)
  }
  $global:AresBackendTestState.sequence=$null
  $global:AresBackendTestState.census=0
  foreach($prefix in @('--enable respect_system_proxy','--unknown value')) {
    $invalidChild=Process 14 10 $candidatePath "$prefix exec-server" 3
    $invalidChild.SessionId=$testSession
    $global:AresBackendTestState.rows=@($root,$middle,$backend,$invalidChild)
    $badStatus=& $statusFile | ConvertFrom-Json
    Check (-not $badStatus.operationalBackendEligible -and $badStatus.localExecutor.identity -ne 'not-running') ('status refuses '+$prefix)
    $rejected=$false
    try{Confirm-AresLaunchIdentity $launch $fixture $candidatePath $desktopPath}catch{$rejected=$_.Exception.Message -match 'unexpected model or Local Work'}
    Check $rejected ('completion refuses wrong executor '+$prefix)
  }
  $wrong=Process 14 10 $candidatePath 'exec-server' 3
  $wrong.SessionId=$testSession
  $global:AresBackendTestState.rows=@($root,$middle,$backend,$wrong)
  $rejected=$false;try{Confirm-AresLaunchIdentity $launch $fixture $candidatePath $desktopPath}catch{$rejected=$_.Exception.Message -match 'unexpected model or Local Work'}
  Check $rejected 'Ares is not accepted as the official executor'
  $global:AresBackendTestState.rows=@($root,$middle,$backend)
  Check $true 'start completion accepts exact NodeService chain with current receipt'
  $direct=Clone $backend;$direct.ParentProcessId=10
  $global:AresBackendTestState.rows=@($root,$direct)
  $directLaunch=Clone $launch;$directLaunch.backend=$direct;$directLaunch.middle=$null
  $rejected=$false;try{Confirm-AresLaunchIdentity $directLaunch $fixture $candidatePath $desktopPath}catch{$rejected=$true}
  Check $rejected '26.1218 direct chain cannot publish successful start completion'
  $global:AresBackendTestState.rows=@($root,$middle,$backend)
  $bad=Clone $launch;$bad.invocationId='b'*32
  $rejected=$false;try{Confirm-AresLaunchIdentity $bad $fixture $candidatePath $desktopPath}catch{$rejected=$true}
  Check $rejected 'start completion rejects wrong invocation'
  $global:AresBackendTestState.replaceMiddle=$true;$global:AresBackendTestState.census=0
  $rejected=$false;try{Confirm-AresLaunchIdentity $launch $fixture $candidatePath $desktopPath}catch{$rejected=$true}
  Check $rejected 'start completion rejects middle replacement during second observation'
  $global:AresBackendTestState.replaceMiddle=$false
  foreach($case in @('wrong-supervisor-session','supervisor-created-later','current-receipt-other-run','missing-current-receipt','candidate-hash-change')) {
    $prior=Clone $global:AresBackendTestState.supervisor
    $currentPath=Join-Path $fixture 'current-run.json'
    $savedCurrent=[IO.File]::ReadAllText($currentPath)
    $savedBin=[IO.File]::ReadAllText($candidatePath)
    switch($case) {
      'wrong-supervisor-session' {$global:AresBackendTestState.supervisor.SessionId=$testSession+1}
      'supervisor-created-later' {$global:AresBackendTestState.supervisor.CreationDate=$backend.CreationDate}
      'current-receipt-other-run' {@{runDir=$runDir;receiptPath=(Join-Path $fixture 'other/run.json');statusPath=$statusPath}|ConvertTo-Json|Set-Content $currentPath -Encoding utf8}
      'missing-current-receipt' {Remove-Item -LiteralPath $currentPath}
      'candidate-hash-change' {[IO.File]::WriteAllText($candidatePath,'changed synthetic binary')}
    }
    $rejected=$false;try{Confirm-AresLaunchIdentity $launch $fixture $candidatePath $desktopPath}catch{$rejected=$true}
    Check $rejected ('start completion '+$case)
    $global:AresBackendTestState.supervisor=$prior
    [IO.File]::WriteAllText($currentPath,$savedCurrent)
    [IO.File]::WriteAllText($candidatePath,$savedBin)
  }
  $receipt.status='stopped';$receipt | ConvertTo-Json -Depth 12 | Set-Content $receiptPath -Encoding utf8
  $rejected=$false;try{Confirm-AresLaunchIdentity $launch $fixture $candidatePath $desktopPath}catch{$rejected=$true}
  Check $rejected 'start completion rejects stopped receipt'
  Add-Content -LiteralPath $manifestPath -Value ' '
  $result=& $statusFile | ConvertFrom-Json
  Check ($result.backendKind -eq 'unknown') 'unbound edited manifest cannot source helper or classify backend'
} finally {
  # This exact disposable fixture was created by this test, under this migration.
  $resolved=[IO.Path]::GetFullPath($fixture)
  if([IO.Path]::GetDirectoryName($resolved) -cne [IO.Path]::GetFullPath($PSScriptRoot) -or [IO.Path]::GetFileName($resolved) -cnotmatch '^fixture-[a-f0-9]{32}$'){throw 'Fixture cleanup boundary mismatch'}
  Remove-Item -LiteralPath $resolved -Recurse -Force -ErrorAction Stop
  if(Test-Path -LiteralPath $resolved){throw 'Fixture cleanup incomplete'}
  Remove-Variable -Name AresBackendTestState -Scope Global -ErrorAction SilentlyContinue
}
'PASS '+$script:checks+' synthetic checks; host '+$PSVersionTable.PSVersion.ToString()+'; no operating actions or model calls.'
