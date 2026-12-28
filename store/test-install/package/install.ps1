# Installs the Band Coach TEST build on this PC. Started by double-clicking
# "Install Band Coach test.cmd" in the folder above; nothing else is needed
# (no Windows SDK, no developer tools, no settings to change by hand).
#
# The package beside this script was signed on the build server with a
# throwaway certificate made for that one build; its public half is the .cer
# beside it, and its private half was deleted when the build ended. Windows
# installs a package only when it trusts the certificate that signed it, so:
#   1. (as administrator, one Windows prompt) trust that certificate on this PC
#      and make sure Windows allows apps from outside the Store;
#   2. (as you) add the package. It gets its own Start menu entry and its own
#      data, apart from a Band Coach installed from the Store.
# "Remove Band Coach test.cmd" undoes both.
#
# Windows PowerShell 5.1, plain ASCII. Exit codes: 0 installed, 2 files missing,
# 3 the package does not match the certificate, 4 the Windows prompt was refused,
# 5 this PC's policy blocks such apps, 6 Windows refused the package.
param([switch]$MachinePart)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$top = Split-Path -Parent $here
$log = Join-Path $top 'install-log.txt'
function Say([string]$text) {
  Write-Host $text
  try { Add-Content -Path $log -Value $text -Encoding ASCII } catch { }
}
function Stop-With([int]$code, [string]$text) {
  Say ''
  Say $text
  Say ''
  Say 'If it will not install, use "Run Band Coach without installing.cmd" instead.'
  Say ('What happened is written in ' + $log)
  exit $code
}

$appx = @(Get-ChildItem -Path $here -Filter '*.appx')
$cer = @(Get-ChildItem -Path $here -Filter '*.cer')
if ($appx.Count -ne 1 -or $cer.Count -ne 1) {
  Stop-With 2 'The package files are missing. Extract the whole zip to a folder first (right-click the zip, Extract All), then run this from that folder.'
}
$appxPath = $appx[0].FullName
$cerPath = $cer[0].FullName
$shipped = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($cerPath)
$policyKey = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Appx'
$unlockKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'

function Get-Dword([string]$key, [string]$name) {
  try { return (Get-ItemProperty -Path $key -Name $name -ErrorAction Stop).$name } catch { return $null }
}
function Test-Trusted {
  return [bool](Get-ChildItem 'Cert:\LocalMachine\TrustedPeople' | Where-Object { $_.Thumbprint -eq $shipped.Thumbprint })
}

if ($MachinePart) {
  # The administrator's half: machine-wide settings only. It never adds the
  # package, so the app is installed for the person, not for the administrator.
  try {
    Import-Certificate -FilePath $cerPath -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
    if ((Get-Dword $policyKey 'AllowAllTrustedApps') -eq 0) { exit 5 }
    if ((Get-Dword $unlockKey 'AllowAllTrustedApps') -ne 1) {
      # Noted once, before the change, so remove.ps1 can put it back.
      $was = Join-Path $here 'sideloading-was.txt'
      if (-not (Test-Path $was)) {
        $before = Get-Dword $unlockKey 'AllowAllTrustedApps'
        if ($null -eq $before) { $before = 'unset' }
        Set-Content -Path $was -Value $before -Encoding ASCII
      }
      if (-not (Test-Path $unlockKey)) { New-Item -Path $unlockKey -Force | Out-Null }
      Set-ItemProperty -Path $unlockKey -Name 'AllowAllTrustedApps' -Value 1 -Type DWord
    }
    exit 0
  } catch {
    try { Add-Content -Path $log -Value ('Administrator step failed: ' + $_.Exception.Message) -Encoding ASCII } catch { }
    exit 1
  }
}

# --- the person's own half ---
Say ('Band Coach test install, ' + (Get-Date -Format 'yyyy-MM-dd HH:mm'))

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($appxPath)
try {
  $entry = $zip.GetEntry('AppxManifest.xml')
  if (-not $entry) { Stop-With 3 'The package file is damaged (it has no manifest). Download the zip again.' }
  $reader = New-Object System.IO.StreamReader($entry.Open())
  try { [xml]$manifest = $reader.ReadToEnd() } finally { $reader.Dispose() }
} finally { $zip.Dispose() }
$identity = $manifest.Package.Identity
$name = $identity.Name
Say ('Package: ' + $name + ', version ' + $identity.Version)

$signature = Get-AuthenticodeSignature -FilePath $appxPath
if (-not $signature.SignerCertificate -or $signature.SignerCertificate.Thumbprint -ne $shipped.Thumbprint) {
  Stop-With 3 'The package was not signed by the certificate that came with it, so it was not installed. Download the zip again; if it happens twice, send the log.'
}

$sideloadOn = ((Get-Dword $unlockKey 'AllowAllTrustedApps') -eq 1) -and ((Get-Dword $policyKey 'AllowAllTrustedApps') -ne 0)
if ((Test-Trusted) -and $sideloadOn) {
  Say 'This PC already trusts this test build.'
} else {
  Say 'Windows will now ask "Do you want to allow this app to make changes to your device?"'
  Say 'Choose Yes. It is asked once, to trust this test build on this PC.'
  $arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $MyInvocation.MyCommand.Path + '" -MachinePart'
  try {
    $elevated = Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -Verb RunAs -Wait -PassThru -WindowStyle Hidden
  } catch {
    Stop-With 4 'You chose No on the Windows prompt (or it was closed), so nothing was changed. Run this again and choose Yes.'
  }
  if ($elevated.ExitCode -eq 5) {
    Stop-With 5 'This PC is set by its administrator to block apps from outside the Store, so the test build cannot be installed here.'
  }
  if ($elevated.ExitCode -ne 0 -or -not (Test-Trusted)) {
    Stop-With 6 'The administrator step did not finish, so nothing was installed.'
  }
  Say 'This PC now trusts this test build.'
}

function Add-Package {
  Add-AppxPackage -Path $appxPath -ForceApplicationShutdown
}
try {
  try {
    Add-Package
  } catch {
    $existing = Get-AppxPackage -Name $name
    if (-not $existing) { throw }
    # The same version with different contents: Windows will not put it on top.
    Say 'An earlier test build is installed. Removing it first (its practice data starts fresh).'
    Remove-AppxPackage -Package $existing.PackageFullName
    Add-Package
  }
} catch {
  $message = $_.Exception.Message
  Say ('Windows said: ' + $message)
  if ($message -match '0x800B0109') {
    Stop-With 6 'Windows does not trust the certificate (0x800B0109). Run "Remove Band Coach test.cmd", then this again, and choose Yes at the prompt.'
  }
  if ($message -match '0x80073CFF') {
    Stop-With 6 'Windows is not allowing apps from outside the Store on this PC (0x80073CFF). In Settings, search for "developer", open "For developers", turn on Developer Mode, and run this again.'
  }
  Stop-With 6 'Windows refused the package.'
}

$installed = Get-AppxPackage -Name $name
if (-not $installed) { Stop-With 6 'Windows reported no error, but the app is not installed.' }
Say ''
Say ('Installed: ' + $installed.PackageFullName)
Say 'Open the Start menu and type "Band Coach Test" to start it.'
Say 'To take it off again, run "Remove Band Coach test.cmd".'
exit 0
