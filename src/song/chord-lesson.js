// Strum-along lessons: practice steps built from a song's chord changes
// (song.chords) for an instrument that can sound a chord (guitar family,
// keyboard). The step shapes and pass-rule conventions are src/song/lesson.js's
// own, so nextStep, creditFor, lesson resume and the tempo-ladder transport
// drive a chord plan the same way they drive a note plan. Each step carries
// `strum: true` so the UI knows to show chords and judge with
// src/song/strum.js instead of note by note.
//
// Per phrase (up to 4 bars): the chord shapes in order at any speed ->
// change on the beat (one strum per bar, 75% speed) -> the strum pattern at
// 55% -> a tempo ladder to full speed. Then the whole song at full speed.
//
// Pure: no DOM, no clock reads.

import { barsOf } from './model.js';
import { createSongClock } from './clock.js';
import { STRUM_MEAN_MS } from '../core/timing-windows.js';
import { chordFromSymbol, voicingFor } from './chord-chart.js';

const PHRASE_BARS = 4;
const LADDER_FRACTIONS = [0.6, 0.75, 0.9, 1.0];
const CHANGE_TEMPO_SCALE = 0.75;
const SLOW_TEMPO_SCALE = 0.55;
export const DEFAULT_PATTERN_NAME = 'Four downs';

export function canStrum(instrument) {
  return !!instrument && (instrument.family === 'fretted' || instrument.family === 'keys');
}

// A song a strum-along lesson can teach: it has chord changes that can all
// be read.
export function isChordSong(song) {
  return !!song && Array.isArray(song.chords) && song.chords.length > 0 && song.chords.every((c) => !!chordFromSymbol(c.symbol));
}

// [{ start, end, symbol, pcs }] -- each change runs to the next; the last to
// the end of the song (the song's own last bar line).
export function chordWindows(song) {
  const boundaries = barsOf(song);
  const songEnd = boundaries[boundaries.length - 1];
  const sorted = song.chords.slice().sort((a, b) => a.start - b.start);
  return sorted.map((c, i) => ({ start: c.start, end: i + 1 < sorted.length ? sorted[i + 1].start : Math.max(songEnd, c.start + 1), symbol: c.symbol, pcs: chordFromSymbol(c.symbol).pcs }));
}

function chordAt(windows, tick) {
  let cur = null;
  for (const w of windows) if (w.start <= tick) cur = w;
  return cur;
}

function eventFor(w, start, dur, dir) {
  return { start, dur, midi: null, symbol: w.symbol, pcs: w.pcs.slice(), dir, voicing: voicingFor(w.symbol) };
}

// One down-strum per counted beat of the bar (the default pattern), between
// fromTick and toTick, each with whatever chord is sounding then.
export function patternEvents(song, fromTick, toTick) {
  const windows = chordWindows(song);
  const beat = song.ticksPerQuarter * 4 / song.metre.den;
  const out = [];
  for (let t = fromTick; t < toTick; t += beat) {
    const w = chordAt(windows, t);
    if (w) out.push(eventFor(w, t, Math.min(beat, toTick - t), 'down'));
  }
  return out;
}

// One strum per chord change (and at least one per bar), held to the next.
function changeEvents(song, fromTick, toTick, boundaries) {
  const windows = chordWindows(song);
  const starts = new Set();
  windows.forEach((w) => { if (w.start >= fromTick && w.start < toTick) starts.add(w.start); });
  boundaries.forEach((b) => { if (b >= fromTick && b < toTick) starts.add(b); });
  const sorted = Array.from(starts).sort((a, b) => a - b);
  return sorted.map((s, i) => eventFor(chordAt(windows, s), s, (i + 1 < sorted.length ? sorted[i + 1] : toTick) - s, 'down'));
}

// The chords in order, repeats of the same chord folded together.
function shapeEvents(song, fromTick, toTick) {
  const out = [];
  for (const w of chordWindows(song)) {
    if (w.end <= fromTick || w.start >= toTick) continue;
    const start = Math.max(w.start, fromTick);
    const last = out[out.length - 1];
    if (last && last.symbol === w.symbol) { last.dur = Math.min(w.end, toTick) - last.start; continue; }
    out.push(eventFor(w, start, Math.min(w.end, toTick) - start, 'down'));
  }
  return out;
}

function hitRateFor(level, base) {
  const bonus = Math.min(Math.max((level || 1) - 1, 0), 5) * 0.02;
  return Math.min(0.95, Math.round((base + bonus) * 1000) / 1000);
}

export function buildChordLessonPlan(song, instrument, opts = {}) {
  if (!canStrum(instrument)) throw new Error('chord lesson: ' + (instrument ? instrument.name || instrument.id : 'this instrument') + " can't play chords");
  if (!isChordSong(song)) throw new Error('chord lesson: the song has no chords to strum');
  const level = opts.level || 1;
  const boundaries = barsOf(song);
  const bars = boundaries.length - 1;
  const clock = createSongClock(song);
  const bpmAt = (tick, scale) => Math.round(clock.bpmAt(tick) * scale);
  const steps = [];
  let pi = 0;
  for (let b = 0; b < bars; b += PHRASE_BARS, pi++) {
    const lastBar = Math.min(bars, b + PHRASE_BARS) - 1;
    const from = boundaries[b], to = boundaries[lastBar + 1];
    const barsRange = [b, lastBar];
    const common = { phraseIndex: pi, bars: barsRange, originTick: from, strum: true };
    steps.push({ ...common, kind: 'chord-shapes', bpm: 0, tempoScale: 0, notes: shapeEvents(song, from, to), passRule: { hitRate: 1, maxMeanErrorMs: null, maxExtras: null } });
    steps.push({ ...common, kind: 'chord-change', bpm: bpmAt(from, CHANGE_TEMPO_SCALE), tempoScale: CHANGE_TEMPO_SCALE, notes: changeEvents(song, from, to, boundaries), passRule: { hitRate: hitRateFor(level, 0.85), maxMeanErrorMs: STRUM_MEAN_MS['chord-change'], maxExtras: null } });
    const pattern = patternEvents(song, from, to);
    steps.push({ ...common, kind: 'phrase-slow', bpm: bpmAt(from, SLOW_TEMPO_SCALE), tempoScale: SLOW_TEMPO_SCALE, notes: pattern, passRule: { hitRate: hitRateFor(level, 0.8), maxMeanErrorMs: STRUM_MEAN_MS['phrase-slow'], maxExtras: null } });
    LADDER_FRACTIONS.forEach((f) => steps.push({ ...common, kind: 'tempo-ladder', bpm: bpmAt(from, f), tempoScale: f, notes: pattern, passRule: { hitRate: hitRateFor(level, 0.85), maxMeanErrorMs: STRUM_MEAN_MS['tempo-ladder'], maxExtras: null } }));
  }
  steps.push({ kind: 'whole', phraseIndex: null, bars: [0, bars - 1], originTick: 0, strum: true, bpm: bpmAt(0, 1), tempoScale: 1, notes: patternEvents(song, 0, boundaries[bars]), passRule: { hitRate: hitRateFor(level, 0.8), maxMeanErrorMs: STRUM_MEAN_MS.whole, maxExtras: null } });
  return {
    songId: song.id, partId: 'chords', instrumentId: instrument.id, level, chordLesson: true,
    fit: { notes: [], shiftSemitones: 0, changed: false, changes: [], unplayable: [] },
    steps,
  };
}
