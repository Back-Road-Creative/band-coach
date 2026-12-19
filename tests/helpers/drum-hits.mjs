// Synthesized drum hits for the drum tests (tests/unit/drum-classify.test.mjs measures the
// classifier on them; tests/unit/drum-draft.test.mjs drafts charts from tracks built of them).
// All signals are deterministic (seeded PRNG, never Math.random). "Decays ~N ms" means the
// amplitude envelope exp(-t/tau) reaches -40 dB (1%) at N ms, i.e. tau = N / ln(100).
import { makeRng } from '../unit/audio-analysis-fixtures.mjs';

export const SR = 44100;
const tauFor = (ms) => ms / 1000 / Math.log(100);

// RBJ-cookbook second-order filter, run in place over `buf`.
export function biquad(buf, type, f0, q = Math.SQRT1_2, sampleRate = SR) {
  const w = (2 * Math.PI * f0) / sampleRate, cw = Math.cos(w), alpha = Math.sin(w) / (2 * q);
  const b1 = type === 'lp' ? 1 - cw : -(1 + cw), b0 = type === 'lp' ? (1 - cw) / 2 : (1 + cw) / 2, b2 = b0;
  const a0 = 1 + alpha, a1 = -2 * cw, a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; buf[i] = y;
  }
  return buf;
}

export function noise(n, seed) {
  const rng = makeRng(seed);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rng() * 2 - 1;
  return out;
}

export function normalizePeak(buf, peak) {
  let m = 0;
  for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]));
  for (let i = 0; i < buf.length; i++) buf[i] *= peak / m;
  return buf;
}

const LEN = Math.round(0.3 * SR);

// Kick: sine whose pitch drops fast from 120 Hz to 50 Hz over ~40 ms (settling near the
// 60 Hz body), amplitude decaying ~150 ms.
export function kick() {
  const out = new Float32Array(LEN), tau = tauFor(150);
  let phase = 0;
  for (let i = 0; i < LEN; i++) {
    const t = i / SR;
    const f = 50 + 70 * Math.exp(-t / 0.01); // 120 Hz at t=0, ~50 Hz by 40 ms
    phase += (2 * Math.PI * f) / SR;
    out[i] = Math.exp(-t / tau) * Math.sin(phase);
  }
  return normalizePeak(out, 1);
}

// Snare: 180 Hz + 330 Hz tone burst decaying ~120 ms, plus white noise band-limited to
// 1-8 kHz decaying ~150 ms.
export function snare(seed = 7) {
  const out = new Float32Array(LEN), tTone = tauFor(120), tNoise = tauFor(150);
  const n = noise(LEN, seed);
  biquad(n, 'hp', 1000); biquad(n, 'hp', 1000); biquad(n, 'lp', 8000); biquad(n, 'lp', 8000);
  normalizePeak(n, 1);
  for (let i = 0; i < LEN; i++) {
    const t = i / SR;
    const tone = 0.5 * (Math.sin(2 * Math.PI * 180 * t) + Math.sin(2 * Math.PI * 330 * t));
    out[i] = Math.exp(-t / tTone) * tone + 0.8 * Math.exp(-t / tNoise) * n[i];
  }
  return normalizePeak(out, 1);
}

// Hi-hat: white noise high-passed above 5 kHz, decaying ~60 ms.
export function hihat(seed = 11) {
  const n = noise(LEN, seed), tau = tauFor(60);
  biquad(n, 'hp', 5000); biquad(n, 'hp', 5000);
  for (let i = 0; i < LEN; i++) n[i] *= Math.exp(-i / SR / tau);
  return normalizePeak(n, 1);
}

// A tom-like hit the mic classifier cannot name: a 250 Hz sine dropping to 200 Hz, decaying
// ~200 ms -- all mid band, no low end and no wires, so it is neither kick, snare nor hi-hat.
export function tom() {
  const out = new Float32Array(LEN), tau = tauFor(200);
  let phase = 0;
  for (let i = 0; i < LEN; i++) {
    const t = i / SR;
    phase += (2 * Math.PI * (200 + 50 * Math.exp(-t / 0.02))) / SR;
    out[i] = Math.exp(-t / tau) * Math.sin(phase);
  }
  return normalizePeak(out, 1);
}

// A drum track: hits = [{ t (seconds), make (one of the hit makers above, or a Float32Array),
// gain }], summed into one buffer with `tailSec` of silence after the last hit.
export function drumTrack(hits, { tailSec = 0.6 } = {}) {
  const end = hits.reduce((m, h) => Math.max(m, h.t), 0) + tailSec;
  const out = new Float32Array(Math.ceil(end * SR) + LEN);
  for (const h of hits) {
    const buf = typeof h.make === 'function' ? h.make() : h.make;
    const s0 = Math.round(h.t * SR), g = h.gain ?? 0.5;
    for (let i = 0; i < buf.length && s0 + i < out.length; i++) out[s0 + i] += buf[i] * g;
  }
  return out;
}
