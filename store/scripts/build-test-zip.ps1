# Builds band-coach-windows-test.zip on the store-package Windows runner: the
# one file a person needs to try the Windows app on their own PC, with nothing
# installed first (store/README.md, "Trying the Windows app on your own PC").
#
#   <zip>/Install Band Coach test.cmd            double-click: trust + install
#   <zip>/Remove Band Coach test.cmd             uninstall + stop trusting
#   <zip>/Run Band Coach without installing.cmd  the fallback
#   <zip>/README.txt
#   <zip>/package/  the signed TEST .appx, its certificate's public .cer, the two scripts
#   <zip>/app/      the unpacked app (electron-builder's win-unpacked)
#
# Windows installs only a signed package. scripts/run-wack.ps1 and
# scripts/install-local.ps1 sign on the machine that installs; here the signing
# happens once, on the runner, so the person's PC needs no signtool: a throwaway
# self-signed certificate whose subject is the TEST package's own Publisher (read
# out of the .appx, so it cannot drift), exported as a public .cer for the zip.
# Its private key is deleted as soon as the package is signed and is never
# exported, so nothing else can ever be signed with a certificate the person's
# PC trusts. The certificate is NOT trusted on this runner here: the workflow's
# next step installs from the zip, which proves the zip's own script does that.
#
# -Appx is the TEST package (store/release-test, its own identity; see
# TEST_IDENTITY in scripts/apply-identity.mjs), never the Store submission.
#
# Usage: pwsh -File store/scripts/build-test-zip.ps1 -Appx <test.appx> -Unpacked <win-unpacked dir> -Out <band-coach-windows-test.zip>

[CmdletBinding()]
param(
  [Parameter(Mandatory)] [string]$Appx,
  [Parameter(Mandatory)] [string]$Unpacked,
  [string]$Out = 'band-coach-windows-test.zip'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ((Split-Path $Out -Leaf) -ne 'band-coach-windows-test.zip') { throw 'the zip is named band-coach-windows-test.zip (the README, the workflow summary and the docs say so)' }
$Appx = (Resolve-Path $Appx).Path
$Unpacked = (Resolve-Path $Unpacked).Path
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$kit = Join-Path (Split-Path -Parent $here) 'test-install'

$kits = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10'
$signtool = Get-ChildItem (Join-Path $kits 'bin') -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -match '\\x64\\' } | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $signtool) { throw "signtool.exe not found under $kits\bin" }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($Appx)
try {
  $entry = $zip.GetEntry('AppxManifest.xml')
  if (-not $entry) { throw "no AppxManifest.xml in $Appx" }
  $reader = New-Object System.IO.StreamReader($entry.Open())
  try { [xml]$manifest = $reader.ReadToEnd() } finally { $reader.Dispose() }
} finally { $zip.Dispose() }
$identity = $manifest.Package.Identity
$publisher = $identity.Publisher
if (-not $publisher -or -not $identity.Name) { throw "the manifest in $Appx has no Identity/@Publisher or @Name" }
Write-Host "Test package: $($identity.Name)  Publisher: $publisher  Version: $($identity.Version)"

$stage = Join-Path ([System.IO.Path]::GetTempPath()) ("bc-test-zip-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path (Join-Path $stage 'package') -Force | Out-Null
Copy-Item (Join-Path $kit '*.cmd') $stage
Copy-Item (Join-Path $kit 'README.txt') $stage
Copy-Item (Join-Path $kit 'package\*.ps1') (Join-Path $stage 'package')
$signed = Join-Path $stage 'package\Band-Coach-Test.appx'
Copy-Item $Appx $signed
Copy-Item $Unpacked (Join-Path $stage 'app') -Recurse
$exe = @(Get-ChildItem (Join-Path $stage 'app') -Filter '*.exe' | Where-Object { $_.Name -eq 'Band Coach Test.exe' })
if ($exe.Count -ne 1) { throw 'the unpacked app has no "Band Coach Test.exe" (the name "Run Band Coach without installing.cmd" starts)' }

# Code-signing EKU (1.3.6.1.5.5.7.3.3), not a CA (empty basic constraints):
# what MSIX packaging accepts for a sideload signature -- same as run-wack.ps1.
$cert = New-SelfSignedCertificate -Type Custom -Subject $publisher -KeyUsage DigitalSignature `
  -FriendlyName 'Band Coach test build throwaway' -CertStoreLocation 'Cert:\CurrentUser\My' `
  -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
try {
  Export-Certificate -Cert $cert -FilePath (Join-Path $stage 'package\Band-Coach-Test.cer') | Out-Null
  & $signtool.FullName sign /fd SHA256 /sha1 $cert.Thumbprint /s My $signed
  if ($LASTEXITCODE -ne 0) { throw "signtool failed ($LASTEXITCODE)" }
} finally {
  # The private key goes with it: after this line nothing can be signed with it.
  Remove-Item -Path ("Cert:\CurrentUser\My\" + $cert.Thumbprint) -DeleteKey -Force
}
$signer = (Get-AuthenticodeSignature -FilePath $signed).SignerCertificate
if (-not $signer -or $signer.Thumbprint -ne $cert.Thumbprint) { throw 'the signed test package does not carry the throwaway certificate' }
Write-Host "Signed with throwaway certificate $($cert.Thumbprint), valid until $($cert.NotAfter.ToString('yyyy-MM-dd'))"

if (-not [System.IO.Path]::IsPathRooted($Out)) { $Out = Join-Path (Get-Location) $Out }
if (Test-Path $Out) { Remove-Item $Out -Force }
# 7-Zip (on the runner image): Compress-Archive is slow at this size and stops at 2 GB.
Push-Location $stage
try {
  & 7z a -tzip -mx=3 -bso0 -bsp0 $Out '*'
  if ($LASTEXITCODE -ne 0) { throw "7z failed ($LASTEXITCODE)" }
} finally { Pop-Location }
Remove-Item $stage -Recurse -Force
$size = [math]::Round((Get-Item $Out).Length / 1MB)
Write-Host "Wrote $Out ($size MB)"
