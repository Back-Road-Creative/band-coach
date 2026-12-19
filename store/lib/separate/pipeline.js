// Spleeter 4-stem separation around four ONNX models, streamed split by split.
//
// The model contract (separate.py / separate4.py in
// madewith-bestpractice/spleeter-4stems-onnx @ f59d848, Apache-2.0): input "x"
// and output "y", float32 [2 channels, splits, T=512 frames, F=1024 bins], the
// magnitude of the first 1024 of 2049 STFT bins per channel; the output is that
// stem's magnitude estimate. The U-Net treats `splits` as its batch dimension
// (convert/unet.py permutes it first), so each 512-frame split is independent
// and running one split at a time gives the same answer as one big call.
//
// Masks are Spleeter's soft ratio masks (separation exponent 2):
//   mask_s = (e_s^2 + EPS/4) / (SUM e^2 + EPS)
// which sum to 1 across the four stems, so what is kept plus what is muted is
// the input. Above bin 1024 each mask is extended with its per-frame mean
// ("average", separate4's default).
//
// Pure: no Electron, no onnxruntime. The caller supplies runModel.
'use strict';

const { N_FFT, HOP, BINS, PAD, WINDOW, nFramesFor, windowedFrame, forwardPair, inversePair } = require('./stft.js');

const STEMS = Object.freeze(['drums', 'bass', 'vocals', 'other']);
const T = 512;
const F = 1024;
const EPS = 1e-10;
const CARRY = N_FFT - HOP; // samples a split's last frames reach into the next

function cancelledError() {
  const err = new Error('separation cancelled');
  err.code = 'cancelled';
  return err;
}

// One output stream (e.g. kept left): a rolling float64 overlap-add buffer
// that writes finished samples into a Float32Array of the track's length.
function makeStream(n) {
  return { out: new Float32Array(n), carry: new Float64Array(CARRY), acc: null };
}

/**
 * @param {object} job
 * @param {Float32Array} job.left
 * @param {Float32Array} job.right
 * @param {string[]} job.mute stems to take out
 * @param {boolean} job.wantMuted also return what was taken out
 * @param {(stem: string, data: Float32Array, dims: number[]) => Promise<Float32Array>} job.runModel
 * @param {(p: {done: number, total: number}) => void} [job.onProgress]
 * @param {() => boolean} [job.isCancelled]
 */
async function separate({ left, right, mute, wantMuted, runModel, onProgress, isCancelled }) {
  const n = left.length;
  if (right.length !== n) throw new Error('left and right differ in length');
  for (const s of mute) if (!STEMS.includes(s)) throw new Error('unknown stem: ' + s);
  const mutedSet = STEMS.map((s) => mute.includes(s));

  const nFrames = nFramesFor(n);
  const splits = Math.ceil(nFrames / T);
  const keptL = makeStream(n), keptR = makeStream(n);
  const mutedL = wantMuted ? makeStream(n) : null;
  const mutedR = wantMuted ? makeStream(n) : null;
  const streams = [keptL, keptR, mutedL, mutedR].filter(Boolean);
  const wsumCarry = new Float64Array(CARRY);

  // Per-split scratch, reused.
  const specLRe = new Float64Array(T * BINS), specLIm = new Float64Array(T * BINS);
  const specRRe = new Float64Array(T * BINS), specRIm = new Float64Array(T * BINS);
  const pair = { aRe: new Float64Array(BINS), aIm: new Float64Array(BINS), bRe: new Float64Array(BINS), bIm: new Float64Array(BINS) };
  const frameL = new Float64Array(N_FFT), frameR = new Float64Array(N_FFT);
  const outA = new Float64Array(N_FFT), outB = new Float64Array(N_FFT);
  const keptMask = [new Float64Array(BINS), new Float64Array(BINS)];
  const mutedMask = [new Float64Array(BINS), new Float64Array(BINS)];
  const rows = {
    kLRe: new Float64Array(BINS), kLIm: new Float64Array(BINS), kRRe: new Float64Array(BINS), kRIm: new Float64Array(BINS),
    mLRe: new Float64Array(BINS), mLIm: new Float64Array(BINS), mRRe: new Float64Array(BINS), mRIm: new Float64Array(BINS),
  };
  const plane = T * F;

  for (let s = 0; s < splits; s++) {
    if (isCancelled && isCancelled()) throw cancelledError();
    const f0 = s * T;
    const m = Math.min(T, nFrames - f0);
    const spanStart = f0 * HOP;
    const spanLen = (m - 1) * HOP + N_FFT;

    // Forward transform of this split's frames, and the model input.
    const x = new Float32Array(2 * plane); // frames past the track stay zero
    for (let j = 0; j < m; j++) {
      windowedFrame(left, (f0 + j) * HOP, frameL);
      windowedFrame(right, (f0 + j) * HOP, frameR);
      forwardPair(frameL, frameR, pair);
      const at = j * BINS;
      specLRe.set(pair.aRe, at); specLIm.set(pair.aIm, at);
      specRRe.set(pair.bRe, at); specRIm.set(pair.bIm, at);
      for (let k = 0; k < F; k++) {
        x[j * F + k] = Math.sqrt(pair.aRe[k] * pair.aRe[k] + pair.aIm[k] * pair.aIm[k]);
        x[plane + j * F + k] = Math.sqrt(pair.bRe[k] * pair.bRe[k] + pair.bIm[k] * pair.bIm[k]);
      }
    }

    const est = [];
    for (const stem of STEMS) {
      const y = await runModel(stem, x, [2, 1, T, F]);
      if (!y || y.length !== x.length) {
        throw new Error(`the ${stem} model returned ${y ? y.length : 'nothing'} values, expected ${x.length}`);
      }
      est.push(y);
    }

    for (const st of streams) {
      st.acc = new Float64Array(spanLen);
      st.acc.set(st.carry);
    }
    const wsum = new Float64Array(spanLen);
    wsum.set(wsumCarry);

    for (let j = 0; j < m; j++) {
      // Masks for both channels of frame j.
      for (let c = 0; c < 2; c++) {
        const base = c * plane + j * F;
        let mutedSum = 0;
        const km = keptMask[c], mm = mutedMask[c];
        for (let k = 0; k < F; k++) {
          const i = base + k;
          const p0 = est[0][i] * est[0][i], p1 = est[1][i] * est[1][i];
          const p2 = est[2][i] * est[2][i], p3 = est[3][i] * est[3][i];
          const total = p0 + p1 + p2 + p3 + EPS;
          let mu = 0;
          if (mutedSet[0]) mu += (p0 + EPS / 4) / total;
          if (mutedSet[1]) mu += (p1 + EPS / 4) / total;
          if (mutedSet[2]) mu += (p2 + EPS / 4) / total;
          if (mutedSet[3]) mu += (p3 + EPS / 4) / total;
          mm[k] = mu;
          km[k] = 1 - mu;
          mutedSum += mu;
        }
        const mean = mutedSum / F;
        for (let k = F; k < BINS; k++) { mm[k] = mean; km[k] = 1 - mean; }
      }

      const at = j * BINS;
      for (let k = 0; k < BINS; k++) {
        const lr = specLRe[at + k], li = specLIm[at + k], rr = specRRe[at + k], ri = specRIm[at + k];
        rows.kLRe[k] = lr * keptMask[0][k]; rows.kLIm[k] = li * keptMask[0][k];
        rows.kRRe[k] = rr * keptMask[1][k]; rows.kRIm[k] = ri * keptMask[1][k];
        if (wantMuted) {
          rows.mLRe[k] = lr * mutedMask[0][k]; rows.mLIm[k] = li * mutedMask[0][k];
          rows.mRRe[k] = rr * mutedMask[1][k]; rows.mRIm[k] = ri * mutedMask[1][k];
        }
      }
      const off = j * HOP;
      inversePair(rows.kLRe, rows.kLIm, rows.kRRe, rows.kRIm, outA, outB);
      for (let t = 0; t < N_FFT; t++) {
        keptL.acc[off + t] += outA[t] * WINDOW[t];
        keptR.acc[off + t] += outB[t] * WINDOW[t];
        wsum[off + t] += WINDOW[t] * WINDOW[t];
      }
      if (wantMuted) {
        inversePair(rows.mLRe, rows.mLIm, rows.mRRe, rows.mRIm, outA, outB);
        for (let t = 0; t < N_FFT; t++) {
          mutedL.acc[off + t] += outA[t] * WINDOW[t];
          mutedR.acc[off + t] += outB[t] * WINDOW[t];
        }
      }
    }

    // Samples before the next split's first frame are final; the rest carries.
    const last = s === splits - 1;
    const finalLen = last ? spanLen : m * HOP;
    for (const st of streams) {
      for (let p = 0; p < finalLen; p++) {
        const i = spanStart + p - PAD;
        if (i < 0 || i >= n) continue;
        st.out[i] = wsum[p] > 1e-8 ? st.acc[p] / wsum[p] : 0;
      }
      if (!last) st.carry.set(st.acc.subarray(finalLen, finalLen + CARRY));
      st.acc = null;
    }
    if (!last) wsumCarry.set(wsum.subarray(finalLen, finalLen + CARRY));

    if (onProgress) onProgress({ done: s + 1, total: splits });
  }

  return {
    left: keptL.out,
    right: keptR.out,
    muted: wantMuted ? { left: mutedL.out, right: mutedR.out } : null,
  };
}

module.exports = { separate, STEMS, T, F, EPS };
