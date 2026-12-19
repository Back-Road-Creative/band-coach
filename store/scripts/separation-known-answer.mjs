// Known-answer quality check for the separator, with the REAL models.
//
// Builds a 3-minute mix from known parts (drums, bass, keys), separates it with
// the shipped engine (lib/separate/pipeline.js) on onnxruntime-node, and scores
// the result against the truth. Fails (exit 1) unless:
//   - the null test (kept + muted vs the mix) is below -90 dB,
//   - "minus drums" scores SDR >= 9 dB against bass + keys,
//   - the recovered drums score SDR >= 7 dB.
// The synthesizer is a JavaScript port of tests/spike/separation_spike.py (the
// Gap 1 spike, GitHub Actions run 50497768456, which scored 8.0 / 10.3 dB);
// its noise comes from a seeded generator instead of numpy's, so the draws
// differ while the material is the same. Synthetic material only: real songs
// still need a listen (row S1 in docs).
//
//   node store/scripts/fetch-models.mjs
//   node store/scripts/separation-known-answer.mjs [--out result.json]
//
// The separation-known-answer job in .github/workflows/store-package.yml runs
// it; tests/unit/store-separation-known-answer.test.mjs checks the pieces.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const { separate } = require('../lib/separate/pipeline.js');
const { readVerifiedModels } = require('../lib/separate/models.js');

export const SR = 44100;
const BPM = 100;
export const THRESHOLDS = Object.freeze({ nullDbBelow: -90, minusDrumsSdrAtLeast: 9, drumsSdrAtLeast: 7 });

// Seeded standard normal draws (mulberry32 + Box-Muller).
function normalSource(seed) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = 0;
    while (u === 0) u = uniform();
    const v = uniform();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
}

// numpy.arange(0, stop, step) values.
function arange(stop, step) {
  const count = Math.max(0, Math.ceil(stop / step));
  return Array.from({ length: count }, (_, i) => i * step);
}

// Python's float floor division (a // b), which is exact (fmod-based):
// Math.floor(a / b) rounds the quotient first and picks a different chord root
// at, for example, t = 7.2 s with a 2.4 s bar.
function pyFloorDiv(a, b) {
  const mod = a % b;
  const div = (a - mod) / b;
  let floordiv = Math.floor(div);
  if (div - floordiv > 0.5) floordiv += 1;
  return floordiv;
}

function addInto(track, s0, seg) {
  const take = Math.max(0, Math.min(seg.length, track.length - s0));
  for (let i = 0; i < take; i++) track[s0 + i] += seg[i];
}

const env = (i, tau) => Math.exp(-i / (tau * SR));

export function knownParts(seconds, seed = 1) {
  const randn = normalSource(seed);
  const n = Math.floor(seconds * SR);
  const drums = new Float64Array(n), bass = new Float64Array(n), keys = new Float64Array(n);
  const beat = 60 / BPM;
  const roots = [55.0, 73.42, 65.41, 49.0]; // A1 D2 C2 G1
  arange(seconds, beat / 2).forEach((t, i) => {
    const s0 = Math.floor(t * SR);
    const onBeat = i % 2 === 0;
    const b = Math.floor(i / 2) % 4;
    if (onBeat && (b === 0 || b === 2)) { // kick
      const m = Math.floor(0.25 * SR);
      const seg = new Float64Array(m);
      let phase = 0;
      for (let j = 0; j < m; j++) {
        phase += 45 + 60 * Math.exp((-j / SR) * 30); // cumsum(f)
        seg[j] = 0.9 * Math.sin((2 * Math.PI * phase) / SR) * env(j, 0.08);
      }
      addInto(drums, s0, seg);
    }
    if (onBeat && (b === 1 || b === 3)) { // snare
      const m = Math.floor(0.18 * SR);
      const seg = new Float64Array(m);
      for (let j = 0; j < m; j++) seg[j] = (0.5 * randn() + 0.3 * Math.sin((2 * Math.PI * 190 * j) / SR)) * env(j, 0.04);
      addInto(drums, s0, seg);
    }
    { // hi-hat on every eighth
      const m = Math.floor(0.05 * SR);
      const noise = Array.from({ length: m + 1 }, randn);
      const seg = new Float64Array(m);
      for (let j = 0; j < m; j++) seg[j] = (noise[j + 1] - noise[j]) * 0.15 * env(j, 0.01);
      addInto(drums, s0, seg);
    }
  });
  const bar = 4 * beat;
  for (const t of arange(seconds, beat)) { // bass, one note a beat
    const s0 = Math.floor(t * SR);
    const m = Math.floor(beat * 0.9 * SR);
    const f = roots[pyFloorDiv(t, bar) % 4];
    const seg = new Float64Array(m);
    for (let j = 0; j < m; j++) {
      const tt = j / SR;
      let v = 0;
      for (let h = 1; h <= 5; h++) v += Math.sin(2 * Math.PI * f * h * tt) / h;
      seg[j] = v * 0.35 * env(j, 0.4);
    }
    addInto(bass, s0, seg);
  }
  for (const t of arange(seconds, bar)) { // keys, a held chord a bar
    const s0 = Math.floor(t * SR);
    const m = Math.floor(bar * SR);
    const r = roots[pyFloorDiv(t, bar) % 4] * 4;
    const seg = new Float64Array(m);
    for (let j = 0; j < m; j++) {
      const tt = j / SR;
      let v = 0;
      for (const ratio of [1, 1.26, 1.5]) for (const h of [1, 2, 3]) v += Math.sin(2 * Math.PI * r * ratio * h * tt) / (h * h);
      seg[j] = v * 0.08 * env(j, 1.5);
    }
    addInto(keys, s0, seg);
  }
  const st = (x, pan) => ({ left: x.map((v) => v * (1 - pan)), right: x.map((v) => v * (1 + pan)) });
  return { drums: st(drums, 0.0), bass: st(bass, -0.1), keys: st(keys, 0.2) };
}

// 10 log10(sum ref^2 / sum (ref - est)^2), both channels together.
export function sdr(ref, est) {
  let num = 0, den = 0;
  for (const c of ['left', 'right']) {
    for (let i = 0; i < ref[c].length; i++) {
      num += ref[c][i] * ref[c][i];
      const d = ref[c][i] - est[c][i];
      den += d * d;
    }
  }
  return 10 * Math.log10(num / (den + 1e-20));
}

const round = (x, digits) => Number(x.toFixed(digits));

export async function measure({ runModel, seconds = 180 }) {
  const parts = knownParts(seconds);
  const n = parts.drums.left.length;
  const mixL = new Float32Array(n), mixR = new Float32Array(n);
  const rest = { left: new Float64Array(n), right: new Float64Array(n) };
  for (let i = 0; i < n; i++) {
    rest.left[i] = parts.bass.left[i] + parts.keys.left[i];
    rest.right[i] = parts.bass.right[i] + parts.keys.right[i];
    mixL[i] = parts.drums.left[i] + rest.left[i];
    mixR[i] = parts.drums.right[i] + rest.right[i];
  }
  let inference = 0;
  const timed = async (stem, x, dims) => {
    const t = performance.now();
    const y = await runModel(stem, x, dims);
    inference += performance.now() - t;
    return y;
  };
  const t0 = performance.now();
  const out = await separate({ left: mixL, right: mixR, mute: ['drums'], wantMuted: true, runModel: timed });
  const total = (performance.now() - t0) / 1000;
  const kept = { left: out.left, right: out.right };
  const drumsEst = out.muted;
  const mix = { left: mixL, right: mixR };

  let nullNum = 0, nullDen = 0, leftIn = 0, drumsEnergy = 0;
  for (const c of ['left', 'right']) {
    for (let i = 0; i < n; i++) {
      const d = kept[c][i] + drumsEst[c][i] - mix[c][i];
      nullNum += d * d;
      nullDen += mix[c][i] * mix[c][i];
      const l = kept[c][i] - rest[c][i];
      leftIn += l * l;
      drumsEnergy += parts.drums[c][i] * parts.drums[c][i];
    }
  }
  return {
    seconds_of_audio: seconds,
    inference_s: round(inference / 1000, 2),
    total_s: round(total, 2),
    null_test_db: round(10 * Math.log10(nullNum / nullDen + 1e-30), 1),
    sdr_drums_db: round(sdr(parts.drums, drumsEst), 2),
    sdr_minus_drums_db: round(sdr(rest, kept), 2),
    // The floor: doing nothing ("minus drums" = the whole mix) scores this.
    sdr_minus_drums_if_nothing_removed_db: round(sdr(rest, mix), 2),
    drums_left_in_minus_drums_db: round(10 * Math.log10(leftIn / drumsEnergy), 1),
  };
}

export function verdict(r) {
  const failures = [];
  const num = (x) => typeof x === 'number' && Number.isFinite(x);
  if (!(num(r.null_test_db) && r.null_test_db < THRESHOLDS.nullDbBelow)) {
    failures.push(`null test ${r.null_test_db} dB is not below ${THRESHOLDS.nullDbBelow} dB`);
  }
  if (!(num(r.sdr_minus_drums_db) && r.sdr_minus_drums_db >= THRESHOLDS.minusDrumsSdrAtLeast)) {
    failures.push(`minus-drums SDR ${r.sdr_minus_drums_db} dB is below ${THRESHOLDS.minusDrumsSdrAtLeast} dB`);
  }
  if (!(num(r.sdr_drums_db) && r.sdr_drums_db >= THRESHOLDS.drumsSdrAtLeast)) {
    failures.push(`drums SDR ${r.sdr_drums_db} dB is below ${THRESHOLDS.drumsSdrAtLeast} dB`);
  }
  return failures;
}

async function main(argv) {
  const outAt = argv.indexOf('--out');
  const outFile = outAt !== -1 ? resolve(argv[outAt + 1]) : null;
  const modelDir = resolve(fileURLToPath(new URL('../models', import.meta.url)));
  const verified = await readVerifiedModels(modelDir);
  if (!verified.ok) throw new Error(`${verified.code}: ${verified.stems.join(', ')} in ${modelDir} (run scripts/fetch-models.mjs)`);
  const ort = require('onnxruntime-node');
  const sessions = {};
  for (const [stem, bytes] of Object.entries(verified.bytes)) {
    sessions[stem] = await ort.InferenceSession.create(bytes, { executionProviders: ['cpu'] });
  }
  const runModel = async (stem, x, dims) => (await sessions[stem].run({ x: new ort.Tensor('float32', x, dims) })).y.data;
  const result = await measure({ runModel });
  const failures = verdict(result);
  const report = { ...result, thresholds: THRESHOLDS, pass: failures.length === 0, failures };
  const text = JSON.stringify(report, null, 2);
  console.log(text);
  if (outFile) writeFileSync(outFile, text + '\n');
  if (failures.length) {
    for (const f of failures) console.error('FAIL: ' + f);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err && err.stack ? err.stack : err);
    process.exit(1);
  });
}
