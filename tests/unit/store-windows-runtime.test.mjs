// The packaged Windows app's separator runtime (after Gap 1, 2026-12-19):
// - onnxruntime.dll and onnxruntime_binding.node import the Visual C++ runtime (MSVCP140*.dll,
//   VCRUNTIME140*.dll). Electron links its own runtime statically and ships none of these DLLs, so
//   on a PC without the VC++ redistributable the separator would fail to load. The package job copies
//   them app-local from the runner's Visual Studio redist folder and checks they are in the package.
// - DirectML.dll is delay-loaded by onnxruntime.dll (only for the DirectML provider) and
//   dxcompiler.dll is not imported at all; the app runs on the CPU, so both (~36 MB) stay out.
// - A 12-minute song (the longest the gate allows) goes through the packaged app on Windows, with
//   the peak memory of all its processes reported and held under a ceiling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const smoke = require('../../store/lib/smoke.js');
const builder = JSON.parse(readFileSync(new URL('../../store/electron-builder.json', import.meta.url), 'utf8'));
const workflow = readFileSync(new URL('../../.github/workflows/store-package.yml', import.meta.url), 'utf8');
const mainJs = readFileSync(new URL('../../store/main.js', import.meta.url), 'utf8');

const CRT = ['msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_atomic_wait.dll', 'vcruntime140.dll', 'vcruntime140_1.dll'];

test('the unused DirectML and dxcompiler DLLs are left out of the package', () => {
  for (const dll of ['DirectML.dll', 'dxcompiler.dll']) {
    assert.ok(builder.files.includes(`!node_modules/onnxruntime-node/bin/napi-v*/win32/x64/${dll}`), dll + ' excluded');
  }
});

test('the package job copies the Visual C++ runtime next to onnxruntime before packaging', () => {
  const copy = workflow.indexOf("-Filter 'Microsoft.VC*.CRT'");
  const pack = workflow.search(/npm run dist:appx/);
  assert.ok(copy > 0 && copy < pack, 'the copy step comes before packaging');
  for (const dll of CRT) assert.ok(workflow.toLowerCase().includes(dll), dll + ' copied');
  assert.match(workflow, /vswhere/, 'the redist folder is found with vswhere, not a guessed path');
});

test('after packaging the job checks the runtime is in the package and the unused DLLs are not', () => {
  const check = workflow.indexOf('win-unpacked/resources/app.asar.unpacked/node_modules/onnxruntime-node');
  const launch = workflow.indexOf('launch the packaged app');
  assert.ok(check > 0 && check < launch, 'the content check runs before the launch check');
});

const LONG_OK = { ok: true, seconds: 80, samples: 12 * 60 * 44100, expected: 12 * 60 * 44100, peakMB: 2500 };

test('a 12-minute separation that completes at full length under the memory ceiling passes', () => {
  assert.equal(smoke.longPassed(LONG_OK), true);
  assert.equal(smoke.longPassed({ ...LONG_OK, ok: false }), false);
  assert.equal(smoke.longPassed({ ...LONG_OK, samples: LONG_OK.expected - 1 }), false);
  assert.equal(smoke.longPassed({ ...LONG_OK, peakMB: smoke.LONG_PEAK_MB_CEILING + 1 }), false);
  assert.equal(smoke.longPassed({ ...LONG_OK, peakMB: undefined }), false, 'memory must be measured');
  assert.equal(smoke.longPassed(undefined), false);
});

test('the launch check fails with its own code when the 12-minute run fails', () => {
  const base = { loaded: true, pageErrors: [], midi: 'ok, inputs 0', separation: { ok: true, nullDb: -140, progress: 1 } };
  assert.equal(smoke.smokeExitCode({ ...base, long: LONG_OK }), 0);
  assert.equal(smoke.smokeExitCode({ ...base, long: { ...LONG_OK, ok: false } }), 8);
  assert.equal(smoke.smokeExitCode({ ...base, separation: null, long: LONG_OK }), 7, 'the 5 s check still wins');
});

test('the long probe sends 12 minutes of 44.1 kHz stereo and reports the length that came back', async () => {
  let req;
  const window = { bandCoachSeparator: {
    onProgress: () => () => {},
    start: async (r) => { req = r; return { ok: true, left: r.left, right: r.right, muted: null }; },
  } };
  const res = await new Function('window', 'return ' + smoke.LONG_PROBE)(window);
  assert.equal(req.sampleRate, 44100);
  assert.equal(req.left.length, 12 * 60 * 44100);
  assert.equal(req.right.length, req.left.length);
  assert.equal(req.wantMuted, false);
  assert.equal(res.ok, true);
  assert.equal(res.samples, req.left.length);
  assert.equal(res.expected, req.left.length);
});

test('main.js runs the long probe after the 5 s one, samples memory while it runs, and allows it time', () => {
  assert.match(mainJs, /LONG_PROBE/);
  assert.match(mainJs, /getAppMetrics\(\)/);
  assert.ok(mainJs.indexOf('SEPARATION_PROBE, true') < mainJs.indexOf('LONG_PROBE, true'), 'long runs after the 5 s check');
  const wait = Number((workflow.match(/WaitForExit\((\d+)\)/) || [])[1]);
  assert.ok(wait >= 480000, 'the workflow waits long enough: ' + wait);
});
