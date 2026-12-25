$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1') -ErrorAction Stop
$repoRoot=Split-Path -Parent $PSScriptRoot

function Get-AresVerifiedStatusPath([string]$RelativePath) {
  if(-not $RelativePath -or [IO.Path]::IsPathRooted($RelativePath) -or $RelativePath.Contains('\') -or
    @($RelativePath.Split('/') | Where-Object {$_ -in @('','.', '..')}).Count){throw 'Invalid local status artifact path.'}
  $part=Get-Item -LiteralPath $repoRoot -Force
  if(-not $part.PSIsContainer -or ($part.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Redirected local status owner.'}
  foreach($name in $RelativePath.Split('/')) {
    $part=Get-Item -LiteralPath (Join-Path $part.FullName $name) -Force
    if($part.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Redirected local status artifact.'}
  }
  if($part.PSIsContainer){throw 'Local status artifact must be a file.'}
  return $part.FullName
}
function Get-StateFreshness($Receipt,$State,$DesktopMatches,$SupervisorMatches,$BackendMatches,$ManifestMatches,$Now) {
  if(-not $State){return 'unobserved'}
  if(-not $ManifestMatches -or -not $DesktopMatches -or -not $SupervisorMatches -or -not $BackendMatches -or $Receipt.status -eq 'stopped'){
    return 'historical_or_unmatched'
  }
  try {
    $stamp=[datetimeoffset]$State.time
    $age=([datetimeoffset]$Now-$stamp).TotalSeconds
    if($stamp -lt [datetimeoffset]$Receipt.startedAt -or $age -lt 0 -or $age -gt 10){return 'stale'}
  } catch {return 'unobserved'}
  return 'current'
}
$output=[ordered]@{mode='explicit-model-route';backendObservation='unknown';backendKind='unknown';candidateVerified=$false;
  modelBackend=$null;localExecutor=$null;registeredCoreSuppressedByCliOverride=$null
  backendTopology='unknown';operationalBackendEligible=$false;
  stateFreshness='unobserved';state=$null;lastRecordedState=$null;desktop=$null;middle=$null;backend=$null;supervisor=$null;
  selectionAuthority='current model picker selection at normal turn boundary';productionCallLimit=$null}
try {
  $localBinding=Get-Content -LiteralPath (Get-AresVerifiedStatusPath 'bundle/protocol-binding.json') -Raw | ConvertFrom-Json
  if($localBinding.schema -ne 1 -or $localBinding.path -cnotmatch '^build/desktop-protocol/[a-f0-9]{32}/proof\.json$' -or
    $localBinding.sha256 -cnotmatch '^[a-f0-9]{64}$'){throw 'Invalid local status proof binding.'}
  $proofPath=Get-AresVerifiedStatusPath $localBinding.path
  if((Get-FileHash -LiteralPath $proofPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $localBinding.sha256){throw 'Local status proof changed.'}
  $proof=Get-Content -LiteralPath $proofPath -Raw | ConvertFrom-Json
  $manifestPath=Get-AresVerifiedStatusPath 'bundle/candidate.json'
  if($proof.manifestSha256 -cnotmatch '^[a-f0-9]{64}$' -or
    (Get-FileHash -LiteralPath $manifestPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $proof.manifestSha256){throw 'Local status manifest changed.'}
  $manifest=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
  $nativePath=[IO.Path]::GetFullPath((Join-Path $repoRoot $manifest.native.path))
  # A newly shared script must be covered by the candidate inventory before execution.
  $helper=Get-AresVerifiedStatusPath 'scripts/backend-discovery.ps1'
  $entry=@(@($manifest.sidecar)+@($manifest.runtimeDependencies) | Where-Object {$_.path -ceq 'scripts/backend-discovery.ps1'})
  if($entry.Count -ne 1 -or $entry[0].sha256 -cnotmatch '^[a-f0-9]{64}$' -or
    ((Get-Item -LiteralPath $helper -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -or
    (Get-FileHash -LiteralPath $helper -Algorithm SHA256).Hash.ToLowerInvariant() -cne $entry[0].sha256){
    throw 'Local backend helper identity is unavailable.'
  }
  . $helper
  $packages=@(Get-AppxPackage -Name OpenAI.Codex -ErrorAction Stop)
  if($packages.Count -ne 1){throw 'Registered Desktop identity is unavailable.'}
  $desktopPath=[IO.Path]::GetFullPath((Join-Path $packages[0].InstallLocation 'app/ChatGPT.exe'))
  $stockPath=[IO.Path]::GetFullPath((Join-Path $packages[0].InstallLocation 'app/resources/codex.exe'))
  $output.desktopVersion=$packages[0].Version.ToString()
  $observed=Read-AresBackendObservation $desktopPath $nativePath $stockPath
  $output.backendObservation=$observed.state
  $ids=Get-AresExecutionIdentities $observed $nativePath $manifest.native.sha256 $stockPath $proof.desktopNative.sha256
  $output.modelBackend=$ids.modelBackend;$output.localExecutor=$ids.localExecutor
  if($observed.state -eq 'matched') {
    $desktopSha=(Get-FileHash -LiteralPath $desktopPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $nativeSha=if($observed.kind -eq 'candidate'){$manifest.native.sha256}elseif($observed.kind -eq 'installed-stock'){
      $proof.desktopNative.sha256
    }else{$null}
    if($nativeSha) {Assert-AresChainHashes $observed.chain $desktopSha $nativeSha}
    $again=Read-AresBackendObservation $desktopPath $nativePath $stockPath
    if($again.state -ne 'matched' -or -not(Test-AresBackendChainIdentity $observed.chain $again.chain)){
      throw 'Backend chain changed during observation.'
    }
    if(-not(Test-AresSameExecutor $observed $again)){$output.localExecutor.identity='unexpected'}
    $output.registeredCoreSuppressedByCliOverride=$ids.modelBackend.identity -eq 'ares-candidate'
    $output.backendKind=$observed.kind
    $output.backendTopology=if($observed.chain.middle){'node-service'}else{'direct-child-diagnostic'}
    $output.operationalBackendEligible=(Test-AresOperationalBackendChain $observed.chain $output.desktopVersion) -and
      $ids.modelBackend.identity -eq 'ares-candidate' -and $ids.localExecutor.identity -in @('installed-stock','not-running')
    $output.desktop=ConvertTo-AresSafeProcess $observed.chain.desktop
    $output.middle=ConvertTo-AresSafeProcess $observed.chain.middle
    $output.backend=ConvertTo-AresSafeProcess $observed.chain.backend
  }
} catch {
  $output.backendObservation='unknown';$output.backendKind='unknown'
  if($output.modelBackend){$output.modelBackend.identity='unexpected'}
  $output.observationError=$_.Exception.GetType().Name
}
# Classification above is independent of a missing, historical, or unreadable receipt.
try {
  $current=Join-Path $repoRoot 'current-run.json'
  if(Test-Path -LiteralPath $current -PathType Leaf) {
    if((Get-Item -LiteralPath $current -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Current run pointer must not be redirected.'}
    $run=Get-Content -LiteralPath $current -Raw | ConvertFrom-Json
    $files=Resolve-AresCurrentRunFiles $repoRoot $run
    $receipt=Get-Content -LiteralPath $files.receiptPath -Raw | ConvertFrom-Json
    $state=Get-Content -LiteralPath $files.statusPath -Raw | ConvertFrom-Json
    $expectedDesktop=@($receipt.processIdentities | Where-Object {$_.ProcessId -eq $receipt.desktop.pid})
    $expectedSupervisor=@($receipt.processIdentities | Where-Object {$_.ProcessId -eq $receipt.supervisor.pid})
    $manifestMatches=[IO.Path]::GetFullPath($receipt.manifestPath) -ceq [IO.Path]::GetFullPath($manifestPath) -and
      (Test-AresRunStateBinding $receipt $state $files.statusPath $run)
    $supervisor=Get-CimInstance Win32_Process -Filter "ProcessId = $([uint32]$receipt.supervisor.pid)" -OperationTimeoutSec 5 -ErrorAction Stop
    $desktopMatches=$expectedDesktop.Count -eq 1 -and $observed.state -eq 'matched' -and
      (Test-AresProcessIdentity $expectedDesktop[0] $observed.chain.desktop)
    $supervisorMatches=$expectedSupervisor.Count -eq 1 -and (Test-AresProcessIdentity $expectedSupervisor[0] $supervisor) -and
      $expectedDesktop[0].ParentProcessId -eq $supervisor.ProcessId -and
      $null -ne $supervisor.SessionId -and $supervisor.SessionId -eq $observed.chain.desktop.SessionId -and
      (Get-AresProcessStartMilliseconds $supervisor.CreationDate) -le (Get-AresProcessStartMilliseconds $observed.chain.desktop.CreationDate) -and
      [IO.Path]::GetFullPath([string]$receipt.supervisor.argv[1]) -ceq (Join-Path $repoRoot 'src\launch.mjs') -and
      $receipt.invocationId -cmatch '^[a-f0-9]{32}$'
    $backendMatches=$output.backendKind -eq 'candidate' -and $output.backendObservation -eq 'matched' -and $output.operationalBackendEligible
    $binding=Get-Content -LiteralPath $receipt.bindingPath -Raw | ConvertFrom-Json
    $manifestMatches=$manifestMatches -and $binding.packageVersion -ceq $output.desktopVersion -and
      $binding.desktop.path -ceq $desktopPath -and $binding.localExecutor.path -ceq $stockPath -and
      $binding.localExecutor.sha256 -ceq $proof.desktopNative.sha256 -and $output.operationalBackendEligible
    if($desktopMatches -and $backendMatches){Assert-AresChainHashes $observed.chain $binding.desktop.sha256 $manifest.native.sha256}
    $freshness=Get-StateFreshness $receipt $state $desktopMatches $supervisorMatches $backendMatches $manifestMatches ([datetimeoffset]::UtcNow)
    $output.receiptStatus=$receipt.status;$output.receiptStartedAt=$receipt.startedAt;$output.nativeVersion=$receipt.version
    $output.supervisor=ConvertTo-AresSafeProcess $supervisor
    $output.stateFreshness=$freshness
    $output.candidateVerified=$freshness -eq 'current'
    if($freshness -eq 'current'){$output.state=$state}else{$output.lastRecordedState=$state}
  }
} catch {
  $output.stateFreshness='unobserved';$output.state=$null;$output.candidateVerified=$false
  $output.receiptError=$_.Exception.GetType().Name
}
$output | ConvertTo-Json -Depth 10
