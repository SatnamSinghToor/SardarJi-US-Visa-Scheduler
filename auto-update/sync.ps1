# SardarJi auto-sync — downloads the latest code from GitHub and syncs it into
# the folder Chrome loads the extension from. Registered as a scheduled task by
# install.ps1 (every 30 min + at logon). Needs no git and no native host.

$ErrorActionPreference = 'Stop'

$RepoZipUrl  = 'https://codeload.github.com/SatnamSinghToor/SardarJi-Visa-Scheduler/zip/refs/heads/main'
$ZipRootName = 'SardarJi-Visa-Scheduler-main'
$ExtensionId = 'jonocdekbjneapljhkeijonmdkkekjcm'
$LogDir  = Join-Path $env:LOCALAPPDATA 'SardarJi'
$LogFile = Join-Path $LogDir 'sync.log'

function Write-Log([string]$msg) {
  if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Force $LogDir | Out-Null }
  Add-Content -Path $LogFile -Value ('[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg)
  # Keep the log from growing forever.
  $lines = Get-Content $LogFile
  if ($lines.Count -gt 200) { $lines | Select-Object -Last 200 | Set-Content $LogFile }
}

# Where did the user "Load unpacked" the extension from? Chrome records the
# path in each profile's Secure Preferences.
function Get-ChromeExtensionLoadPath {
  $userData = Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data'
  if (-not (Test-Path $userData)) { return $null }
  foreach ($profile in Get-ChildItem $userData -Directory) {
    $secPath = Join-Path $profile.FullName 'Secure Preferences'
    if (-not (Test-Path $secPath)) { continue }
    try {
      $prefs = Get-Content $secPath -Raw -Encoding UTF8 | ConvertFrom-Json
      $settings = $prefs.extensions.settings
      if (-not $settings) { continue }
      foreach ($prop in $settings.PSObject.Properties) {
        if ($prop.Name -ne $ExtensionId) { continue }
        $loadPath = [string]$prop.Value.path
        if ($loadPath -and (Test-Path (Join-Path $loadPath 'manifest.json'))) { return $loadPath }
      }
    } catch { }
  }
  return $null
}

$tmp = $null
try {
  $dest = Get-ChromeExtensionLoadPath
  if (-not $dest) { Write-Log 'Extension load folder not found — is it loaded in Chrome?'; exit 0 }

  $tmp = Join-Path $env:TEMP ('sardarji-sync-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force $tmp | Out-Null
  $zip = Join-Path $tmp 'repo.zip'

  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -Uri $RepoZipUrl -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  $src = Join-Path $tmp $ZipRootName
  if (-not (Test-Path (Join-Path $src 'manifest.json'))) { throw 'unexpected ZIP layout' }

  $newVer = (Get-Content (Join-Path $src 'manifest.json') -Raw | ConvertFrom-Json).version
  $curVer = (Get-Content (Join-Path $dest 'manifest.json') -Raw | ConvertFrom-Json).version

  # Copy new/changed files over the load folder. No /PURGE — files that only
  # exist locally (shortcuts, leftovers) are left alone.
  robocopy $src $dest /E /XD .git .claude /NFL /NDL /NJH /NJS /NP | Out-Null
  $code = $LASTEXITCODE
  if ($code -ge 8) { throw "robocopy failed with code $code" }
  if ($code -ge 1) { Write-Log "Synced v$curVer -> v$newVer into $dest" }
  else { Write-Log "Already up to date (v$curVer)" }
}
catch {
  Write-Log ('Sync failed: ' + $_.Exception.Message)
}
finally {
  if ($tmp -and (Test-Path $tmp)) { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
}
