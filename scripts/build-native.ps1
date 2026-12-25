param(
  [Parameter(Mandatory=$true)][string]$SourceDir,
  [string]$TargetDir,
  [string]$VcVarsPath,
  [switch]$Offline,
  [switch]$IncludeCompanions,
  [switch]$SkipBundle,
  [switch]$SkipDesktopProtocol
)
$ErrorActionPreference='Stop'
$repoRoot=Split-Path -Parent $PSScriptRoot
$lockPath=Join-Path $repoRoot 'patches/codex/upstream.lock.json'
$lock=Get-Content -LiteralPath $lockPath -Raw | ConvertFrom-Json
$lockSha256=(Get-FileHash -LiteralPath $lockPath -Algorithm SHA256).Hash.ToLowerInvariant()
$previous=@{}
foreach($key in 'CARGO_HOME','CARGO_TARGET_DIR','RUSTUP_HOME','RUSTUP_TOOLCHAIN','npm_config_cache','PATH','TEMP','TMP','TMPDIR','RUST_MIN_STACK'){
  $previous[$key]=[Environment]::GetEnvironmentVariable($key,'Process')
}
try {
if(-not $TargetDir){$TargetDir=$env:CARGO_TARGET_DIR}
if(-not $TargetDir){$TargetDir=Join-Path $repoRoot 'build/target'}
$TargetDir=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($TargetDir)
$env:CARGO_TARGET_DIR=$TargetDir
if(-not $env:CARGO_HOME){$env:CARGO_HOME=Join-Path $repoRoot 'build/cache/cargo'}
. (Join-Path $PSScriptRoot 'cargo-home.ps1')
if(-not $env:RUSTUP_HOME){$env:RUSTUP_HOME=Join-Path $repoRoot 'build/toolchains/rustup'}
foreach($cache in @($env:CARGO_HOME,$env:RUSTUP_HOME)){
  if($cache -notmatch '^[a-zA-Z]:[\\/]'){throw 'Explicit build homes must be absolute local paths.'}
}
Assert-AresCargoHome
$SourceDir=[IO.Path]::GetFullPath($SourceDir)
$cargo=(Get-Command cargo -ErrorAction Stop).Source
$rust=(Get-Command rustc -ErrorAction Stop).Source
$rustVersion=(& $rust --version).Trim()
if($LASTEXITCODE -ne 0 -or $rustVersion -ne $lock.build.rustcVersion){throw 'Rust compiler differs from the build lock.'}
$cargoVersion=(& $cargo --version).Trim()
if($LASTEXITCODE -ne 0 -or $cargoVersion -ne $lock.build.cargoVersion){throw 'Cargo differs from the build lock.'}
$hostInfo=& $rust -vV
if($hostInfo -notcontains ('host: '+$lock.build.target)){throw 'This preview is verified only for the locked Windows target.'}
$cargoLock=Join-Path $SourceDir 'codex-rs/Cargo.lock'
$cargoLockSha256=(Get-FileHash -LiteralPath $cargoLock -Algorithm SHA256).Hash.ToLowerInvariant()
if($cargoLockSha256 -ne $lock.build.cargoLockSha256){throw 'Cargo.lock differs from the source lock.'}
if(-not $env:VSCMD_ARG_TGT_ARCH){
  if(-not $VcVarsPath){
    $vswhere=Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
    if(-not(Test-Path -LiteralPath $vswhere)){throw 'Provide -VcVarsPath or run from an x64 Visual Studio developer shell.'}
    $installation=& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    $VcVarsPath=Join-Path $installation 'VC/Auxiliary/Build/vcvars64.bat'
  }
  # Pass a single cmd command line directly. PowerShell's native argument
  # marshalling otherwise adds quotes to the already quoted batch path.
  $vcInfo=[Diagnostics.ProcessStartInfo]::new()
  $vcInfo.FileName=Join-Path ([Environment]::SystemDirectory) 'cmd.exe'
  $vcInfo.UseShellExecute=$false
  $vcInfo.CreateNoWindow=$true
  $vcInfo.RedirectStandardOutput=$true
  $vcInfo.StandardOutputEncoding=[Text.Encoding]::Unicode
  $vcInfo.EnvironmentVariables['ARES_VC_BATCH']=(Get-Item -LiteralPath $VcVarsPath -ErrorAction Stop).FullName
  $vcInfo.Arguments='/d /v:off /u /s /c ""%ARES_VC_BATCH%" >nul && set"'
  $vcProcess=[Diagnostics.Process]::Start($vcInfo)
  try {
    $vcEnvironment=$vcProcess.StandardOutput.ReadToEnd() -split '\r?\n'
    $vcProcess.WaitForExit()
    if($vcProcess.ExitCode -ne 0 -or $vcEnvironment -notcontains 'VSCMD_ARG_TGT_ARCH=x64'){
      throw 'Visual Studio environment initialization failed.'
    }
  } finally {$vcProcess.Dispose()}
  $vcEnvironment=$vcEnvironment | Where-Object {$_ -notlike 'ARES_VC_BATCH=*'}
  foreach($entry in $vcEnvironment){$separator=$entry.IndexOf('=');if($separator -gt 0){[Environment]::SetEnvironmentVariable($entry.Substring(0,$separator),$entry.Substring($separator+1),'Process')}}
}
$env:CARGO_TARGET_DIR=$TargetDir
$env:TEMP=Join-Path $TargetDir 'temp';$env:TMP=$env:TEMP;$env:TMPDIR=$env:TEMP
$env:RUST_MIN_STACK='8388608'
New-Item -ItemType Directory -Path $env:TEMP -Force | Out-Null
$arguments=@('build','--locked','-p','codex-cli','--bin','codex','-j','2')
if($Offline){$arguments+='--offline'}
# Keep the original dev profile and default host target; do not switch to release.
& node (Join-Path $PSScriptRoot 'verify-native-source.mjs') $SourceDir
if($LASTEXITCODE -ne 0){throw 'Prepared native source verification failed; build was not started.'}
$started=[DateTime]::UtcNow
$identity=Get-CimInstance Win32_Process -Filter "ProcessId = $PID" | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine,ExecutablePath
$record=[ordered]@{schema=1;status='building';startedAt=$started.ToString('o');persistent=$false;process=$identity;source=$SourceDir;target=$TargetDir;rustc=$rustVersion;cargo=$cargoVersion;targetTriple=$lock.build.target;arguments=$arguments;profile='dev';jobs=2;lockSha256=$lockSha256;cargoLockSha256=$cargoLockSha256;sourceVerifiedAfterBuild=$false;binaries=@()}
# Cargo collectors may already own target/build-result.json; keep their evidence intact.
$recordPath=Join-Path $TargetDir 'ares-native-build.json'
$record.stages=@()
$record.sourceIdentity=$lock.sourcePreparation.sourceContentSha256
$record.nativeUpstreamCommit=$lock.commit
$record.nativePatchSha256=$lock.patch.sha256
$record.postBuild='not_run'
$record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $recordPath -Encoding utf8
$previousV8Archive=$env:RUSTY_V8_ARCHIVE
$previousV8Binding=$env:RUSTY_V8_SRC_BINDING_PATH
$previousIncremental=$env:CARGO_INCREMENTAL
$env:CARGO_INCREMENTAL='0'
$record.cargoIncremental='0'
Push-Location (Join-Path $SourceDir 'codex-rs')
try {
  if($IncludeCompanions){
    $record.phase='prepare_v8'
    $record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $recordPath -Encoding utf8
    $v8Artifacts=& (Join-Path $PSScriptRoot 'prepare-v8.ps1') -SourceDir $SourceDir -CacheDir (Join-Path $TargetDir 'v8-cache') -Offline:$Offline
    $env:RUSTY_V8_ARCHIVE=$v8Artifacts.archive
    $env:RUSTY_V8_SRC_BINDING_PATH=$v8Artifacts.binding
    $record.v8=$v8Artifacts
  }
  $record.phase='cli'
  & $cargo @arguments
  $code=$LASTEXITCODE
  $record.stages+=@{name='cli';exitCode=$code}
  if($code -eq 0 -and $IncludeCompanions){
    $record.phase='companions'
    $record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $recordPath -Encoding utf8
    $companionArgs=@('build','--locked','-p','codex-code-mode-host','--bin','codex-code-mode-host','-p','codex-windows-sandbox','--bin','codex-command-runner','--bin','codex-windows-sandbox-setup','-p','codex-windows-sandbox-service','--bin','codex-windows-sandbox-service','-j','2')
    if($Offline){$companionArgs+='--offline'}
    & $cargo @companionArgs
    $code=$LASTEXITCODE
    $record.stages+=@{name='companions';exitCode=$code}
  }
} catch {
  $code=1
  $record.error=$_.Exception.Message
  Write-Warning $_.Exception.Message
} finally {
  Pop-Location
  $env:RUSTY_V8_ARCHIVE=$previousV8Archive
  $env:RUSTY_V8_SRC_BINDING_PATH=$previousV8Binding
  $env:CARGO_INCREMENTAL=$previousIncremental
}
if($code -eq 0){
  try {
    & node (Join-Path $PSScriptRoot 'verify-native-source.mjs') $SourceDir
    if($LASTEXITCODE -ne 0){throw 'Source changed during build.'}
    if((Get-FileHash -LiteralPath $lockPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $lockSha256){throw 'Source lock changed during build.'}
    if((Get-FileHash -LiteralPath $cargoLock -Algorithm SHA256).Hash.ToLowerInvariant() -cne $cargoLockSha256){throw 'Cargo.lock changed during build.'}
    $record.sourceVerifiedAfterBuild=$true
    # These names are the outputs requested by the Cargo commands above.
    $binaryNames=@('codex.exe')
    if($IncludeCompanions){$binaryNames+=@('codex-code-mode-host.exe','codex-command-runner.exe','codex-windows-sandbox-setup.exe','codex-windows-sandbox-service.exe')}
    $record.binaries=@(foreach($name in $binaryNames){
      [ordered]@{name=$name;sha256=(Get-FileHash -LiteralPath (Join-Path $TargetDir ('debug/'+$name)) -Algorithm SHA256).Hash.ToLowerInvariant()}
    })
  } catch {
    $code=1;$record.error=$_.Exception.Message
  }
}
$record.status=if($code -eq 0){'built'}else{'build_failed'}
$record.finishedAt=[DateTime]::UtcNow.ToString('o');$record.exitCode=$code
$record.elapsedSeconds=([DateTime]::UtcNow-$started).TotalSeconds
$record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $recordPath -Encoding utf8
if($code -ne 0){exit $code}
$record.verification='NATIVE_BUILT_ONLY'
if($SkipBundle){Write-Output $record.verification;$record.postBuild='bundle_not_run';$record|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $recordPath -Encoding utf8;exit 0}
try {
  $record.postBuild='bundle_pending'
  & node (Join-Path $PSScriptRoot 'bundle.mjs') --target $TargetDir
  if($LASTEXITCODE -ne 0){throw 'Bundle creation failed; partial outputs were preserved.'}
  & (Join-Path $PSScriptRoot 'doctor.ps1') --require-bundle
  if($LASTEXITCODE -ne 0){throw 'Required bundle verification failed.'}
  $record.postBuild='bundled_contract_not_run'
  $record.verification='BUNDLE_VERIFIED_DESKTOP_NOT_RUN'
  if($SkipDesktopProtocol){Write-Output $record.verification;return}
  & (Join-Path $PSScriptRoot 'verify-desktop-protocol.ps1') -SourceDir $SourceDir
  if($LASTEXITCODE -ne 0){throw 'Built candidate has no accepted local contract proof.'}
  $record.postBuild='bundled_contract_verified'
  $record.verification='DESKTOP_CONTRACT_VERIFIED'
  Write-Output $record.verification
} catch {
  $record.postBuildError=$_.Exception.Message
  $record.postBuild=if($record.postBuild -eq 'bundle_pending'){'bundle_failed'}else{'contract_failed'}
  throw
} finally {
  $record|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $recordPath -Encoding utf8
}
} finally {
  foreach($key in $previous.Keys){[Environment]::SetEnvironmentVariable($key,$previous[$key],'Process')}
}
