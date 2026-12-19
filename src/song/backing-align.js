// Lines a chart (a Song from MIDI / Guitar Pro / MusicXML) up with a real recording of the same
// song, so a lesson can play the recording underneath and still judge on the chart's beats.
//
// One flat offset cannot do this: a band drifts, and a chart's tempo is never exactly the
// recording's. Instead every chart beat is mapped onto one beat of the recording's own beat
// track (src/audio/analysis/tempo.js trackBeats, via analyse()), and the result is written as a
// Song tempo map, so src/song/clock.js -- the one clock lessons are scheduled and judged on --
// follows the recording beat for beat. Pure: no DOM, no AudioContext, no clock reads.
//
//   const a = alignChartToRecording({ song, beats, downbeats, anchors });
//   a.ok === false -> a.reason (plain words, shown to the learner)
//   alignedSong(song, a) -> the same song with bpm/tempoMap that follow the recording
//   tickToRecordingSec(a, tick) -> where in the recording that chart tick falls

import { barsOf } from './model.js';
import { tickToSeconds } from '../audio/analysis/tempo-map.js';

// How far one beat may stray from its neighbours before its bar is flagged for a look.
const UNEVEN = 0.15;
// Ratios of recording beats to chart beats this will follow (beat trackers often lock to
// double or half time, and 6/8 charts count eighths where a track counts dotted quarters).
const RATIOS = [1 / 3, 1 / 2, 1, 2, 3];

function median(xs) {
  if (!xs.length) return NaN;
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function metreAt(song, tick) {
  let m = song.metre;
  for (const c of song.metreChanges || []) if (c.tick <= tick) m = { num: c.num, den: c.den };
  return m;
}

// Every chart beat's tick, in order, ending on the song's final bar line, with the bar each
// beat sits in. A beat is the metre's denominator note.
function chartBeats(song) {
  const bounds = barsOf(song);
  const ticks = [];
  const barOf = [];
  const barStartBeat = [];
  for (let b = 0; b + 1 < bounds.length; b++) {
    const step = song.ticksPerQuarter * 4 / metreAt(song, bounds[b]).den;
    barStartBeat.push(ticks.length);
    for (let t = bounds[b]; t < bounds[b + 1] - 1e-9; t += step) { ticks.push(Math.round(t)); barOf.push(b); }
  }
  barStartBeat.push(ticks.length);
  ticks.push(bounds[bounds.length - 1]);
  barOf.push(bounds.length - 2);
  return { ticks, barOf, barStartBeat, bars: bounds.length - 1 };
}

// The recording's beats regridded so one grid beat = one chart beat.
function regrid(beats, k) {
  if (k >= 1) {
    const out = [];
    for (let i = 0; i < beats.length; i += k) out.push(beats[i]);
    return out;
  }
  const parts = Math.round(1 / k);
  const out = [];
  for (let i = 0; i + 1 < beats.length; i++) {
    for (let p = 0; p < parts; p++) out.push(beats[i] + (beats[i + 1] - beats[i]) * p / parts);
  }
  out.push(beats[beats.length - 1]);
  return out;
}

function nearestIndex(xs, x) {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i;
  return best;
}

export function alignChartToRecording({ song, beats, downbeats = [], anchors = [] }) {
  const rec = (Array.isArray(beats) ? beats : []).filter((t) => typeof t === 'number' && Number.isFinite(t)).sort((a, b) => a - b);
  if (rec.length < 4) return { ok: false, reasonKey: 'songs.backing.noBeat', params: {}, reason: 'Band Coach could not find a steady beat in this recording.' };
  const chart = chartBeats(song);
  const ppq = song.ticksPerQuarter;

  // Pick how many recording beats make one chart beat, from the chart's own tempo.
  const recStep = median(rec.slice(1).map((t, i) => t - rec[i]));
  const chartBeatSec = (60 / song.bpm) * ((chart.ticks[1] - chart.ticks[0]) / ppq);
  let k = 1;
  for (const r of RATIOS) if (Math.abs(Math.log(r * recStep / chartBeatSec)) < Math.abs(Math.log(k * recStep / chartBeatSec))) k = r;
  const grid = regrid(rec, k);

  // Anchor points: chart beat index -> recording second. Bar 1 defaults to the first downbeat.
  const pins = (Array.isArray(anchors) ? anchors : [])
    .filter((p) => p && Number.isInteger(p.bar) && p.bar >= 0 && p.bar < chart.bars && Number.isFinite(p.sec))
    .map((p) => ({ beat: chart.barStartBeat[p.bar], sec: p.sec }))
    .sort((a, b) => a.beat - b.beat);
  if (!pins.length || pins[0].beat !== 0) {
    const start = pins.length ? null : (downbeats.length ? downbeats[0] : grid[0]);
    if (start != null) pins.unshift({ beat: 0, sec: start });
  }
  const pinIdx = pins.map((p) => ({ beat: p.beat, sec: p.sec, g: nearestIndex(grid, p.sec) }));

  const n = chart.ticks.length;
  const sec = new Array(n);
  const flagged = new Set();
  const lastPin = pinIdx[pinIdx.length - 1];
  for (let j = 0; j < n; j++) {
    let lo = null, hi = null;
    for (const p of pinIdx) { if (p.beat <= j) lo = p; if (p.beat >= j && !hi) hi = p; }
    if (lo && hi && lo !== hi) {
      const span = hi.beat - lo.beat;
      if (hi.g - lo.g === span) sec[j] = grid[lo.g + (j - lo.beat)];
      else { sec[j] = lo.sec + (hi.sec - lo.sec) * (j - lo.beat) / span; flagged.add(chart.barOf[Math.min(j, n - 2)]); }
      if (j === lo.beat) sec[j] = lo.sec;
      if (j === hi.beat) sec[j] = hi.sec;
      continue;
    }
    const p = lo || pinIdx[0];
    const g = p.g + (j - p.beat);
    if (j === p.beat) { sec[j] = p.sec; continue; }
    if (g >= 0 && g < grid.length) { sec[j] = grid[g]; continue; }
    // Past the end of the track: allow up to one bar's worth, then refuse.
    const beatsPerBar = chart.barStartBeat[1] - chart.barStartBeat[0];
    const over = g >= grid.length ? g - (grid.length - 1) : -g;
    if (over > beatsPerBar || p !== lastPin && g >= grid.length) {
      if (g >= grid.length) {
        const coveredBars = Math.max(0, Math.floor((grid.length - 1 - pinIdx[0].g) / Math.max(1, beatsPerBar)));
        return { ok: false, reasonKey: 'songs.backing.endsEarly', params: { bars: chart.bars, covered: coveredBars }, reason: 'The recording ends before the chart does: the chart has ' + chart.bars + ' bars and the recording covers about ' + coveredBars + '.' };
      }
      return { ok: false, reasonKey: 'songs.backing.startsEarly', params: {}, reason: 'The chart starts before the recording does. Set where bar 1 is.' };
    }
    const step = g >= grid.length ? grid[grid.length - 1] - grid[grid.length - 2] : grid[1] - grid[0];
    sec[j] = g >= grid.length ? grid[grid.length - 1] + step * over : grid[0] - step * over;
    flagged.add(chart.barOf[Math.min(j, n - 2)]);
  }

  // Tempo map: one entry per chart beat, quarter-note bpm, so the clock lands on every beat.
  const intervals = [];
  for (let j = 0; j + 1 < n; j++) {
    const dt = sec[j + 1] - sec[j];
    if (!(dt > 0)) return { ok: false, reasonKey: 'songs.backing.cannotAlign', params: {}, reason: 'Band Coach could not line this chart up with the recording. Set where bar 1 is and try again.' };
    intervals.push(dt);
  }
  const entries = intervals.map((dt, j) => ({ tick: chart.ticks[j], bpm: 60 * ((chart.ticks[j + 1] - chart.ticks[j]) / ppq) / dt }));
  const tempo = [];
  for (const e of entries) if (!tempo.length || Math.abs(tempo[tempo.length - 1].bpm - e.bpm) > 1e-9) tempo.push(e);

  // Uneven beats: compare each interval with its neighbours (in beats of the same length).
  for (let j = 0; j < intervals.length; j++) {
    const len = chart.ticks[j + 1] - chart.ticks[j];
    const local = [];
    for (let i = Math.max(0, j - 4); i <= Math.min(intervals.length - 1, j + 4); i++) {
      if (i !== j) local.push(intervals[i] / ((chart.ticks[i + 1] - chart.ticks[i]) / len));
    }
    const m = median(local);
    if (m > 0 && Math.abs(intervals[j] / m - 1) > UNEVEN) flagged.add(chart.barOf[j]);
  }

  const lowBars = Array.from(flagged).filter((b) => b >= 0 && b < chart.bars).sort((a, b) => a - b);
  return {
    ok: true,
    offsetSec: sec[0],
    bpm: tempo[0].bpm,
    tempoMap: tempo.slice(1).map((e) => ({ tick: e.tick, bpm: e.bpm })),
    recordingBeatsPerChartBeat: k,
    barStartSec: chart.barStartBeat.map((j) => sec[j]),
    lowBars,
  };
}

function entriesOf(alignment) {
  return [{ tick: 0, bpm: alignment.bpm }, ...alignment.tempoMap];
}

// Where in the recording (seconds) a chart tick falls.
export function tickToRecordingSec(alignment, tick, ppq = 480) {
  return alignment.offsetSec + tickToSeconds(entriesOf(alignment), tick, ppq);
}

// The song with the recording's tempo in place of the chart's own.
export function alignedSong(song, alignment) {
  const out = { ...song, bpm: alignment.bpm };
  if (alignment.tempoMap.length) out.tempoMap = alignment.tempoMap.map((e) => ({ ...e }));
  else delete out.tempoMap;
  return out;
}
