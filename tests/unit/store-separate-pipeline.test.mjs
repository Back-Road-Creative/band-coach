// store/lib/separate/pipeline.js: Spleeter's 4-stem ratio-mask pipeline, run
// split by split (512 STFT frames at a time) so a long song never holds its
// whole complex spectrogram. A fake runModel stands in for onnxruntime here;
// tests/unit/store-separator-worker.test.mjs runs the real runtime on a tiny
// model, and the store-package workflow runs the real Spleeter models.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { separate, STEMS, T, F, EPS } = require('../../store/lib/separate/pipeline.js');
const S = require('../../store/lib/separate/stft.js');

function signal(n, seed) {
  let s = seed >>> 0;
  const left = new Float32Array(n), right = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const r = s / 4294967296 - 0.5;
    left[i] = 0.4 * Math.sin(i * 0.031) + 0.2 * r;
    right[i] = 0.3 * Math.sin(i * 0.017 + 1) - 0.25 * r;
  }
  return { left, right };
}

// Each stem's "estimate" is the input magnitude shaped by its own spectral
// curve, so the masks differ by bin and stem, and depend only on the frame
// itself (which makes a whole-signal reference possible).
const GAIN = {
  drums: (k) => 1 + Math.cos(k / 37),
  bass: (k) => 2 / (1 + k / 20),
  vocals: (k) => 1 + Math.sin(k / 90) ** 2,
  other: (k) => 0.5 + k / 1024,
};
function fakeModel(calls) {
  return async (stem, data, dims) => {
    calls.push({ stem, dims: [...dims], length: data.length });
    const y = new Float32Array(data.length);
    for (let i = 0; i < data.length; i++) y[i] = data[i] * GAIN[stem](i % F);
    return y;
  };
}

function residualDb(a, b, ref) {
  let num = 0, den = 0;
  for (let i = 0; i < ref.length; i++) {
    const d = a[i] + (b ? b[i] : 0) - ref[i];
    num += d * d;
    den += ref[i] * ref[i];
  }
  return 10 * Math.log10(num / den + 1e-30);
}

test('exports the Spleeter constants', () => {
  assert.deepEqual([...STEMS].sort(), ['bass', 'drums', 'other', 'vocals']);
  assert.equal(T, 512);
  assert.equal(F, 1024);
  assert.equal(EPS, 1e-10);
});

for (const mute of [['drums'], ['bass', 'vocals'], ['drums', 'bass', 'other']]) {
  test(`kept + muted == input below -100 dB (mute ${mute.join('+')})`, async () => {
    const { left, right } = signal(44100 * 2 + 333, 5);
    const out = await separate({ left, right, mute, wantMuted: true, runModel: fakeModel([]) });
    assert.ok(out.left instanceof Float32Array && out.right instanceof Float32Array);
    assert.equal(out.left.length, left.length);
    assert.ok(out.muted && out.muted.left instanceof Float32Array);
    const l = residualDb(out.left, out.muted.left, left);
    const r = residualDb(out.right, out.muted.right, right);
    assert.ok(l < -100 && r < -100, `residual L ${l} dB, R ${r} dB`);
    // And it really separated something: neither part is the whole mix.
    assert.ok(residualDb(out.left, null, left) > -40, 'kept is not just the input');
  });
}

// Whole-signal reference: stft.js over the full track, masks from the same
// formula, average band extension, istft.js. The streamed result must match.
function reference(x, mute) {
  const spec = S.stft(Float64Array.from(x));
  const kept = { nFrames: spec.nFrames, re: new Float64Array(spec.re.length), im: new Float64Array(spec.im.length) };
  for (let f = 0; f < spec.nFrames; f++) {
    const base = f * S.BINS;
    const m = new Float64Array(S.BINS);
    let mean = 0;
    for (let k = 0; k < F; k++) {
      const mag = Math.fround(Math.hypot(spec.re[base + k], spec.im[base + k]));
      let total = EPS, muted = 0;
      const p = {};
      for (const s of STEMS) { const e = Math.fround(mag * Math.fround(GAIN[s](k))); p[s] = e * e; total += p[s]; }
      for (const s of mute) muted += (p[s] + EPS / 4) / total;
      m[k] = 1 - muted;
      mean += muted;
    }
    mean /= F;
    for (let k = F; k < S.BINS; k++) m[k] = 1 - mean;
    for (let k = 0; k < S.BINS; k++) { kept.re[base + k] = spec.re[base + k] * m[k]; kept.im[base + k] = spec.im[base + k] * m[k]; }
  }
  return S.istft(kept, x.length);
}

test('streaming split by split gives the same result as the whole-signal transform', async () => {
  const n = 2 * T * S.HOP + 4321; // three splits
  const { left, right } = signal(n, 9);
  const out = await separate({ left, right, mute: ['drums'], wantMuted: false, runModel: fakeModel([]) });
  assert.equal(out.muted, null);
  const ref = reference(left, ['drums']);
  let err = 0;
  for (let i = 0; i < n; i++) err = Math.max(err, Math.abs(out.left[i] - ref[i]));
  assert.ok(err < 1e-5, `max difference ${err}`);
});

const splitCases = [
  ['one sample', 1],
  ['511 * 1024 samples', 511 * 1024],
  ['exactly one split', T * S.HOP - S.PAD],
  ['one sample past one split', T * S.HOP - S.PAD + 1],
  ['several splits', 3 * T * S.HOP + 777],
];
for (const [name, n] of splitCases) {
  test(`split boundaries: ${name}`, async () => {
    const { left, right } = signal(n, n);
    const calls = [];
    const progress = [];
    const out = await separate({
      left, right, mute: ['vocals'], wantMuted: true, runModel: fakeModel(calls), onProgress: (p) => progress.push(p),
    });
    const splits = Math.ceil(S.nFramesFor(n) / T);
    assert.equal(calls.length, splits * 4, 'four model calls per split');
    for (const c of calls) {
      assert.deepEqual(c.dims, [2, 1, T, F]);
      assert.equal(c.length, 2 * T * F);
    }
    assert.deepEqual(new Set(calls.map((c) => c.stem)), new Set(STEMS));
    assert.deepEqual(progress, Array.from({ length: splits }, (_, i) => ({ done: i + 1, total: splits })));
    assert.equal(out.left.length, n);
    assert.equal(out.muted.right.length, n);
    const l = residualDb(out.left, out.muted.left, left);
    assert.ok(l < -100, `residual ${l} dB`);
  });
}

test('cancel between splits stops early with code "cancelled"', async () => {
  const n = 3 * T * S.HOP; // four splits
  const { left, right } = signal(n, 2);
  const calls = [];
  let cancelled = false;
  await assert.rejects(
    separate({
      left, right, mute: ['drums'], wantMuted: false, runModel: fakeModel(calls),
      onProgress: () => { cancelled = true; },
      isCancelled: () => cancelled,
    }),
    (err) => err.code === 'cancelled',
  );
  assert.equal(calls.length, 4, 'only the first split ran');
});

test('a model answer of the wrong size is an error, not silent garbage', async () => {
  const { left, right } = signal(5000, 1);
  await assert.rejects(
    separate({ left, right, mute: ['drums'], wantMuted: false, runModel: async () => new Float32Array(10) }),
    /model/,
  );
});

test('an unknown stem name is refused', async () => {
  const { left, right } = signal(100, 1);
  await assert.rejects(separate({ left, right, mute: ['piano'], wantMuted: false, runModel: fakeModel([]) }), /stem/);
});
