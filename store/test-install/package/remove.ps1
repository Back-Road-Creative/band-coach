# Removes the Band Coach TEST build and stops this PC trusting its throwaway
# certificate; if the install had to allow apps from outside the Store, that
# setting goes back to what it was. Started by "Remove Band Coach test.cmd". A Band Coach installed
# from the Store is a different package and is not touched.
#
# Windows PowerShell 5.1, plain ASCII. Exit codes: 0 done, 2 files missing,
# 4 the Windows prompt was refused (the app is removed, the certificate is not).
param([switch]$MachinePart)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$appx = @(Get-ChildItem -Path $here -Filter '*.appx')
$cer = @(Get-ChildItem -Path $here -Filter '*.cer')
if ($appx.Count -ne 1 -or $cer.Count -ne 1) {
  Write-Host 'The package files are missing. Run this from the folder the zip was extracted to.'
  exit 2
}
$shipped = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($cer[0].FullName)
function Get-Trusted {
  return @(Get-ChildItem 'Cert:\LocalMachine\TrustedPeople' | Where-Object { $_.Thumbprint -eq $shipped.Thumbprint })
}

if ($MachinePart) {
  try {
    foreach ($c in (Get-Trusted)) { Remove-Item -Path $c.PSPath -Force }
    $was = Join-Path $here 'sideloading-was.txt'
    if (Test-Path $was) {
      $unlockKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'
      $before = ([string](Get-Content -Path $was | Select-Object -First 1)).Trim()
      if ($before -eq 'unset') { Remove-ItemProperty -Path $unlockKey -Name 'AllowAllTrustedApps' -ErrorAction SilentlyContinue }
      else { Set-ItemProperty -Path $unlockKey -Name 'AllowAllTrustedApps' -Value ([int]$before) -Type DWord }
      Remove-Item -Path $was -Force
    }
    exit 0
  } catch { exit 1 }
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($appx[0].FullName)
try {
  $reader = New-Object System.IO.StreamReader($zip.GetEntry('AppxManifest.xml').Open())
  try { [xml]$manifest = $reader.ReadToEnd() } finally { $reader.Dispose() }
} finally { $zip.Dispose() }
$name = $manifest.Package.Identity.Name

$installed = Get-AppxPackage -Name $name
if ($installed) {
  Remove-AppxPackage -Package $installed.PackageFullName
  Write-Host ('Removed ' + $installed.PackageFullName + ' and its practice data.')
} else {
  Write-Host 'The Band Coach test build is not installed.'
}

if (@(Get-Trusted).Count -eq 0) {
  Write-Host 'This PC does not trust the test certificate. Nothing else to do.'
  exit 0
}
Write-Host 'Windows will now ask "Do you want to allow this app to make changes to your device?"'
Write-Host 'Choose Yes, so this PC stops trusting the test certificate.'
$arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $MyInvocation.MyCommand.Path + '" -MachinePart'
try {
  $elevated = Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -Verb RunAs -Wait -PassThru -WindowStyle Hidden
} catch {
  Write-Host 'You chose No on the Windows prompt, so the test certificate is still trusted. Run this again and choose Yes to remove it.'
  exit 4
}
if ($elevated.ExitCode -ne 0 -or @(Get-Trusted).Count -ne 0) {
  Write-Host 'The certificate could not be removed. Run this again.'
  exit 4
}
Write-Host 'This PC no longer trusts the test certificate. You can delete this folder.'
exit 0
