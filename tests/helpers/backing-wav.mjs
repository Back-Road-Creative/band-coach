// A synthetic backing recording for the Gap 2 tests: a click on every beat plus a held chord tone
// that changes on every bar line (so the downbeat tracker has harmony changes to find), after a
// stretch of silence. `beatTimes` lets a test make the band speed up or slow down.
import { writePluckWav } from './pluck-wav.mjs';

const ROOTS = [261.63, 392.0, 440.0, 349.23]; // C G A F, one per bar, repeating

export function backingSamples({ sampleRate = 44100, leadSec = 1, bpm = 90, beats = 48, beatsPerBar = 4, beatTimes } = {}) {
  const times = beatTimes || Array.from({ length: beats }, (_, i) => leadSec + i * 60 / bpm);
  const end = times[times.length - 1] + 60 / bpm + 0.5;
  const out = new Float32Array(Math.ceil(end * sampleRate));
  let seed = 7;
  const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };
  times.forEach((t, i) => {
    const s0 = Math.round(t * sampleRate);
    // click: 25 ms decaying noise burst, louder on the bar line
    const amp = i % beatsPerBar === 0 ? 0.6 : 0.35;
    for (let k = 0; k < sampleRate * 0.025 && s0 + k < out.length; k++) out[s0 + k] += amp * noise() * Math.exp(-k / (sampleRate * 0.006));
    // chord tone held for the bar, started on its bar line
    if (i % beatsPerBar === 0) {
      const f = ROOTS[(i / beatsPerBar) % ROOTS.length];
      const barEnd = times[Math.min(i + beatsPerBar, times.length - 1)] || t + 2;
      const len = Math.round((barEnd - t) * sampleRate);
      for (let k = 0; k < len && s0 + k < out.length; k++) {
        const x = k / sampleRate;
        const env = Math.min(1, x / 0.01) * Math.exp(-x * 1.2);
        out[s0 + k] += 0.12 * env * (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * f * 1.25 * x) + 0.4 * Math.sin(2 * Math.PI * f * 1.5 * x));
      }
    }
  });
  return { samples: out, sampleRate, beatTimes: times };
}

export function writeBackingWav(path, opts) {
  const r = backingSamples(opts);
  writePluckWav(path, r.samples, r.sampleRate);
  return r;
}
