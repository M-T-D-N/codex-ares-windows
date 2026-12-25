# Read-only bounded Desktop/backend observation. Raw command lines stay internal.
function Get-AresProcessStartMilliseconds($Value) {
  if($Value -is [string] -and $Value -match '^/Date\((-?\d+)(?:[+-]\d{4})?\)/$'){return [long]$Matches[1]}
  return ([datetimeoffset]$Value).ToUnixTimeMilliseconds()
}
function Test-AresProcessIdentity($Expected,$Actual) {
  if(-not $Expected -or -not $Actual -or -not $Expected.CommandLine -or -not $Actual.CommandLine){return $false}
  try {
    # Historical CIM receipts did not record SessionId. Live chains require it below.
    $sessionMatches=$null -eq $Expected.SessionId -or ($null -ne $Actual.SessionId -and $Expected.SessionId -eq $Actual.SessionId)
    return $Expected.ProcessId -eq $Actual.ProcessId -and $Expected.ParentProcessId -eq $Actual.ParentProcessId -and
      $Expected.ExecutablePath -ceq $Actual.ExecutablePath -and $Expected.CommandLine -ceq $Actual.CommandLine -and $sessionMatches -and
      (Get-AresProcessStartMilliseconds $Expected.CreationDate) -eq (Get-AresProcessStartMilliseconds $Actual.CreationDate)
  } catch {return $false}
}
function Test-AresReadableProcess($Process) {
  try {
    return $Process.ProcessId -gt 0 -and $null -ne $Process.ParentProcessId -and $Process.ExecutablePath -and
      $Process.CommandLine -and $null -ne $Process.SessionId -and $null -ne $Process.CreationDate -and
      (Get-AresProcessStartMilliseconds $Process.CreationDate) -gt 0
  } catch {return $false}
}
function Split-AresWindowsCommandLine([string]$CommandLine) {
  # CRT quoting rules keep role-like text inside quoted argument values inert.
  $tokens=[Collections.Generic.List[string]]::new();$index=0
  while($index -lt $CommandLine.Length) {
    while($index -lt $CommandLine.Length -and [char]::IsWhiteSpace($CommandLine[$index])){$index++}
    if($index -ge $CommandLine.Length){break}
    $word=[Text.StringBuilder]::new();$quoted=$false
    while($index -lt $CommandLine.Length) {
      if(-not $quoted -and [char]::IsWhiteSpace($CommandLine[$index])){break}
      $slashes=0
      while($index -lt $CommandLine.Length -and $CommandLine[$index] -eq [char]92){$slashes++;$index++}
      if($index -lt $CommandLine.Length -and $CommandLine[$index] -eq [char]34) {
        [void]$word.Append([char]92,[int][math]::Floor($slashes/2))
        if($slashes % 2){[void]$word.Append([char]34);$index++;continue}
        if($quoted -and $index+1 -lt $CommandLine.Length -and $CommandLine[$index+1] -eq [char]34){
          [void]$word.Append([char]34);$index+=2;continue
        }
        $quoted=-not $quoted;$index++;continue
      }
      [void]$word.Append([char]92,$slashes)
      if($index -ge $CommandLine.Length){break}
      if(-not $quoted -and [char]::IsWhiteSpace($CommandLine[$index])){break}
      [void]$word.Append($CommandLine[$index]);$index++
    }
    if($quoted){return} # Incomplete quoting is not role evidence.
    $tokens.Add($word.ToString())
  }
  $tokens.ToArray()
}
function Test-AresNativeCommand($Tokens,[string]$Role) {
  # Only CliConfigOverrides and FeatureToggles are global in the locked CLI.
  # Stop at the first subcommand. Never search values or trailing arguments for roles.
  for($i=1;$i -lt $Tokens.Count;$i++) {
    $arg=$Tokens[$i]
    if($arg -cmatch '^--(?:enable|disable)(?:=(.*))?$') {
      if($Matches.ContainsKey(1)) {
        $feature=$Matches[1]
      } else {
        $i++
        if($i -ge $Tokens.Count){return $false}
        $feature=$Tokens[$i]
      }
      if($feature -cnotmatch '^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$' -or $feature -cin @('app-server','exec-server')){return $false}
      continue
    }
    if($arg -ceq '-c' -or $arg -ceq '--config') {
      $i++
      if($i -ge $Tokens.Count){return $false}
      $override=$Tokens[$i]
    } elseif($arg.StartsWith('--config=',[StringComparison]::Ordinal)) {
      $override=$arg.Substring(9)
    } elseif($arg.StartsWith('-c=',[StringComparison]::Ordinal)) {
      $override=$arg.Substring(3)
    } elseif($arg.StartsWith('-c',[StringComparison]::Ordinal)) {
      $override=$arg.Substring(2)
    } else {
      return $arg -ceq $Role
    }
    $split=$override.IndexOf('=')
    if($split -lt 1 -or $override.StartsWith('-') -or -not $override.Substring(0,$split).Trim()){return $false}
  }
  return $false
}
function Get-AresProcessRole($Process) {
  if(-not(Test-AresReadableProcess $Process)){return 'unreadable'}
  $tokens=@(Split-AresWindowsCommandLine $Process.CommandLine)
  if($tokens.Count -lt 1 -or $tokens[0] -cne $Process.ExecutablePath){return 'unknown'}
  if([IO.Path]::GetFileName($Process.ExecutablePath) -ieq 'codex.exe') {
    if(Test-AresNativeCommand $tokens 'app-server'){return 'app-server'}
    if(Test-AresNativeCommand $tokens 'exec-server'){return 'exec-server'}
    # A malformed or unsupported prefix must not be interpreted as an idle executor.
    if($tokens.Count -lt 2 -or $tokens[1].StartsWith('-')){return 'unknown'}
    return 'other-native'
  }
  $types=@($tokens | Where-Object {$_ -like '--type=*' -or $_ -eq '--type'})
  $subtypes=@($tokens | Where-Object {$_ -like '--utility-sub-type=*' -or $_ -eq '--utility-sub-type'})
  if($types.Count -eq 0 -and $subtypes.Count -eq 0){return 'desktop-root'}
  if($types.Count -eq 1 -and $types[0] -ceq '--type=utility' -and $subtypes.Count -eq 1 -and
    $subtypes[0] -ceq '--utility-sub-type=node.mojom.NodeService'){return 'node-service'}
  return 'other-desktop'
}
function Get-AresBackendObservation($Processes,[string]$DesktopPath,[string]$CandidatePath,[string]$InstalledNativePath,$ExpectedSessionId=$null) {
  $unknown=[pscustomobject]@{state='unknown';kind='unknown';chain=$null;executor=$null;executorValid=$false}
  $rows=@($Processes)
  if(@($rows | Group-Object ProcessId | Where-Object {$_.Count -ne 1}).Count){return $unknown}
  # Unreadable census entries cannot establish absence or a unique chain safely.
  if(@($rows | Where-Object {-not(Test-AresReadableProcess $_)}).Count){return $unknown}
  $desktopIds=@($rows | Where-Object {$_.ExecutablePath -ceq $DesktopPath} | ForEach-Object {$_.ProcessId})
  $roots=@($rows | Where-Object {$_.ExecutablePath -ceq $DesktopPath -and $_.ParentProcessId -notin $desktopIds -and
    (Get-AresProcessRole $_) -eq 'desktop-root' -and
    ($null -eq $ExpectedSessionId -or $_.SessionId -eq $ExpectedSessionId)})
  $chains=@(foreach($root in $roots) {
    $middles=@($rows | Where-Object {$_.ParentProcessId -eq $root.ProcessId -and $_.ExecutablePath -ceq $DesktopPath -and
      (Get-AresProcessRole $_) -eq 'node-service'})
    foreach($backend in @($rows | Where-Object {(Get-AresProcessRole $_) -eq 'app-server'})) {
      $middle=$null
      if($backend.ParentProcessId -ne $root.ProcessId) {
        $middle=@($middles | Where-Object {$_.ProcessId -eq $backend.ParentProcessId})
        if($middle.Count -ne 1){continue};$middle=$middle[0]
      }
      $members=@($root)+@($middle | Where-Object {$null -ne $_})+@($backend)
      $valid=$true;$previous=$null
      foreach($member in $members) {
        if($member.SessionId -ne $root.SessionId){$valid=$false;break}
        $created=Get-AresProcessStartMilliseconds $member.CreationDate
        if($null -ne $previous -and $created -lt $previous){$valid=$false;break};$previous=$created
      }
      if(-not $valid){continue}
      $kind=if($CandidatePath -and $backend.ExecutablePath -ceq $CandidatePath){'candidate'}elseif($InstalledNativePath -and $backend.ExecutablePath -ceq $InstalledNativePath){'installed-stock'}else{'unknown'}
      [pscustomobject]@{desktop=$root;middle=$middle;backend=$backend;kind=$kind}
    }
  })
  if($chains.Count -gt 1){return [pscustomobject]@{state='ambiguous';kind='unknown';chain=$null;executor=$null;executorValid=$false}}
  # Local Work may start before the model backend or only on demand.
  $owner=if($chains.Count){$chains[0].desktop}elseif($roots.Count -eq 1){$roots[0]}
  $children=@($rows | Where-Object {$owner -and $_.ParentProcessId -eq $owner.ProcessId -and
    [IO.Path]::GetFileName($_.ExecutablePath) -ieq 'codex.exe'})
  $executors=@($children | Where-Object {(Get-AresProcessRole $_) -eq 'exec-server'})
  $unclassified=@($children | Where-Object {(Get-AresProcessRole $_) -eq 'unknown'})
  $valid=$roots.Count -le 1 -and $executors.Count -le 1 -and $unclassified.Count -eq 0
  if($executors.Count -eq 1) {
    $valid=$valid -and $executors[0].SessionId -eq $owner.SessionId -and
      (Get-AresProcessStartMilliseconds $executors[0].CreationDate) -ge (Get-AresProcessStartMilliseconds $owner.CreationDate)
  }
  $result=[pscustomobject]@{state='absent';kind='unknown';chain=$null;executor=$executors[0];executorValid=$valid}
  if($chains.Count){$result.state='matched';$result.kind=$chains[0].kind;$result.chain=$chains[0]}
  return $result
}
function Get-AresBinaryIdentity($Process,$Valid,$CandidatePath,$CandidateHash,$StockPath,$StockHash) {
  $id=[ordered]@{identity='unexpected';path=$Process.ExecutablePath;sha256=$null;pid=$Process.ProcessId}
  if(-not $Process){if($Valid){$id.identity='not-running'};return $id}
  try {
    if($id.path -notmatch '^[A-Za-z]:[\\/]'){return $id}
    $id.sha256=(Get-FileHash -LiteralPath $id.path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()
    if($Valid -and $id.path -ceq $CandidatePath -and $id.sha256 -ceq $CandidateHash){$id.identity='ares-candidate'}
    elseif($Valid -and $id.path -ceq $StockPath -and $id.sha256 -ceq $StockHash){$id.identity='installed-stock'}
  } catch {return $id}
  return $id
}
function Get-AresExecutionIdentities($Observation,$CandidatePath,$CandidateHash,$StockPath,$StockHash) {
  $known=$Observation.state -in @('matched','absent')
  [ordered]@{
    modelBackend=Get-AresBinaryIdentity $Observation.chain.backend $known $CandidatePath $CandidateHash $StockPath $StockHash
    localExecutor=Get-AresBinaryIdentity $Observation.executor $Observation.executorValid $CandidatePath $CandidateHash $StockPath $StockHash
  }
}
function Test-AresSameExecutor($First,$Second) {
  if(-not $First.executorValid -or -not $Second.executorValid){return $false}
  if(-not $First.executor){return -not $Second.executor}
  return Test-AresProcessIdentity $First.executor $Second.executor
}
function Read-AresBackendObservation([string]$DesktopPath,[string]$CandidatePath,[string]$InstalledNativePath) {
  # Deliberately two known executable names, never arbitrary descendant traversal.
  $currentProcess=[Diagnostics.Process]::GetCurrentProcess()
  try {$session=$currentProcess.SessionId} finally {$currentProcess.Dispose()}
  $rows=@(Get-CimInstance Win32_Process -Filter "(Name = 'ChatGPT.exe' OR Name = 'codex.exe') AND SessionId = $session" -OperationTimeoutSec 5 -ErrorAction Stop |
    Select-Object ProcessId,ParentProcessId,CreationDate,ExecutablePath,CommandLine,SessionId)
  Get-AresBackendObservation $rows $DesktopPath $CandidatePath $InstalledNativePath $session
}
function Test-AresBackendChainIdentity($Expected,$Actual) {
  if(-not $Expected -or -not $Actual -or $Expected.kind -cne $Actual.kind){return $false}
  if(-not(Test-AresProcessIdentity $Expected.desktop $Actual.desktop) -or -not(Test-AresProcessIdentity $Expected.backend $Actual.backend)){return $false}
  if(($null -eq $Expected.middle) -ne ($null -eq $Actual.middle)){return $false}
  return $null -eq $Expected.middle -or (Test-AresProcessIdentity $Expected.middle $Actual.middle)
}
function Assert-AresChainHashes($Chain,[string]$DesktopSha256,[string]$NativeSha256) {
  if(-not $Chain -or $DesktopSha256 -cnotmatch '^[a-f0-9]{64}$' -or $NativeSha256 -cnotmatch '^[a-f0-9]{64}$'){
    throw 'Backend executable hash identity is unavailable.'
  }
  if((Get-FileHash -LiteralPath $Chain.desktop.ExecutablePath -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() -cne $DesktopSha256 -or
    (Get-FileHash -LiteralPath $Chain.backend.ExecutablePath -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() -cne $NativeSha256){
    throw 'Backend executable hash identity changed.'
  }
}
function Test-AresOperationalBackendChain($Chain,[string]$PackageVersion) {
  if(-not $Chain -or $Chain.kind -ne 'candidate'){return $false}
  # This installed version routes app-server through its NodeService utility.
  # Direct children remain observable for historical diagnosis only.
  if($PackageVersion -cne '26.1218.6710.0'){return $false}
  return $null -ne $Chain.middle
}
function Resolve-AresCurrentRunFiles([string]$Root,$Current) {
  $owner=[IO.Path]::GetFullPath($Root)
  foreach($path in @($Current.runDir,$Current.receiptPath,$Current.statusPath)) {
    if(-not $path -or -not [IO.Path]::IsPathRooted([string]$path)){throw 'Current run requires exact absolute paths.'}
  }
  $run=[IO.Path]::GetFullPath([string]$Current.runDir)
  if([IO.Path]::GetDirectoryName($run) -cne $owner -or [IO.Path]::GetFileName($run) -cnotmatch '^run-[A-Za-z0-9-]+$'){
    throw 'Current run is outside its candidate owner.'
  }
  $receipt=Join-Path $run 'run.json';$status=Join-Path $run 'status.json'
  if([IO.Path]::GetFullPath([string]$Current.receiptPath) -cne $receipt -or
    [IO.Path]::GetFullPath([string]$Current.statusPath) -cne $status){throw 'Current receipt/status must name the same exact run.'}
  foreach($path in @($owner,$run,$receipt,$status)) {
    $item=Get-Item -LiteralPath $path -Force -ErrorAction Stop
    if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Current run paths must not be redirected.'}
    if(($path -eq $owner -or $path -eq $run) -ne [bool]$item.PSIsContainer){throw 'Current run path has the wrong type.'}
  }
  [pscustomobject]@{runDir=$run;receiptPath=$receipt;statusPath=$status}
}
function Test-AresRunStateBinding($Receipt,$State,[string]$StatusPath,$Pointer) {
  try {
    return $Receipt.launchId -cmatch '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' -and
      $Receipt.launchId -cne '00000000-0000-0000-0000-000000000000' -and $State.launchId -ceq $Receipt.launchId -and
      $Receipt.invocationId -cmatch '^[a-f0-9]{32}$' -and $State.invocationId -ceq $Receipt.invocationId -and
      $Pointer.launchId -ceq $Receipt.launchId -and $Pointer.invocationId -ceq $Receipt.invocationId -and
      [IO.Path]::IsPathRooted([string]$Receipt.statusPath) -and
      [IO.Path]::GetFullPath([string]$Receipt.statusPath) -ceq [IO.Path]::GetFullPath($StatusPath)
  } catch {return $false}
}
function ConvertTo-AresSafeProcess($Process) {
  if(-not $Process){return $null}
  [ordered]@{ProcessId=$Process.ProcessId;ParentProcessId=$Process.ParentProcessId;CreationDate=$Process.CreationDate;
    ExecutablePath=$Process.ExecutablePath;SessionId=$Process.SessionId;role=(Get-AresProcessRole $Process)}
}
