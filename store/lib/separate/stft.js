// STFT/iSTFT pair for the Spleeter separator. A JavaScript port of stft.py from
// madewith-bestpractice/spleeter-4stems-onnx at commit
// f59d8480fbf5e5bb20dece0cb1eab02adb725af2 (Copyright 2026 Brendan Fitzpatrick,
// Apache License 2.0; see store/NOTICE). Changes from the original: written in
// JavaScript with a hand-rolled radix-2 FFT in place of numpy's rfft/irfft, and
// two real frames go through one complex FFT (forwardPair/inversePair).
//
// The forward transform must produce the magnitudes Spleeter was trained on:
// periodic Hann, frame 4096, hop 1024. The start is padded by N_FFT - HOP so
// every real sample sits under a full four-window overlap, and the inverse is
// the least-squares weighted overlap-add
//
//     y[n] = SUM_k w[n-kH] x_k[n-kH]  /  SUM_k w[n-kH]^2
//
// which needs no normalisation constants. Pure: no Electron, no Node APIs.
'use strict';

const N_FFT = 4096;
const HOP = 1024;
const BINS = N_FFT / 2 + 1; // 2049
const PAD = N_FFT - HOP; // 3072

// Periodic Hann: np.hanning(N + 1)[:-1] = 0.5 - 0.5 cos(2 pi k / N).
const WINDOW = new Float64Array(N_FFT);
for (let k = 0; k < N_FFT; k++) WINDOW[k] = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / N_FFT);

// Radix-2 tables for the 4096-point complex FFT.
const LOG2N = 12;
const COS = new Float64Array(N_FFT / 2);
const SIN = new Float64Array(N_FFT / 2);
for (let k = 0; k < N_FFT / 2; k++) {
  COS[k] = Math.cos((2 * Math.PI * k) / N_FFT);
  SIN[k] = Math.sin((2 * Math.PI * k) / N_FFT);
}
const REV = new Uint16Array(N_FFT);
for (let i = 0; i < N_FFT; i++) {
  let r = 0;
  for (let b = 0; b < LOG2N; b++) r |= ((i >> b) & 1) << (LOG2N - 1 - b);
  REV[i] = r;
}

// In-place complex FFT of length 4096. sign -1: forward (e^{-i...}, numpy's
// convention); +1: inverse without the 1/N scale.
function fft(re, im, sign) {
  for (let i = 0; i < N_FFT; i++) {
    const j = REV[i];
    if (j > i) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let size = 2; size <= N_FFT; size <<= 1) {
    const half = size >> 1;
    const step = N_FFT / size;
    for (let start = 0; start < N_FFT; start += size) {
      for (let k = 0; k < half; k++) {
        const wr = COS[k * step];
        const wi = sign * SIN[k * step];
        const a = start + k;
        const b = a + half;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

const zr = new Float64Array(N_FFT);
const zi = new Float64Array(N_FFT);

// Two real frames a, b (length 4096) -> their first 2049 bins, through one
// complex FFT of z = a + i b. out = { aRe, aIm, bRe, bIm } (Float64Array(2049) each),
// optionally written at offset `at`.
function forwardPair(a, b, out, at = 0) {
  for (let i = 0; i < N_FFT; i++) { zr[i] = a[i]; zi[i] = b[i]; }
  fft(zr, zi, -1);
  for (let k = 0; k < BINS; k++) {
    const m = (N_FFT - k) & (N_FFT - 1);
    const pr = zr[k], pi = zi[k], qr = zr[m], qi = zi[m];
    out.aRe[at + k] = 0.5 * (pr + qr);
    out.aIm[at + k] = 0.5 * (pi - qi);
    out.bRe[at + k] = 0.5 * (pi + qi);
    out.bIm[at + k] = 0.5 * (qr - pr);
  }
}

// Inverse of forwardPair: two half spectra (2049 bins each, read at offset
// `at`) -> two real frames of 4096 samples. Like numpy's irfft, the imaginary
// parts of the DC and Nyquist bins are ignored.
function inversePair(aRe, aIm, bRe, bIm, outA, outB, at = 0) {
  for (let k = 0; k < BINS; k++) {
    let ar = aRe[at + k], ai = aIm[at + k], br = bRe[at + k], bi = bIm[at + k];
    if (k === 0 || k === N_FFT / 2) { ai = 0; bi = 0; }
    // Z[k] = A[k] + i B[k]
    zr[k] = ar - bi;
    zi[k] = ai + br;
    if (k > 0 && k < N_FFT / 2) {
      // Z[N-k] = conj(A[k]) + i conj(B[k])
      zr[N_FFT - k] = ar + bi;
      zi[N_FFT - k] = br - ai;
    }
  }
  fft(zr, zi, 1);
  const scale = 1 / N_FFT;
  for (let i = 0; i < N_FFT; i++) { outA[i] = zr[i] * scale; outB[i] = zi[i] * scale; }
}

function nFramesFor(n) {
  return Math.ceil((PAD + n) / HOP);
}

// Copies padded[at .. at + N_FFT) * WINDOW into frame, where padded is x with
// PAD zeros in front and zeros after.
function windowedFrame(x, at, frame) {
  const n = x.length;
  for (let t = 0; t < N_FFT; t++) {
    const i = at + t - PAD;
    frame[t] = i >= 0 && i < n ? x[i] * WINDOW[t] : 0;
  }
}

// [n samples] -> { nFrames, re, im } with re/im Float64Array(nFrames * BINS),
// frame-major (frame f, bin k at f * BINS + k). Mirrors stft.stft.
function stft(x) {
  const nFrames = nFramesFor(x.length);
  const re = new Float64Array(nFrames * BINS);
  const im = new Float64Array(nFrames * BINS);
  const frame = new Float64Array(N_FFT);
  const silent = new Float64Array(N_FFT);
  const row = { aRe: new Float64Array(BINS), aIm: new Float64Array(BINS), bRe: new Float64Array(BINS), bIm: new Float64Array(BINS) };
  for (let f = 0; f < nFrames; f++) {
    windowedFrame(x, f * HOP, frame);
    forwardPair(frame, silent, row);
    re.set(row.aRe, f * BINS);
    im.set(row.aIm, f * BINS);
  }
  return { nFrames, re, im };
}

// { nFrames, re, im } -> [length] real. Mirrors stft.istft: weighted
// overlap-add, divided by the summed squared window where it exceeds 1e-8.
function istft(spec, length) {
  const { nFrames, re, im } = spec;
  const total = (nFrames - 1) * HOP + N_FFT;
  const out = new Float64Array(total);
  const wsum = new Float64Array(total);
  const silent = new Float64Array(BINS);
  const fa = new Float64Array(N_FFT);
  const fb = new Float64Array(N_FFT);
  for (let f = 0; f < nFrames; f++) {
    // inversePair reads both spectra at the same offset; the silent one is
    // read at 0, so pass its own views.
    inversePair(re.subarray(f * BINS, (f + 1) * BINS), im.subarray(f * BINS, (f + 1) * BINS), silent, silent, fa, fb);
    const at = f * HOP;
    for (let t = 0; t < N_FFT; t++) {
      out[at + t] += fa[t] * WINDOW[t];
      wsum[at + t] += WINDOW[t] * WINDOW[t];
    }
  }
  const y = new Float64Array(length);
  for (let i = 0; i < length; i++) {
    const p = PAD + i;
    y[i] = wsum[p] > 1e-8 ? out[p] / wsum[p] : 0;
  }
  return y;
}

module.exports = {
  N_FFT,
  HOP,
  BINS,
  PAD,
  WINDOW,
  nFramesFor,
  windowedFrame,
  fft,
  forwardPair,
  inversePair,
  stft,
  istft,
};
