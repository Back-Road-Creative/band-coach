// The packaged app's --smoke-test now also separates a synthetic 5-second
// stereo signal through the real bridge, main-process gate and utility process
// with the real models (store-package.yml fetches them before packaging), and
// fails unless what is kept plus what is muted equals the input below -90 dB.
// The probe runs in the page, so it covers preload -> IPC -> worker -> back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const { SEPARATION_PROBE, separationPassed, smokeExitCode } = require('../../store/lib/smoke.js');
const mainJs = readFileSync(new URL('../../store/main.js', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../../.github/workflows/store-package.yml', import.meta.url), 'utf8');

// Changed after Gap 1 (2026-12-19): a passing launch also needs the 12-minute
// run (exit 8 otherwise, tests/unit/store-windows-runtime.test.mjs); `good`
// carries a passing one so these cases still test the 5 s check alone.
const good = { loaded: true, pageErrors: [], midi: 'ok, inputs 0', long: { ok: true, seconds: 80, samples: 31752000, expected: 31752000, peakMB: 2000 } };

test('a separation whose parts sum back to the input below -90 dB passes', () => {
  assert.equal(separationPassed({ ok: true, nullDb: -140.2, progress: 1 }), true);
  assert.equal(smokeExitCode({ ...good, separation: { ok: true, nullDb: -140.2, progress: 1 } }), 0);
});

test('no separation, a refused one, a poor null test or no progress fails with its own exit code', () => {
  for (const separation of [
    undefined,
    null,
    { ok: false, code: 'model-missing' },
    { ok: false, code: 'model-hash' },
    { ok: true, nullDb: -89.9, progress: 1 },
    { ok: true, nullDb: NaN, progress: 1 },
    { ok: true, nullDb: '-150', progress: 1 },
    { ok: true, nullDb: -150, progress: 0 },
    'probe failed: bandCoachSeparator is not defined',
  ]) {
    assert.equal(separationPassed(separation), false, JSON.stringify(separation));
    assert.equal(smokeExitCode({ ...good, separation }), 7, JSON.stringify(separation));
  }
});

test('the earlier failures still win over a separation failure', () => {
  assert.equal(smokeExitCode({ loaded: false, pageErrors: [] }), 4);
  assert.equal(smokeExitCode({ ...good, midi: 'no answer' }), 6);
});

// Runs the real probe text against a stand-in bridge.
async function probeWith(split) {
  let listener = null;
  const calls = [];
  const window = {
    bandCoachSeparator: {
      onProgress(fn) { listener = fn; return () => { listener = null; }; },
      cancel: async () => ({ ok: true }),
      async start(req) {
        calls.push(req);
        listener && listener({ done: 1, total: 1 });
        return split(req);
      },
    },
  };
  const result = await vm.runInNewContext(SEPARATION_PROBE, { window, Float32Array, Math, Date });
  return { result: JSON.parse(JSON.stringify(result)), calls };
}

test('the probe sends 5 s of 44.1 kHz stereo, mutes the drums, asks for the muted part, and measures the null test', async () => {
  const { result, calls } = await probeWith((req) => {
    const k = (a) => a.map((x) => x * 0.7), m = (a) => a.map((x) => x * 0.3);
    return { ok: true, left: k(req.left), right: k(req.right), muted: { left: m(req.left), right: m(req.right) } };
  });
  assert.equal(calls.length, 1);
  const [req] = calls;
  assert.deepEqual(Object.keys(req).sort(), ['left', 'mute', 'right', 'sampleRate', 'wantMuted']);
  assert.equal(req.left.length, 5 * 44100);
  assert.equal(req.sampleRate, 44100);
  assert.deepEqual([...req.mute], ['drums']);
  assert.equal(req.wantMuted, true);
  assert.ok(req.left.some((x) => x !== 0) && req.right.some((x) => x !== 0));
  assert.equal(result.ok, true);
  assert.ok(result.nullDb < -90, String(result.nullDb));
  assert.equal(result.progress, 1);
  assert.equal(separationPassed(result), true);
});

test('the probe reports a split that does not add up, and a refusal, as failures', async () => {
  const lossy = await probeWith((req) => ({ ok: true, left: req.left.map((x) => x * 0.5), right: req.right, muted: { left: req.left.map(() => 0), right: req.right.map(() => 0) } }));
  assert.ok(lossy.result.nullDb > -90);
  assert.equal(separationPassed(lossy.result), false);
  const refused = await probeWith(() => ({ ok: false, code: 'model-missing' }));
  assert.deepEqual(refused.result, { ok: false, code: 'model-missing' });
});

test('main.js runs the separation probe in the page during the smoke check and waits for it', () => {
  assert.match(mainJs, /executeJavaScript\(SEPARATION_PROBE/);
  assert.match(mainJs, /state\.separation\s*=/);
});

test('store-package fetches the models before packaging and gives the launch check time to separate', () => {
  const fetch = workflow.indexOf('node scripts/fetch-models.mjs');
  assert.ok(fetch !== -1, 'the package job must fetch the models');
  assert.ok(fetch < workflow.indexOf('npm run dist:appx\n'), 'before the PR packaging step');
  assert.ok(fetch < workflow.indexOf('npm run dist:appx:submission'), 'before the submission packaging step');
  const wait = Number(workflow.match(/WaitForExit\((\d+)\)/)[1]);
  assert.ok(wait >= 180000, `WaitForExit(${wait}) is too short for a CPU separation`);
});
