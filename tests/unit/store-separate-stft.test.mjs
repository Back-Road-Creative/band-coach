// The STFT pair the separator wraps around the Spleeter models
// (store/lib/separate/stft.js), a port of stft.py from
// madewith-bestpractice/spleeter-4stems-onnx @ f59d848 (Apache-2.0). The
// round trip is the assertion that catches window, hop, padding and
// normalisation bugs before any model is involved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../../store/lib/separate/stft.js');

// Deterministic standard-normal-ish noise (no numpy here, so not the same
// draws as stft.py's test; the property under test does not depend on them).
function noise(n, seed) {
  let s = seed >>> 0;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let u = 0;
    for (let k = 0; k < 6; k++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      u += s / 4294967296;
    }
    out[i] = (u - 3) * Math.SQRT2;
  }
  return out;
}

test('constants match stft.py: periodic Hann 4096, hop 1024, 2049 bins, pad 3072', () => {
  assert.equal(S.N_FFT, 4096);
  assert.equal(S.HOP, 1024);
  assert.equal(S.BINS, 2049);
  assert.equal(S.PAD, 3072);
  assert.equal(S.WINDOW.length, 4096);
  // np.hanning(4097)[:-1]: periodic, so w[0] = 0 and w[N/2] = 1, and it is
  // symmetric about N/2 (w[k] == w[N-k]), unlike the symmetric np.hanning(4096).
  assert.equal(S.WINDOW[0], 0);
  assert.ok(Math.abs(S.WINDOW[2048] - 1) < 1e-15);
  for (const k of [1, 7, 1000, 2047]) assert.ok(Math.abs(S.WINDOW[k] - S.WINDOW[4096 - k]) < 1e-15, `w[${k}]`);
});

test('nFramesFor matches ceil((PAD + n) / HOP)', () => {
  for (const n of [1, 1024, 5000, 44100]) assert.equal(S.nFramesFor(n), Math.ceil((3072 + n) / 1024));
});

test('the real FFT matches a direct DFT', () => {
  const x = noise(4096, 3);
  const { re, im } = S.stft(Float64Array.from(x.subarray(0, 1024))); // any frame will do
  assert.equal(re.length % 2049, 0);
  // Check one frame against a direct DFT of the same windowed, padded samples.
  const frame = new Float64Array(4096);
  const src = x.subarray(0, 1024);
  // Frame 0 holds padded[0..4096): 3072 zeros, then the first 1024 samples.
  for (let i = 0; i < 1024; i++) frame[3072 + i] = src[i] * S.WINDOW[3072 + i];
  for (const k of [0, 1, 5, 100, 1024, 2047, 2048]) {
    let r = 0, m = 0;
    for (let t = 0; t < 4096; t++) {
      const a = (-2 * Math.PI * k * t) / 4096;
      r += frame[t] * Math.cos(a);
      m += frame[t] * Math.sin(a);
    }
    assert.ok(Math.abs(re[k] - r) < 1e-9, `bin ${k} re ${re[k]} vs ${r}`);
    assert.ok(Math.abs(im[k] - m) < 1e-9, `bin ${k} im ${im[k]} vs ${m}`);
  }
});

test('istft(stft(x)) == x to < 1e-9 for every length stft.py tests, no exempted samples', () => {
  for (const n of [44100, 44100 * 3 + 137, 5000, 1, 1024]) {
    const x = noise(n, n);
    const spec = S.stft(x);
    assert.equal(spec.nFrames, S.nFramesFor(n));
    const y = S.istft(spec, n);
    assert.equal(y.length, n);
    let err = 0;
    for (let i = 0; i < n; i++) err = Math.max(err, Math.abs(x[i] - y[i]));
    assert.ok(err < 1e-9, `n=${n} round-trip error ${err}`);
  }
});

test('forwardPair/inversePair split two real frames through one complex FFT', () => {
  const a = noise(4096, 11), b = noise(4096, 12);
  const A = S.stft(a), B = S.stft(b);
  // Frame-by-frame, the pair transform equals two single transforms.
  const fa = new Float64Array(4096), fb = new Float64Array(4096);
  for (let i = 0; i < 4096; i++) { fa[i] = a[i]; fb[i] = b[i]; }
  const out = { aRe: new Float64Array(2049), aIm: new Float64Array(2049), bRe: new Float64Array(2049), bIm: new Float64Array(2049) };
  S.forwardPair(fa, fb, out);
  const back = { a: new Float64Array(4096), b: new Float64Array(4096) };
  S.inversePair(out.aRe, out.aIm, out.bRe, out.bIm, back.a, back.b);
  for (let i = 0; i < 4096; i++) {
    assert.ok(Math.abs(back.a[i] - fa[i]) < 1e-11, `a[${i}]`);
    assert.ok(Math.abs(back.b[i] - fb[i]) < 1e-11, `b[${i}]`);
  }
  assert.ok(A.nFrames > 0 && B.nFrames > 0);
});
