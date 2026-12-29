// The Run sheet's test song (preview and test builds only): the pure part of build/test-song.mjs.
// From one song's stems it makes the recording that is published beside the preview, a drum chart
// whose hits sit on that recording, and a measurement of how well they do. No network, no files:
// tests/unit/test-song-lib.test.mjs runs it on made-up stems.
//
// How the chart is made:
//   - the recording is every stem summed to mono, at 32 kHz (16-bit WAV, written without any
//     outside tool, so the bytes are the same wherever it is built);
//   - its beats come from the app's own beat tracker (src/audio/analysis/analyse.js), the one
//     "Add backing track" uses, run on those exact samples;
//   - kick and snare hits are the onsets of the kick and snare stems (a drum with several mics: only
//     those every mic hears, see drumOnsets); hi-hat hits are the onsets of
//     the hi-hat stem, or of the overheads above 6 kHz when there is none (so a ride or a crash
//     comes out as a hi-hat). Toms are left out: one toms stem cannot say which tom;
//   - each hit goes to the nearest sixteenth between the two beats around it.
// How it is checked: the chart is lined up with the recording by the app's own
// alignChartToRecording, and every kick and snare note's time in the recording is compared with
// the nearest onset in its stem, and with the nearest onset of all the drum stems summed (a
// second pass on a different signal). `check.ok` needs both means under 30 ms, and clearly
// better than hits placed at random would score (chanceMs), for kick and snare, and at least 80% of the stems' kick and snare onsets to have a note within 50 ms.
import { createHash } from 'node:crypto';
import { analyse } from '../src/audio/analysis/analyse.js';
import { tempoMapFromBeats } from '../src/audio/analysis/tempo-map.js';
import { alignChartToRecording, tickToRecordingSec } from '../src/song/backing-align.js';
import { normalizeSong, SCHEMA, TICKS_PER_QUARTER } from '../src/song/model.js';
import { canonicalMidi } from '../src/instruments/drum-kit.js';
import { encodeWavMono } from '../src/audio/wav-encode.js';
import { hashBytes } from '../src/song/backing-store.js';

// Bump when the chart or the recording would come out differently: a published copy made by an
// older version is not reused (build/test-song.mjs).
export const GENERATOR = 2;
export const SONG_ID = 'test-song-extraordinary';
export const CREDIT = 'Extraordinary by Tom McKenzie, CC BY 4.0';
// The credit is in the title, so it shows wherever the app lists the song.
export const SONG_TITLE = 'Test song: ' + CREDIT;
export const SOURCE_URL = 'https://zenodo.org/records/19683001';
export const AUDIO_FILE = 'extraordinary.wav';
export const OUT_RATE = 32000;
export const GOOD_MS = 30;
const SUB = 4; // sixteenths
const SLOT = TICKS_PER_QUARTER / SUB;
const BEATS_PER_BAR = 4;

// A PCM or float WAV as mono samples (channels averaged).
export function readWavMono(buf) {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV file');
  let fmt = null, data = null;
  for (let at = 12; at + 8 <= buf.length;) {
    const id = buf.toString('ascii', at, at + 4), len = buf.readUInt32LE(at + 4);
    if (id === 'fmt ') fmt = { tag: buf.readUInt16LE(at + 8), channels: buf.readUInt16LE(at + 10), rate: buf.readUInt32LE(at + 12), bits: buf.readUInt16LE(at + 22), sub: len >= 26 ? buf.readUInt16LE(at + 32) : 0 };
    if (id === 'data') { data = buf.subarray(at + 8, Math.min(buf.length, at + 8 + len)); break; }
    at += 8 + len + (len % 2);
  }
  if (!fmt || !data) throw new Error('WAV file has no fmt or data chunk');
  const tag = fmt.tag === 0xfffe ? fmt.sub : fmt.tag, bytes = fmt.bits / 8, frame = bytes * fmt.channels;
  if (!((tag === 1 && [2, 3, 4].includes(bytes)) || (tag === 3 && bytes === 4))) throw new Error('WAV format ' + tag + ' at ' + fmt.bits + ' bits is not read here');
  const n = Math.floor(data.length / frame), mono = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const at = i * frame + c * bytes;
      sum += tag === 3 ? data.readFloatLE(at) : bytes === 2 ? data.readInt16LE(at) / 32768 : bytes === 3 ? data.readIntLE(at, 3) / 8388608 : data.readInt32LE(at) / 2147483648;
    }
    mono[i] = sum / fmt.channels;
  }
  return { mono, sampleRate: fmt.rate };
}

// Band-limited resampling with a windowed sinc, centred, so nothing moves in time.
export function resampleMono(x, from, to) {
  if (from === to) return x;
  const g = (a, b) => (b ? g(b, a % b) : a), d = g(from, to), up = to / d, down = from / d;
  const half = 16, cutoff = Math.min(1, to / from) * 0.94, taps = 2 * half + 1;
  const table = new Float32Array(up * taps);
  for (let p = 0; p < up; p++) {
    let sum = 0;
    for (let k = 0; k < taps; k++) {
      const t = k - half - p / up, a = Math.PI * t * cutoff;
      const w = Math.abs(t) >= half + 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * t / (half + 1));
      const v = (Math.abs(a) < 1e-9 ? 1 : Math.sin(a) / a) * cutoff * w;
      table[p * taps + k] = v; sum += v;
    }
    for (let k = 0; k < taps; k++) table[p * taps + k] /= sum;
  }
  const n = Math.floor((x.length * up) / down), out = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const pos = j * down, i0 = Math.floor(pos / up), p = pos % up;
    let acc = 0;
    for (let k = 0; k < taps; k++) { const i = i0 + k - half; if (i >= 0 && i < x.length) acc += table[p * taps + k] * x[i]; }
    out[j] = acc;
  }
  return out;
}

// Two one-pole high-passes in a row: enough to leave the cymbals and drop the drums' bodies.
export function highPass(x, sampleRate, hz) {
  const a = 1 / (1 + (2 * Math.PI * hz) / sampleRate), out = new Float32Array(x.length);
  for (let pass = 0, src = x; pass < 2; pass++, src = out) {
    let prevIn = 0, prevOut = 0;
    for (let i = 0; i < x.length; i++) { const v = a * (prevOut + src[i] - prevIn); prevIn = src[i]; prevOut = v; out[i] = v; }
  }
  return out;
}

// Onset times (seconds) of the hits in one stem. A hit is a level peak within `gateDb` of the
// stem's loudest hits that rose at least 8 dB in the 40 ms before it; its time is where the rise
// begins (the first frame at 30% of the peak). Hits closer than minGapSec keep the louder one.
export function stemOnsets(x, sampleRate, { gateDb = -20, minGapSec = 0.06 } = {}) {
  const hop = Math.max(1, Math.round(sampleRate * 0.00145)), win = hop * 4;
  const n = Math.max(0, Math.floor((x.length - win) / hop) + 1), env = new Float32Array(n);
  for (let f = 0; f < n; f++) { let e = 0; for (let i = f * hop; i < f * hop + win; i++) e += x[i] * x[i]; env[f] = Math.sqrt(e / win); }
  if (!n) return [];
  const sorted = Float32Array.from(env).sort(), ref = sorted[Math.min(n - 1, Math.floor(n * 0.9995))];
  if (!(ref > 1e-5)) return [];
  const gate = ref * 10 ** (gateDb / 20), back = Math.round(0.04 * sampleRate / hop), reach = Math.round(0.012 * sampleRate / hop);
  const found = [];
  for (let f = 1; f < n - 1; f++) {
    const p = env[f];
    if (p < gate) continue;
    let peak = true;
    for (let i = Math.max(0, f - reach); i <= Math.min(n - 1, f + reach); i++) if (env[i] > p || (env[i] === p && i < f)) { peak = false; break; }
    if (!peak) continue;
    let low = p;
    for (let i = Math.max(0, f - back); i < f; i++) low = Math.min(low, env[i]);
    if (p < low * 2.5) continue;
    let s = f;
    while (s > 0 && f - s < back && env[s - 1] >= 0.3 * p) s--;
    found.push({ t: (s * hop + win / 2) / sampleRate, level: p });
  }
  const kept = [];
  for (const h of found) {
    const last = kept[kept.length - 1];
    if (last && h.t - last.t < minGapSec) { if (h.level > last.level) kept[kept.length - 1] = h; } else kept.push(h);
  }
  return kept.map((h) => h.t);
}

// The hits of one drum, from all its mics. The times come from the mics summed, as in the recording;
// with several mics, a hit counts only if every one of them has an onset within 20 ms. A drum that is
// struck reaches all its mics at once. What one mic alone hears is something else: on this album the
// second snare stem has a burst about 150 ms after 22 of the hits, 20 dB down, that the first stem
// and the whole kit do not have; it made 22 of 110 snare notes ones nobody played. Decided from the drum's own mics only, so the check against the
// whole kit (busOnsets in makeTestSong) stays a second opinion.
const SAME_HIT_SEC = 0.02;
export function drumOnsets(mics, sum, sampleRate) {
  const all = stemOnsets(sum, sampleRate);
  if (mics.length < 2) return all;
  const each = mics.map((m) => stemOnsets(m.mono, sampleRate));
  return all.filter((t) => each.every((ts) => ts.some((x) => Math.abs(x - t) <= SAME_HIT_SEC)));
}

// Which drum a stem holds, by its file name; null for a stem that is not a drum.
export function stemGroup(name) {
  const base = String(name).replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]+$/i, '').toLowerCase();
  const has = (re) => new RegExp('(^|[^a-z])(' + re + ')([^a-z]|$)').test(base);
  if (has('kick|bd')) return 'kick';
  if (has('snare|sn')) return 'snare';
  if (has('hi-?hats?|hats?|hh')) return 'hats';
  if (has('overheads?|oh|cymbals?|ride|crash')) return 'overheads';
  if (has('toms?|floor')) return 'toms';
  if (has('drums?|perc(ussion)?|shaker|tamb(ourine)?|claps?')) return 'drums';
  return null;
}

const median = (xs) => { const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// The chart: every onset on the nearest sixteenth between the beats around it. Bar 1 is the last
// bar line (counted in fours from the downbeat, see below) at or before the first hit. Hits before the
// first beat or in a bar the beats do not cover to its end are dropped and counted.
export function buildChart({ beats, downbeats = [], onsets }) {
  const n = beats.length;
  if (n < 8) return { ok: false, reason: 'no steady beat was found in the recording (' + n + ' beats)' };
  const posOf = (t) => {
    if (t < beats[0] || t > beats[n - 1]) return NaN;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (beats[mid] <= t) lo = mid; else hi = mid; }
    return lo + (t - beats[lo]) / (beats[lo + 1] - beats[lo]);
  };
  let phase = 0;
  if (downbeats.length) { let best = 0; for (let i = 1; i < n; i++) if (Math.abs(beats[i] - downbeats[0]) < Math.abs(beats[best] - downbeats[0])) best = i; phase = best % BEATS_PER_BAR; }
  const placed = [];
  let dropped = 0;
  for (const piece of Object.keys(onsets)) for (const t of onsets[piece]) { const pos = posOf(t); if (Number.isNaN(pos)) dropped++; else placed.push({ piece, slot: Math.round(pos * SUB) }); }
  // The beat tracker's first downbeat is a guess. The drums say more: in a backbeat the snare is
  // on 2 and 4, which fixes bar 1 to one of two beats; the tracker's guess picks between them when
  // it is one of them, else the beat with more kicks on it.
  const on = (piece, b) => placed.filter((p) => p.piece === piece && p.slot % SUB === 0 && (p.slot / SUB) % BEATS_PER_BAR === b).length;
  const backbeat = (q) => on('snare', (q + 1) % 4) + on('snare', (q + 3) % 4);
  if (BEATS_PER_BAR === 4 && backbeat(0) !== backbeat(1)) {
    const q = backbeat(0) > backbeat(1) ? 0 : 1;
    if (phase % 2 !== q) phase = on('kick', q + 2) > on('kick', q) ? q + 2 : q;
  }
  const usable = placed.filter((p) => p.slot >= phase * SUB);
  dropped += placed.length - usable.length;
  if (usable.length < 8) return { ok: false, reason: 'too few drum hits were found (' + usable.length + ')' };
  const earliest = Math.min(...usable.map((p) => p.slot));
  const first = phase + BEATS_PER_BAR * Math.floor((earliest / SUB - phase) / BEATS_PER_BAR);
  const lastBar = Math.floor((n - 1 - first) / BEATS_PER_BAR); // whole bars the beats cover
  const seen = new Set(), notes = [];
  for (const p of usable) {
    const rel = p.slot - first * SUB, key = rel + '|' + p.piece;
    if (Math.floor(rel / (SUB * BEATS_PER_BAR)) >= lastBar) { dropped++; continue; }
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push({ start: rel * SLOT, dur: SLOT, midi: canonicalMidi(p.piece), piece: p.piece });
  }
  if (notes.length < 8) return { ok: false, reason: 'too few drum hits sit on the beats (' + notes.length + ')' };
  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  const tempo = tempoMapFromBeats(beats.slice(first), { ppq: TICKS_PER_QUARTER });
  const song = {
    schema: SCHEMA, id: SONG_ID, title: SONG_TITLE, composer: 'Tom McKenzie', licence: 'CC BY 4.0',
    source: CREDIT + ' (' + SOURCE_URL + '). Drum chart made by Band Coach from the album\'s drum stems.',
    key: null, metre: { num: BEATS_PER_BAR, den: 4 }, bpm: tempo[0].bpm, ticksPerQuarter: TICKS_PER_QUARTER,
    parts: [{ id: 'drums', name: 'Drums (percussion)', role: 'percussion', notes, unmapped: 0 }], chords: [],
  };
  if (tempo.length > 1) song.tempoMap = tempo.slice(1);
  return { ok: true, song: normalizeSong(song), bar1Sec: beats[first], dropped };
}

const nearestGap = (sorted, t) => {
  let lo = 0, hi = sorted.length - 1;
  if (hi < 0) return Infinity;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (sorted[mid] <= t) lo = mid; else hi = mid; }
  return Math.min(Math.abs(sorted[lo] - t), Math.abs(sorted[hi] - t));
};
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const round1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);

// How far the chart's notes are from the drums, once the app has lined the chart up.
export function measureChart({ song, beats, bar1Sec, onsets, busOnsets }) {
  const alignment = alignChartToRecording({ song, beats, downbeats: [bar1Sec], anchors: [] });
  if (!alignment.ok) return { ok: false, note: 'the app could not line the chart up with the recording: ' + alignment.reason };
  const out = { ok: true, beatsPerChartBeat: alignment.recordingBeatsPerChartBeat, bar1Sec: round1(alignment.offsetSec * 1000) / 1000 };
  const times = (piece) => song.parts[0].notes.filter((x) => x.piece === piece).map((x) => tickToRecordingSec(alignment, x.start, song.ticksPerQuarter));
  const endSec = tickToRecordingSec(alignment, Math.max(...song.parts[0].notes.map((x) => x.start)) + SLOT, song.ticksPerQuarter);
  let covered = 0, wanted = 0;
  for (const piece of ['kick', 'snare']) {
    const at = times(piece), own = onsets[piece] || [];
    const gaps = at.map((t) => nearestGap(own, t) * 1000), bus = at.map((t) => nearestGap(busOnsets, t) * 1000);
    out[piece + 'Ms'] = round1(mean(gaps));
    out[piece + 'WorstMs'] = round1(gaps.length ? Math.max(...gaps) : NaN);
    out[piece + 'BusMs'] = round1(mean(bus));
    out[piece + 'Notes'] = at.length;
    const inRange = own.filter((t) => t >= alignment.offsetSec - 0.05 && t <= endSec);
    wanted += inRange.length; covered += inRange.filter((t) => nearestGap(at, t) <= 0.05).length;
  }
  out.hatNotes = times('hihat-closed').length;
  out.coverage = wanted ? Math.round((100 * covered) / wanted) : 0;
  // A hit placed anywhere is on average a quarter of a sixteenth from the nearest one. At a fast
  // tempo that alone is under GOOD_MS, so the means must also be clearly better than chance.
  const bars = alignment.barStartSec, beatSec = median(bars.slice(1).map((t, i) => t - bars[i])) / BEATS_PER_BAR;
  out.chanceMs = round1((beatSec * 1000) / SUB / 4);
  const good = (x) => x !== null && x < GOOD_MS && x < 0.7 * out.chanceMs;
  out.ok = alignment.recordingBeatsPerChartBeat === 1 && good(out.kickMs) && good(out.snareMs) && good(out.kickBusMs) && good(out.snareBusMs) && out.coverage >= 80;
  return out;
}

// stems: [{ name, mono (Float32Array), sampleRate }], all one length of one song.
// Returns { ok: false, reason } or { ok: true, audio (ArrayBuffer), manifest }.
export async function makeTestSong(stems, { source = {} } = {}) {
  if (!stems.length) return { ok: false, reason: 'no stems' };
  const rate = stems[0].sampleRate;
  if (stems.some((s) => s.sampleRate !== rate)) return { ok: false, reason: 'the stems are not all at one sample rate' };
  const n = Math.max(...stems.map((s) => s.mono.length));
  const sumOf = (list) => { const out = new Float32Array(n); for (const s of list) for (let i = 0; i < s.mono.length; i++) out[i] += s.mono[i]; return out; };
  const group = (g) => stems.filter((s) => stemGroup(s.name) === g);
  if (!group('kick').length || !group('snare').length) return { ok: false, reason: 'the song has no kick stem or no snare stem (' + stems.map((s) => s.name).join(', ') + ')' };

  const mix = sumOf(stems);
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(mix[i]));
  if (!(peak > 0)) return { ok: false, reason: 'the stems are silent' };
  for (let i = 0; i < n; i++) mix[i] *= 0.89 / peak;
  const audio = encodeWavMono(resampleMono(mix, rate, OUT_RATE), OUT_RATE);
  // The beats are read from the samples that are published, as the app would read them.
  const shipped = new Int16Array(audio, 44), pcm = new Float32Array(shipped.length);
  for (let i = 0; i < pcm.length; i++) pcm[i] = shipped[i] / 32768;
  const found = await analyse(pcm, OUT_RATE, { beatsPerBar: BEATS_PER_BAR });
  const beats = (found.beats || []).map((t) => Math.round(t * 1e5) / 1e5);

  const hatStems = group('hats');
  const onsets = {
    kick: drumOnsets(group('kick'), sumOf(group('kick')), rate),
    snare: drumOnsets(group('snare'), sumOf(group('snare')), rate),
    'hihat-closed': hatStems.length ? stemOnsets(sumOf(hatStems), rate, { gateDb: -26, minGapSec: 0.09 })
      : group('overheads').length ? stemOnsets(highPass(sumOf(group('overheads')), rate, 6000), rate, { gateDb: -26, minGapSec: 0.09 }) : [],
  };
  const chart = buildChart({ beats, downbeats: found.downbeats || [], onsets });
  if (!chart.ok) return chart;
  const busOnsets = stemOnsets(sumOf(stems.filter((s) => stemGroup(s.name))), rate, { gateDb: -26, minGapSec: 0.03 });
  const check = measureChart({ song: chart.song, beats, bar1Sec: chart.bar1Sec, onsets, busOnsets });
  check.dropped = chart.dropped;
  check.hats = hatStems.length ? 'from the hi-hat stem' : 'from the overheads above 6 kHz: a ride or crash shows as a hi-hat';
  check.toms = 'left out';
  const bytes = Buffer.from(audio);
  return {
    ok: true,
    audio,
    manifest: {
      generator: GENERATOR, title: 'Extraordinary', credit: CREDIT, sourceUrl: SOURCE_URL,
      audio: { file: AUDIO_FILE, type: 'audio/wav', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), fnv: hashBytes(audio), durationSec: Math.round((pcm.length / OUT_RATE) * 1000) / 1000, format: 'WAV, mono, 32 kHz, 16-bit' },
      song: chart.song,
      alignment: { beats, downbeats: [chart.bar1Sec], anchors: [] },
      check,
      source,
    },
  };
}

// A manifest read back from a file or the published preview: its shape, before anything trusts it.
export function manifestProblem(m) {
  if (!m || typeof m !== 'object') return 'not an object';
  if (m.generator !== GENERATOR) return 'made by generator ' + m.generator + ', this build is generator ' + GENERATOR;
  const a = m.audio;
  if (!a || a.file !== AUDIO_FILE || !Number.isInteger(a.bytes) || a.bytes <= 44 || !/^[0-9a-f]{64}$/.test(a.sha256 || '') || typeof a.fnv !== 'string') return 'no usable audio entry';
  if (m.credit !== CREDIT) return 'the credit line is missing';
  if (!m.alignment || !Array.isArray(m.alignment.beats) || m.alignment.beats.length < 8) return 'no beats';
  try { normalizeSong(m.song); } catch (e) { return 'the chart is not a song: ' + e.message; }
  if (m.song.id !== SONG_ID) return 'the chart is not the test song';
  return null;
}
