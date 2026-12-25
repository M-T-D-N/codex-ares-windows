param([string]$Archive,[string]$SourceDir,[string]$TargetDir,[string]$VcVarsPath,[switch]$Offline,[switch]$RestoreOnly,[switch]$BuildOnly)
$ErrorActionPreference='Stop'
$repoRoot=Split-Path -Parent $PSScriptRoot
if($RestoreOnly -and $BuildOnly){throw 'Select one setup mode.'}
if(-not $SourceDir){$SourceDir=Join-Path $repoRoot 'build/source'}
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
# Source restoration also creates child-process temporary files.
$env:TEMP=Join-Path $repoRoot 'build/temp';$env:TMP=$env:TEMP;$env:TMPDIR=$env:TEMP
New-Item -ItemType Directory -Path $env:TEMP -Force | Out-Null
$argsList=@((Join-Path $PSScriptRoot 'setup-native.mjs'),'--source',$SourceDir)
if($Archive){$argsList+=@('--archive',$Archive)}
& node @argsList
if($LASTEXITCODE -ne 0){throw 'Source restoration failed; build was not started.'}
if($RestoreOnly){Write-Output 'SOURCE_VERIFIED_ONLY';return}
if(-not $env:npm_config_cache){$env:npm_config_cache=Join-Path $repoRoot 'build/cache/npm'}
if($env:npm_config_cache -notmatch '^[a-zA-Z]:[\\/]'){throw 'npm cache must be an absolute local path.'}
# Reuse an exact existing compiler. Otherwise use rustup in project-owned homes;
# never change the user's default toolchain or shared Cargo/Rust installation.
$buildLock=Get-Content -LiteralPath (Join-Path $repoRoot 'patches/codex/upstream.lock.json') -Raw | ConvertFrom-Json
function Invoke-RustProbe([string]$Program,[string[]]$Arguments) {
  # A rustup shim in a fresh home legitimately exits nonzero and writes stderr.
  # Limit native error handling changes to this probe (including Windows PowerShell).
  $ErrorActionPreference='Continue'
  $PSNativeCommandUseErrorActionPreference=$false
  $lines=@(& $Program @Arguments 2>$null)
  if($LASTEXITCODE -eq 0 -and $lines.Count -eq 1){return ([string]$lines[0]).Trim()}
}
$rustCommand=Get-Command rustc -ErrorAction SilentlyContinue
$observedRust=if($rustCommand){Invoke-RustProbe $rustCommand.Source @('--version')}
if($observedRust -cne $buildLock.build.rustcVersion){
  $rustup=(Get-Command rustup -ErrorAction Stop).Source
  $toolchain='1.99.1-x86_64-pc-windows-msvc'
  $env:RUSTUP_TOOLCHAIN=$toolchain
  $lookup=@('which','--toolchain',$toolchain,'rustc')
  $compiler=Invoke-RustProbe $rustup $lookup
  if(-not $compiler){
    if($Offline){throw 'Pinned Rust toolchain is unavailable offline.'}
    & $rustup toolchain install $toolchain --profile minimal --no-self-update
    if($LASTEXITCODE -ne 0){throw 'Project-local pinned Rust installation failed.'}
    $compiler=Invoke-RustProbe $rustup $lookup
  }
  if(-not $compiler -or -not [IO.Path]::IsPathRooted($compiler) -or
    -not (Test-Path -LiteralPath $compiler -PathType Leaf)){throw 'Pinned compiler path unavailable.'}
  if((Invoke-RustProbe $compiler @('--version')) -cne $buildLock.build.rustcVersion){
    throw 'Selected Rust compiler differs from the build lock.'
  }
  $env:PATH=(Split-Path -Parent $compiler)+';'+$env:PATH
}
Push-Location $repoRoot
try {
  $lock=Get-Content -LiteralPath 'patches/codex/upstream.lock.json' -Raw | ConvertFrom-Json
  if((Get-FileHash -LiteralPath 'package-lock.json' -Algorithm SHA256).Hash.ToLowerInvariant() -ne $lock.build.nodeLockSha256){throw 'Node lock checksum mismatch.'}
  & npm ci --ignore-scripts --no-audit --no-fund --cache $env:npm_config_cache
  if($LASTEXITCODE -ne 0){throw 'Locked Node dependency restore failed.'}
} finally {Pop-Location}
& (Join-Path $PSScriptRoot 'build-native.ps1') -SourceDir $SourceDir -TargetDir $TargetDir -VcVarsPath $VcVarsPath -Offline:$Offline -IncludeCompanions -SkipDesktopProtocol:$BuildOnly
if($LASTEXITCODE -ne 0){throw 'Native build or bundle failed.'}
$result=Get-Content -Raw -LiteralPath (Join-Path $TargetDir 'ares-native-build.json') | ConvertFrom-Json
$expected=if($BuildOnly){'BUNDLE_VERIFIED_DESKTOP_NOT_RUN'}else{'DESKTOP_CONTRACT_VERIFIED'}
if($result.verification -cne $expected -or $result.postBuildError){throw 'Setup verification stage mismatch.'}
} finally {
  foreach($key in $previous.Keys){[Environment]::SetEnvironmentVariable($key,$previous[$key],'Process')}
}
