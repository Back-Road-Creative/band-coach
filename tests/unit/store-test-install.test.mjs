// The one-zip Windows test install (store/test-install/, built by
// store/scripts/build-test-zip.ps1 in the store-package workflow).
//
// Before it, trying the Windows app by hand needed a clone of the repository, an
// elevated PowerShell, the Windows SDK's signtool and Developer Mode
// (store/scripts/install-local.ps1). The zip needs none of them: the package is
// signed on the CI runner with a throwaway certificate, and the person
// double-clicks a .cmd. These tests pin the contract from Linux, where none of it
// can run; the workflow itself installs from the zip on the Windows runner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { applyTestIdentity, TEST_IDENTITY } from '../../store/scripts/apply-identity.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const dir = '../../store/test-install/';
const installCmd = read(dir + 'Install Band Coach test.cmd');
const removeCmd = read(dir + 'Remove Band Coach test.cmd');
const runCmd = read(dir + 'Run Band Coach without installing.cmd');
const install = read(dir + 'package/install.ps1');
const remove = read(dir + 'package/remove.ps1');
const readmeTxt = read(dir + 'README.txt');
const build = read('../../store/scripts/build-test-zip.ps1');
const wack = read('../../store/scripts/run-wack.ps1');
const workflow = read('../../.github/workflows/store-package.yml');
const storeReadme = read('../../store/README.md');

// Windows PowerShell 5.1 (what every Windows PC has) reads a script with no
// byte-order mark as ANSI, and cmd.exe reads its own code page: anything outside
// ASCII can turn into mojibake or a parse error on the person's machine.
test('everything the person runs is plain ASCII with Windows line endings where cmd needs them', () => {
  for (const [name, text] of Object.entries({ installCmd, removeCmd, runCmd, install, remove, readmeTxt })) {
    assert.doesNotMatch(text, /[^\x00-\x7F]/, `${name} has a non-ASCII character`);
  }
  for (const [name, text] of Object.entries({ installCmd, removeCmd, runCmd, readmeTxt })) {
    assert.ok(text.includes('\r\n') && !/[^\r]\n/.test(text), `${name} must use CRLF line endings (cmd.exe and Notepad)`);
  }
});

test('the .cmd files start Windows PowerShell (never pwsh), bypass the script policy for this one run, and keep the window open', () => {
  for (const [cmd, script] of [[installCmd, 'install.ps1'], [removeCmd, 'remove.ps1']]) {
    assert.match(cmd, new RegExp(`powershell\\.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0package\\\\${script.replace('.', '\\.')}"`));
    assert.doesNotMatch(cmd, /pwsh/i, 'PowerShell 7 is not installed on an ordinary PC');
    assert.match(cmd, /if not defined BC_TEST_NO_PAUSE pause/, 'a double-clicked window must stay open; the CI run sets BC_TEST_NO_PAUSE');
    assert.match(cmd, /exit \/b %RC%/);
    // Started from a PowerShell 7 window, Windows PowerShell inherits PSModulePath and cannot load
    // its own Microsoft.PowerShell.Security (seen on the runner, 2026-12-28): unset it first.
    assert.ok(cmd.indexOf('set "PSModulePath="') > 0 && cmd.indexOf('set "PSModulePath="') < cmd.indexOf('powershell.exe -NoProfile'));
    // Double-clicked inside the zip, Windows extracts the .cmd alone: say so.
    assert.match(cmd, new RegExp(`if not exist "%~dp0package\\\\${script.replace('.', '\\.')}"`));
    assert.match(cmd, /Extract/i);
  }
});

test('installing needs no Windows SDK and no clone, and turns on sideloading itself', () => {
  for (const banned of [/signtool/i, /New-SelfSignedCertificate/, /Windows Kits/, /\bgit\b/, /\bnpm\b/]) {
    assert.doesNotMatch(install, banned, `install.ps1 must not need ${banned}`);
  }
  assert.match(install, /Add-AppxPackage/);
  assert.match(install, /Cert:\\LocalMachine\\TrustedPeople/);
});

test('install.ps1 runs on Windows PowerShell 5.1: none of PowerShell 7\'s syntax', () => {
  for (const s of [install, remove]) {
    const code = s.split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join('\n');
    assert.doesNotMatch(code, /\?\?|\?\.|\s&&\s|\s\|\|\s/, 'null-coalescing, null-conditional and pipeline chains are PowerShell 7 only');
    assert.doesNotMatch(code, /\?\s*[^:\n]+\s:\s/, 'the ternary operator is PowerShell 7 only');
    assert.doesNotMatch(code, /Get-Error|-Parallel|ConvertFrom-Json -AsHashtable/);
    // Under Set-StrictMode, 5.1 has no .Count on the single object a function's one-item array
    // unrolls to (the runner's first Remove failed on it, 2026-12-28): wrap the call in @( ).
    assert.doesNotMatch(code, /(?<!@)\((Get|Test)-[A-Za-z]+\)\.Count/);
  }
});

test('one elevation prompt, for the machine-wide part only; the package is added as the person, not as the administrator', () => {
  assert.match(install, /Start-Process[^\n]*-Verb RunAs/);
  assert.equal((install.match(/-Verb RunAs/g) || []).length, 1, 'exactly one place asks for elevation');
  assert.match(install, /\[switch\]\$MachinePart/);
  // The elevated half imports the certificate and allows sideloading, then stops:
  // on a PC where the UAC prompt takes another account's password, Add-AppxPackage
  // run elevated would install the app for that other account.
  const machine = install.slice(install.indexOf('if ($MachinePart)'), install.indexOf('# --- the person\'s own half'));
  assert.match(machine, /Import-Certificate/);
  assert.match(machine, /AllowAllTrustedApps/);
  assert.doesNotMatch(machine, /Add-AppxPackage/);
  // A refused prompt is said plainly, and nothing was changed.
  assert.match(install, /chose No/i);
});

test('install.ps1 reads the package name from the manifest and checks the package against the shipped certificate', () => {
  assert.match(install, /GetEntry\('AppxManifest\.xml'\)/);
  assert.match(install, /\$manifest\.Package\.Identity/);
  assert.doesNotMatch(install, new RegExp(TEST_IDENTITY.identityName.replace('.', '\\.')), 'a hard-coded name would drift from the manifest');
  assert.match(install, /Get-AuthenticodeSignature/);
  assert.match(install, /Thumbprint/);
});

test('install.ps1 says what happened in plain words, keeps a log, and points at the no-install fallback when it fails', () => {
  assert.match(install, /install-log\.txt/);
  assert.match(install, /Run Band Coach without installing\.cmd/);
  assert.match(install, /Start menu/);
  for (const code of ['0x800B0109', '0x80073CFF']) assert.ok(install.includes(code), `a plain-words line for ${code}`);
  assert.match(install, /\$ErrorActionPreference = 'Stop'/);
});

test('remove.ps1 uninstalls the package and removes exactly the shipped certificate', () => {
  assert.match(remove, /Remove-AppxPackage/);
  assert.match(remove, /\$manifest\.Package\.Identity/);
  assert.match(remove, /Cert:\\LocalMachine\\TrustedPeople/);
  assert.match(remove, /Thumbprint/);
  assert.doesNotMatch(remove, /Subject -like|-match 'CN=/, 'remove by the shipped certificate\'s thumbprint, never by a name pattern');
  assert.match(remove, /-Verb RunAs/);
});

// The install may have to allow apps from outside the Store. That is a security setting of the
// person's PC, so what it was is noted when it is changed and put back by the remove.
test('a sideloading setting the install changed is put back by the remove, and only then', () => {
  assert.match(install, /sideloading-was\.txt/);
  assert.match(remove, /sideloading-was\.txt/);
  assert.match(remove, /'AllowAllTrustedApps'/);
  assert.match(remove, /if \(Test-Path \$was\)/, 'untouched unless the install noted a change');
  const s = step(/^name: test install from the zip/);
  assert.match(s, /AllowAllTrustedApps' -Value 0/, 'the runner starts with it off');
  assert.match(s, /sideloading setting was not put back/);
});

test('the no-install fallback starts the unpacked app beside it', () => {
  assert.match(runCmd, /start "" "%~dp0app\\/);
  assert.match(runCmd, /if not exist "%~dp0app\\/);
  assert.match(runCmd, /Extract/i);
});

test('README.txt: which to try first, what each prompt means, how to remove it, and that it is a test build', () => {
  for (const need of ['Install Band Coach test.cmd', 'Run Band Coach without installing.cmd', 'Remove Band Coach test.cmd', 'Extract', 'Windows protected your PC', 'Yes', 'test build', 'install-log.txt']) {
    assert.ok(readmeTxt.includes(need), `README.txt should mention "${need}"`);
  }
  assert.ok(readmeTxt.indexOf('Install Band Coach test.cmd') < readmeTxt.indexOf('Run Band Coach without installing.cmd'), 'the install comes first');
  assert.ok(readmeTxt.split(/\r\n/).every((l) => l.length <= 80), 'Notepad without word wrap: keep lines to 80 characters');
});

test('the test package has its own identity, so it never replaces or removes the Store app', () => {
  const env = { BC_IDENTITY_NAME: 'Real.Name', BC_PUBLISHER: 'CN=REAL', BC_PUBLISHER_DISPLAY_NAME: 'Real Publisher' };
  const { config } = applyTestIdentity(env, { rootVersion: '1.2.3' });
  assert.equal(config.appx.identityName, TEST_IDENTITY.identityName);
  assert.equal(config.appx.publisher, TEST_IDENTITY.publisher);
  assert.notEqual(config.appx.identityName, 'Real.Name');
  assert.notEqual(config.appx.identityName, 'PLACEHOLDER.BandCoach');
  assert.match(config.appx.displayName, /test/i, 'the Start menu entry says it is a test');
  assert.match(config.productName, /test/i);
  assert.equal(config.directories.output, 'release-test', 'never written into release/, where the submission .appx is');
  assert.equal(config.extraMetadata.version, '1.2.3.0');
  assert.ok(config.win.target.includes('appx'));
  assert.match(config.appx.identityName, /^[A-Za-z0-9.-]{3,50}$/);
});

test('build-test-zip.ps1 signs with a throwaway certificate of run-wack\'s shape, named for the manifest publisher, and keeps no private key', () => {
  for (const marker of ["-TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')", 'sign /fd SHA256 /sha1']) {
    assert.ok(wack.includes(marker), `run-wack.ps1 no longer carries ${marker}; update both scripts together`);
    assert.ok(build.includes(marker), `build-test-zip.ps1 is missing ${marker}`);
  }
  assert.match(build, /-Subject \$publisher/);
  assert.match(build, /\$manifest\.Package\.Identity/);
  assert.match(build, /Export-Certificate/);
  assert.doesNotMatch(build, /Export-PfxCertificate/, 'the private key never leaves the runner');
  assert.match(build, /Remove-Item[^\n]*Cert:\\CurrentUser\\My/, 'the private key is deleted once the package is signed');
  // The runner must not trust the certificate at build time: the install proof
  // has to show that the zip's own script is what makes Windows accept it.
  assert.doesNotMatch(build, /Import-Certificate/);
  assert.match(build, /band-coach-windows-test\.zip/);
  assert.match(build, /\$ErrorActionPreference = 'Stop'/);
});

// --- the workflow ---
const body = workflow.slice(workflow.indexOf('\n  package:'));
const steps = body.split(/^      - /m).slice(1);
const step = (re) => steps.find((s) => re.test(s.split('\n')[0]));
const at = (re) => steps.findIndex((s) => re.test(s.split('\n')[0]));
const OFF_TAG = /^\s+if: github\.event_name != 'push'/m;

test('the workflow has a test_build input', () => {
  const on = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'));
  assert.match(on, /test_build:\s*\n(\s+.*\n)*?\s+type: boolean/);
});

test('the test zip is built after the submission .appx is uploaded, and never on a tag', () => {
  const upload = at(/^name: upload appx artifact/);
  assert.ok(upload >= 0);
  const mine = steps.map((s, i) => [s, i]).filter(([s]) => /test zip|test build|test page|test package|test install/i.test(s.split('\n')[0]));
  assert.ok(mine.length >= 5, 'the test-zip steps');
  for (const [s, i] of mine) {
    assert.ok(i > upload, `"${s.split('\n')[0]}" must come after the submission upload`);
    assert.match(s, OFF_TAG, `"${s.split('\n')[0]}" must not run on a tag`);
  }
});

test('the submission upload is unchanged: the unsigned .appx from release/', () => {
  const s = step(/^name: upload appx artifact/).split('\n\n')[0];
  assert.match(s, /name: band-coach-appx\n\s+path: store\/release\/\*\.appx/);
  assert.doesNotMatch(s, /release-test/);
});

test('the Store package is checked for the test-only screens before it is uploaded', () => {
  const check = at(/^name: the Store package must not carry the test-only screens/);
  assert.ok(check >= 0 && check < at(/^name: upload appx artifact/));
  const s = steps[check];
  assert.doesNotMatch(s, /^\s+if:/m, 'runs on every event, tags included');
  assert.match(s, /assert-no-test-screens\.mjs/);
  assert.match(s, /app\.asar/);
});

test('the install is proven on the runner from the zip, through the .cmd, with no signtool on PATH', () => {
  const s = step(/^name: test install from the zip/);
  assert.ok(s, 'a step named "test install from the zip ..."');
  assert.match(s, /Expand-Archive|7z x/);
  assert.match(s, /BC_TEST_NO_PAUSE/);
  assert.match(s, /Install Band Coach test\.cmd/);
  assert.match(s, /Remove Band Coach test\.cmd/);
  assert.match(s, /Get-Command signtool/);
  assert.match(s, /\$env:PATH =/);
  assert.match(s, /Get-AppxPackage/);
  assert.match(s, /shell: powershell\n/, 'Windows PowerShell 5.1, the one a PC has');
});

test('the test build carries the real test song: a manual run without it fails, and the packaged app loads it', () => {
  const page = step(/^name: build the test page/), pack = step(/^name: package the test build/);
  assert.match(page, /node build\/build\.mjs --test-app/);
  assert.doesNotMatch(page, /grep/, 'no fall back to a page without the song');
  assert.match(pack, /app\/test-song\/song\.json/);
  assert.match(pack, /GITHUB_EVENT_NAME" = workflow_dispatch[\s\S]*exit 1/);
  const load = at(/^name: load the test song in the packaged test build/);
  assert.ok(load > at(/^name: package the test build/) && load < at(/^name: upload the test zip/), 'before anything is handed over');
  assert.match(steps[load], /check-test-song\.mjs/);
});

test('the zip is uploaded as one file under its own name, and the run summary gives the link', () => {
  const s = step(/^name: upload the test zip/);
  assert.match(s, /archive: false/);
  assert.match(s, /path: store\/band-coach-windows-test\.zip/);
  assert.match(s, /id: testzip/);
  const sum = step(/^name: test zip summary/);
  assert.match(sum, /steps\.testzip\.outputs\.artifact-url/);
  assert.match(sum, /GITHUB_STEP_SUMMARY/);
  assert.match(sum, /band-coach-windows-test\.zip/);
});

test('store/README.md makes the zip the way to try the app, and keeps install-local.ps1 as the developer route', () => {
  assert.match(storeReadme, /band-coach-windows-test\.zip/);
  assert.ok(storeReadme.indexOf('band-coach-windows-test.zip') < storeReadme.indexOf('install-local.ps1'), 'the zip comes first');
  assert.match(storeReadme, /developer route/i);
  assert.ok(existsSync(new URL('../../store/scripts/assert-no-test-screens.mjs', import.meta.url)));
});
