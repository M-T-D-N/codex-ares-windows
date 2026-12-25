# Windows MAX_PATH includes NUL. With rusty_v8 90a65f8 the first
# libc++ failure used 206 characters, but the longest checkout suffix
# (icu_calendar-v2 Ethiopian snapshot, including separator) uses 248.
function Assert-AresCargoHome {
  if([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT){return}
  $limit=260-1-248
  $length=$env:CARGO_HOME.Length
  if($length -le $limit){return}
  try {
    $enabled=Get-ItemPropertyValue -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -ErrorAction Stop
  } catch { $enabled=0 }
  if($enabled -ne 1){
    throw "CARGO_HOME length $length exceeds $limit with LongPathsEnabled != 1. Use C:\cargo or a short subst path such as Q:\c for the locked V8 checkout."
  }
  Write-Verbose 'Even with LongPathsEnabled=1, libgit2 may require a short CARGO_HOME such as Q:\c.'
}
