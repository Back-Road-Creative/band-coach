// Typed chord charts: "G C G D" (one chord a bar) or "| G | C D | % |" (bar
// lines; two chords in a bar split it evenly; % repeats the bar before),
// with an optional header of a metre ("3/4") and a tempo ("100 bpm") before
// the first chord. Turns into song.chords plus a "chords" part whose notes
// sound each chord, so "Play it", the bar count and every other song view
// work on a typed chart the same as on an imported song.
//
// Pure: no DOM, no clock. Errors are plain words for the learner.

import { chord } from '../core/theory/chords.js';
import { TICKS_PER_QUARTER, SCHEMA } from './model.js';

const MAX_BARS = 400;
const QUALITY_WORDS = {
  '': 'maj', maj: 'maj', M: 'maj', m: 'min', min: 'min', '-': 'min',
  '7': '7', maj7: 'maj7', M7: 'maj7', m7: 'm7', min7: 'm7', m7b5: 'm7b5',
  dim: 'dim', '°': 'dim', dim7: 'dim7', '°7': 'dim7', aug: 'aug', '+': 'aug',
  sus: 'sus4', sus4: 'sus4', sus2: 'sus2',
};
const SYMBOL_RE = /^([A-G])([#b♯♭]?)(maj7|min7|m7b5|dim7|maj|min|dim|aug|sus2|sus4|sus|°7|M7|m7|°|M|m|7|\+|-)?(?:\/([A-G][#b♯♭]?))?$/;

// 'G', 'Am', 'D7', 'F#m', 'Bbmaj7', 'Dsus4', 'G/B' -> { symbol, root, quality, pcs }
// or null for anything else. A slash bass is kept in the symbol but not
// added to the pitch classes: it is a chord tone in every common case
// (G/B, D/F#, C/G), and the judge asks only for the chord itself.
export function chordFromSymbol(symbol) {
  if (typeof symbol !== 'string') return null;
  const m = SYMBOL_RE.exec(symbol.trim());
  if (!m) return null;
  const acc = m[2] === '♯' ? '#' : m[2] === '♭' ? 'b' : m[2];
  const quality = QUALITY_WORDS[m[3] || ''];
  if (!quality) return null;
  let built;
  try { built = chord(m[1] + acc, quality); } catch (e) { return null; }
  return { symbol: symbol.trim(), root: m[1] + acc, quality, pcs: built.pitchClasses.slice() };
}

function beatTicks(metre) { return TICKS_PER_QUARTER * 4 / metre.den; }
function barTicksOf(metre) { return metre.num * beatTicks(metre); }

const METRE_RE = /^(\d{1,2})\/(2|4|8|16)$/;
const BPM_WORDS = new Set(['bpm', 'tempo']);

// text -> { ok, errors, metre, bpm, bars: [[symbol, ...]], chords: [{ start, symbol }], totalTicks }
export function parseChordChart(text, opts = {}) {
  const errors = [];
  let metre = opts.metre || { num: 4, den: 4 };
  let bpm = Number.isFinite(opts.bpm) && opts.bpm > 0 ? opts.bpm : 90;
  const src = typeof text === 'string' ? text : '';
  const hasBarLines = src.includes('|');
  // Tokens with bar lines kept as their own token.
  const tokens = src.replace(/\|/g, ' | ').split(/\s+/).filter(Boolean);

  // Header: metre/tempo tokens before the first chord or bar line.
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    const metreMatch = METRE_RE.exec(tok);
    if (metreMatch) { metre = { num: Number(metreMatch[1]), den: Number(metreMatch[2]) }; i++; continue; }
    const lower = tok.toLowerCase();
    if (BPM_WORDS.has(lower) && /^\d{2,3}$/.test(tokens[i + 1] || '')) { bpm = Number(tokens[i + 1]); i += 2; continue; }
    if (/^\d{2,3}$/.test(tok) && (tokens[i + 1] || '').toLowerCase() === 'bpm') { bpm = Number(tok); i += 2; continue; }
    if (/^\d{2,3}bpm$/i.test(tok)) { bpm = parseInt(tok, 10); i++; continue; }
    break;
  }
  if (!(bpm >= 30 && bpm <= 300)) errors.push('The tempo has to be between 30 and 300 beats a minute.');
  if (metre.num < 1 || metre.num > 16) errors.push('A bar needs between 1 and 16 beats.');

  // Group into bars.
  const rawBars = [];
  if (hasBarLines) {
    let cur = [];
    for (; i < tokens.length; i++) {
      if (tokens[i] === '|') { if (cur.length) rawBars.push(cur); cur = []; } else cur.push(tokens[i]);
    }
    if (cur.length) rawBars.push(cur);
  } else {
    for (; i < tokens.length; i++) rawBars.push([tokens[i]]);
  }
  if (!rawBars.length) errors.push('Type at least one chord, for example: G C G D');
  if (rawBars.length > MAX_BARS) errors.push('That chart is ' + rawBars.length + ' bars long; the most it can hold is ' + MAX_BARS + '.');

  const bars = [];
  rawBars.forEach((bar, bi) => {
    const n = bi + 1;
    if (bar.length === 1 && bar[0] === '%') {
      if (!bars.length) errors.push('Bar ' + n + ' is "%" (repeat the bar before), but there is nothing before it to repeat.');
      else bars.push(bars[bars.length - 1].slice());
      return;
    }
    const symbols = [];
    bar.forEach((tok) => {
      if (tok === '%') { errors.push('Bar ' + n + ': "%" repeats a whole bar, so put it on its own between bar lines.'); return; }
      if (!chordFromSymbol(tok)) { errors.push('Bar ' + n + ': "' + tok + '" isn\'t a chord this can read. Use names like G, Am, D7, Cmaj7 or F#m.'); return; }
      symbols.push(tok);
    });
    const barTicks = barTicksOf(metre), beat = beatTicks(metre);
    if (symbols.length > 1) {
      const each = barTicks / symbols.length;
      if (!(Number.isInteger(each / beat))) {
        const fits = [];
        for (let k = 1; k <= metre.num; k++) if (metre.num % k === 0) fits.push(k);
        errors.push('Bar ' + n + ' has ' + symbols.length + ' chords. A bar of ' + metre.num + '/' + metre.den + ' can only be split evenly into ' + fits.join(', ').replace(/, (\d+)$/, ' or $1') + ' chords.');
        return;
      }
    }
    bars.push(symbols);
  });

  const barTicks = barTicksOf(metre);
  const chords = [];
  if (!errors.length) {
    bars.forEach((symbols, bi) => {
      const each = barTicks / symbols.length;
      symbols.forEach((s, k) => chords.push({ start: bi * barTicks + k * each, symbol: s }));
    });
  }
  return { ok: errors.length === 0, errors, metre, bpm, bars, chords, totalTicks: errors.length ? 0 : bars.length * barTicks };
}

// A close voicing that sounds the chord: the root between C3 and B3, then
// each chord tone above it, so "Play it" plays something a learner hears as
// the chord. Display and playback only -- the judge reads pitch classes.
export function voicingFor(symbol) {
  const c = chordFromSymbol(symbol);
  if (!c) return [];
  const rootMidi = 48 + c.pcs[0];
  return c.pcs.map((pc) => { let m = 48 + pc; while (m < rootMidi) m += 12; return m; });
}

// A parsed chart -> a song (schema song/1) with song.chords and a "chords"
// part sounding each chord for its full length.
export function chartToSong(parsed, { id, title, composer = null, licence = null, source = null, key = null } = {}) {
  if (!parsed || !parsed.ok) throw new Error('chartToSong: the chart has errors');
  const ends = parsed.chords.map((c, i) => (i + 1 < parsed.chords.length ? parsed.chords[i + 1].start : parsed.totalTicks));
  const notes = [];
  parsed.chords.forEach((c, i) => voicingFor(c.symbol).forEach((midi) => notes.push({ start: c.start, dur: Math.max(1, ends[i] - c.start), midi })));
  return {
    schema: SCHEMA, id, title: title || 'Chord chart', composer, licence, source, key,
    metre: { ...parsed.metre }, bpm: parsed.bpm, ticksPerQuarter: TICKS_PER_QUARTER,
    parts: [{ id: 'chords', name: 'Chords', role: 'inner', notes }],
    chords: parsed.chords.map((c) => ({ ...c })),
  };
}
