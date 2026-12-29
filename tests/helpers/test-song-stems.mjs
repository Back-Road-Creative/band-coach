// Made-up stems of a short rock beat, standing in for the real album's stems (which a test never
// downloads): kick on 1 and 3 and the "and" of 3, snare on 2 and 4, a hat on every eighth (in the
// overheads, with the kick and snare bleeding in quietly), and a bass note on every beat. The
// tempo drifts and every hit is a few milliseconds off the grid, as a band is.
// truth: the hit times the chart should land on.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function testSongStems({ sampleRate = 44100, bars = 20, bpm = 100, leadSec = 1.2 } = {}) {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const beatTimes = [];
  let t = leadSec;
  for (let b = 0; b <= bars * 4; b++) { beatTimes.push(t); t += (60 / bpm) * (1 + 0.02 * Math.sin(b / 9)); }
  const n = Math.ceil((t + 1) * sampleRate);
  const stem = () => new Float32Array(n);
  const kick = stem(), snare = stem(), over = stem(), bass = stem();
  const at = (beat) => { const i = Math.floor(beat), f = beat - i; return beatTimes[i] + f * (beatTimes[i + 1] - beatTimes[i]); };
  const add = (buf, sec, len, fn) => { const s = Math.round(sec * sampleRate); for (let i = 0; i < len * sampleRate && s + i < n; i++) buf[s + i] += fn(i / sampleRate); };
  const noise = () => rnd() * 2 - 1;
  const truth = { kick: [], snare: [], hat: [] };
  for (let bar = 0; bar < bars; bar++) {
    for (const [piece, offs] of [['kick', [0, 2, 2.5]], ['snare', [1, 3]], ['hat', [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]]]) {
      for (const off of offs) {
        const sec = at(bar * 4 + off) + (rnd() - 0.5) * 0.008;
        truth[piece].push(sec);
        if (piece === 'kick') { add(kick, sec, 0.18, (x) => 0.9 * Math.sin(2 * Math.PI * (55 + 60 * Math.exp(-x * 40)) * x) * Math.exp(-x * 22)); add(over, sec, 0.05, (x) => 0.03 * noise() * Math.exp(-x * 80)); }
        if (piece === 'snare') { add(snare, sec, 0.16, (x) => 0.7 * (noise() * 0.7 + 0.3 * Math.sin(2 * Math.PI * 190 * x)) * Math.exp(-x * 28)); add(over, sec, 0.08, (x) => 0.05 * noise() * Math.exp(-x * 50)); add(kick, sec, 0.05, (x) => 0.02 * noise() * Math.exp(-x * 60)); }
        if (piece === 'hat') { let prev = 0; add(over, sec, 0.05, (x) => { const v = noise(), hp = v - prev; prev = v; return 0.35 * hp * Math.exp(-x * 90); }); }
      }
    }
    for (let b = 0; b < 4; b++) add(bass, at(bar * 4 + b), 0.5, (x) => 0.3 * Math.sin(2 * Math.PI * (b % 2 ? 98 : 82.4) * x) * Math.min(1, x * 200) * Math.exp(-x * 4));
  }
  return {
    truth, beatTimes,
    stems: [
      { name: 'bass.wav', mono: bass, sampleRate },
      { name: 'drums_kick.wav', mono: kick, sampleRate },
      { name: 'drums_overheads.wav', mono: over, sampleRate },
      { name: 'drums_snare.wav', mono: snare, sampleRate },
    ],
  };
}

// 16-bit stereo WAV (both channels the same), as the album's stems are stereo files.
export function wavStereo16(mono, sampleRate) {
  const buf = Buffer.alloc(44 + mono.length * 4);
  buf.write('RIFF', 0, 'ascii'); buf.writeUInt32LE(36 + mono.length * 4, 4); buf.write('WAVEfmt ', 8, 'ascii');
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36, 'ascii'); buf.writeUInt32LE(mono.length * 4, 40);
  for (let i = 0; i < mono.length; i++) { const v = Math.round(Math.max(-1, Math.min(1, mono[i])) * 32767); buf.writeInt16LE(v, 44 + i * 4); buf.writeInt16LE(v, 46 + i * 4); }
  return buf;
}

export function writeTestSongStems(dir, opts) {
  mkdirSync(dir, { recursive: true });
  const made = testSongStems(opts);
  for (const s of made.stems) writeFileSync(join(dir, s.name), wavStereo16(s.mono, s.sampleRate));
  return made;
}
