// store/scripts/separation-known-answer.mjs: the separation quality gate with
// the REAL models (run by the separation-known-answer job in
// store-package.yml). It builds a mix from known parts (a JS port of the Gap 1
// spike's synthesizer), separates it with the engine, and fails unless the
// null test is below -90 dB, "minus drums" scores SDR >= 9 dB and the drums
// SDR >= 7 dB. Here the synthesizer, the metrics and the verdict are checked
// with a stand-in model; the real-model numbers only exist in CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { knownParts, sdr, verdict, measure, THRESHOLDS, SR } from '../../store/scripts/separation-known-answer.mjs';

test('thresholds are the ones the plan set from the spike', () => {
  assert.deepEqual(THRESHOLDS, { nullDbBelow: -90, minusDrumsSdrAtLeast: 9, drumsSdrAtLeast: 7 });
  assert.equal(SR, 44100);
});

test('the known parts are deterministic stereo tracks of the asked length', () => {
  const a = knownParts(6), b = knownParts(6);
  for (const part of ['drums', 'bass', 'keys']) {
    assert.equal(a[part].left.length, 6 * SR);
    assert.equal(a[part].right.length, 6 * SR);
    assert.deepEqual(a[part].left.slice(0, 5000), b[part].left.slice(0, 5000), `${part} is deterministic`);
    assert.ok(a[part].left.some((x) => x !== 0), `${part} is not silent`);
  }
});

test('the synthesizer follows the spike: kick on beats 1 and 3, panning as written', () => {
  const p = knownParts(4);
  // A kick starts at t=0 (beat 1): 0.9 * sin(...) * envelope, plus the first
  // hi-hat's noise on top. Nothing sounds on the off-beat before 0.3 s's
  // hi-hat except the kick's tail, which has decayed by then (tau 0.08 s).
  let peak = 0;
  for (let i = 0; i < 0.05 * SR; i++) peak = Math.max(peak, Math.abs(p.drums.left[i]));
  assert.ok(peak > 0.5 && peak < 2, `kick peak ${peak}`);
  assert.ok(Math.abs(p.drums.left[Math.floor(0.29 * SR)]) < 0.05, 'kick tail decayed before the next eighth');
  // Drums centred; bass pan -0.1 (left = 1.1 x, right = 0.9 x); keys pan 0.2.
  const i = Math.floor(0.3 * SR) + 17;
  assert.equal(p.drums.left[i], p.drums.right[i]);
  const k = 1000;
  assert.ok(Math.abs(p.bass.left[k] / p.bass.right[k] - 1.1 / 0.9) < 1e-9);
  assert.ok(Math.abs(p.keys.left[k] / p.keys.right[k] - 0.8 / 1.2) < 1e-9);
});

test('sdr is 10 log10(|ref|^2 / |ref - est|^2) over both channels', () => {
  const ref = { left: Float64Array.from([1, 0]), right: Float64Array.from([0, 1]) };
  const est = { left: Float32Array.from([0.9, 0]), right: Float32Array.from([0, 1]) };
  assert.ok(Math.abs(sdr(ref, est) - 10 * Math.log10(2 / (1 - Math.fround(0.9)) ** 2)) < 1e-9);
});

test('the verdict lists every failed threshold and passes the spike-like numbers', () => {
  assert.deepEqual(verdict({ null_test_db: -153, sdr_minus_drums_db: 10.3, sdr_drums_db: 8.0 }), []);
  const bad = verdict({ null_test_db: -80, sdr_minus_drums_db: 8.9, sdr_drums_db: 6.9 });
  assert.equal(bad.length, 3);
  assert.deepEqual(verdict({}).length, 3, 'missing numbers fail');
});

test('measure runs the engine on the known-parts mix and reports the spike\'s fields', async () => {
  const runModel = async (stem, x) => { const y = new Float32Array(x.length); const g = { drums: 2, bass: 1, vocals: 0.5, other: 1 }[stem]; for (let i = 0; i < x.length; i++) y[i] = x[i] * g; return y; };
  const r = await measure({ runModel, seconds: 8 });
  for (const key of ['seconds_of_audio', 'inference_s', 'total_s', 'null_test_db', 'sdr_drums_db', 'sdr_minus_drums_db', 'sdr_minus_drums_if_nothing_removed_db', 'drums_left_in_minus_drums_db']) {
    assert.equal(typeof r[key], 'number', key);
  }
  assert.equal(r.seconds_of_audio, 8);
  assert.ok(r.null_test_db < -90, `null ${r.null_test_db}`);
  // A model that knows nothing about drums does not pass the quality gate.
  assert.ok(verdict(r).length > 0);
});

// Values from tests/spike/separation_spike.py's known_parts(180) under numpy
// (bass left, keys right). Bass and keys have no noise, so the port must match
// them to float precision; the sample at 317522 (t = 7.2 s) is where Python's
// exact float floor division picks C2 and Math.floor(t / bar) would pick G1.
test('bass and keys match the Python spike synthesizer sample for sample', () => {
  const p = knownParts(180);
  const expected = [
    [317522, 0.053733012260714745, 0.07315262192000047],
    [1000000, -0.18162455117246765, 0.018205581194387723],
    [5000000, 0.0, 0.0372363782839972],
    [7900000, 0.20408460894109734, 0.010344081140220592],
  ];
  for (const [i, bass, keys] of expected) {
    assert.ok(Math.abs(p.bass.left[i] - bass) < 1e-12, `bass[${i}] ${p.bass.left[i]} vs ${bass}`);
    assert.ok(Math.abs(p.keys.right[i] - keys) < 1e-12, `keys[${i}] ${p.keys.right[i]} vs ${keys}`);
  }
});
