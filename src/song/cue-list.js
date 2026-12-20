// The cue list: ONE answer, per moment of a step, to "what do I play now, what
// comes next, and what will be accepted". Built once per step; the tab, the kit
// staff, the strum view, the beat guide and the spoken text read it, so they
// cannot disagree with each other or with the judge. Only this module looks up
// where a note is played (arrangement placements, chord shapes, every fret that
// gives a pitch); tests/unit/cue-list-imports.test.mjs keeps it that way.
// Pure: no DOM; the clock is the caller's `tickSec`, the same one the judge uses.
//
// buildCueList({ song, step, instrument, arrangement, fitNotes, mode, input,
//   sharedHat, rhythmOnly, timed, tickSec, latencyMs }) -> { cues, allowed, beats, latencyMs }
// Each cue: { i, startTick, startSec, durSec, kind, targets, accepts, checkable,
// next, label } (a chord cue also has n, symbol, dir). A key target carries its
// `letter`, spelled as the staff spells it; a fretted list carries `fretboard`
// ({ tuning, capo }: the open strings and capo its frets count from). Notes sounding at one tick
// are one cue. `targets[k].n` is the note's place in step.notes. For drum, fret,
// key and pitch cues accepts[k] lists what the judge takes for targets[k]; a
// chord cue accepts the chord as a whole. startSec/durSec are null without a
// clock or on an untimed step.
import { t } from '../core/i18n.js';
import { name } from '../core/note-names.js';
import { DRUM } from '../core/drum-table.js';
import { displayNumber, fretTarget } from '../core/strings.js';
import { positionsFor } from '../instruments/how/fretboard.js';
import { chord, voicingsOnFretboard } from '../core/theory/chords.js';
import { chordFromSymbol } from './chord-chart.js';
import { spellMidi } from '../notation/spell.js';
import { writtenMidi, writtenKeyName } from './arrange/transposing.js';

// Step kinds judged by order alone, with no clock (src/ui/songs.js reads this too).
export const isTimedStep = (step) => step.kind !== 'pitches' && step.kind !== 'drum-order' && step.kind !== 'chord-shapes';

// What a microphone reports for a drum hit: a classifier kind, or null (a hit it could not name).
const MIC_REPORTS = ['kick', 'snare', 'hihat', null];

// The shape for a chord on `board` ({ tuning, capo }: frets count from the capo). Strings
// ascending (guitar): the root lowest, then no muted string above the lowest played, lowest
// position, most strings. Re-entrant (ukulele, banjo): every string played if it can be, then
// lowest position (ukulele C 0003, G 0232). A short string (banjo's 5th): open or not played.
function shapeFor(symbol, { tuning, capo = 0 }, short) {
  const c = chordFromSymbol(symbol);
  if (!c) return null;
  const at = tuning.map((m) => m + capo);
  const all = voicingsOnFretboard(chord(c.root, c.quality), at, { maxFret: 5, maxSpan: 4 }).filter((v) => !short || !v.frets[short.stringIndex]);
  if (!all.length) return null;
  const gaps = (v) => v.frets.slice(v.frets.findIndex((f) => f !== null)).filter((f) => f === null).length;
  const highest = (v) => Math.max(...v.frets.filter((f) => f !== null));
  const order = (a, b) => gaps(a) - gaps(b) || highest(a) - highest(b) || b.stringCount - a.stringCount || a.span - b.span;
  if (at.some((m, i) => i && m < at[i - 1])) return all.sort((a, b) => gaps(a) - gaps(b) || b.stringCount - a.stringCount || order(a, b))[0];
  const rooted = all.filter((v) => {
    const low = v.frets.findIndex((f) => f !== null);
    return low >= 0 && (at[low] + v.frets[low]) % 12 === c.pcs[0];
  }).sort(order);
  return rooted[0] || all[0];
}

// A chord's targets: one per string (fret, open or muted) on a fretted
// instrument with a shape, else one per note of the chord ({ pc }). null for an
// unknown symbol. `board`: the saved tuning and capo (default: the instrument's).
export function chordShape(symbol, instrument, board) {
  const c = chordFromSymbol(symbol);
  if (!c) return null;
  const tuning = instrument && instrument.family === 'fretted' && Array.isArray(instrument.tuning) ? instrument.tuning : null;
  const b = board || { tuning };
  const v = tuning && shapeFor(symbol, b, instrument.shortString);
  if (!v) return c.pcs.map((pc) => ({ pc }));
  return v.frets.map((fret, i) => ({ string: displayNumber(i, b.tuning.length), stringIndex: i, fret, open: fret === 0, muted: fret === null }));
}

export const pieceLabel = (piece) => (piece ? t(DRUM[piece].key) : t('cue.now'));
const stringLabel = (s) => t(s.muted ? 'cue.muted' : s.open ? 'cue.open' : 'cue.fret', { string: s.string, fret: s.fret });

function drumAccepts(piece, input, sharedHat) {
  if (!piece) return [null];
  const d = DRUM[piece];
  if (input === 'mic') return d.mic ? [d.mic, null] : MIC_REPORTS.slice();
  return sharedHat && d.hat ? [piece, d.hat] : [piece];
}

export function buildCueList({ song, step, instrument, arrangement, fitNotes, mode = 'learn', input = 'midi', sharedHat = false, rhythmOnly = false, timed, tickSec, latencyMs = 0 }) {
  const notes = step.notes || [];
  const origin = step.originTick || 0;
  const kit = !!(instrument && instrument.kit);
  const plain = !!rhythmOnly && !kit; // a clap: when, not what
  const isTimed = timed !== undefined ? !!timed : isTimedStep(step) && step.bpm > 0;
  const clock = isTimed && typeof tickSec === 'function' ? tickSec : null;
  const help = mode !== 'check';
  const allowed = { picture: help && !plain, names: help && !plain, runway: help && isTimed, next: help };
  const family = arrangement ? arrangement.family : instrument && instrument.family;
  const kind = kit ? 'drum' : step.strum ? 'chord' : family === 'fretted' ? 'fret' : family === 'keys' ? 'key' : 'pitch';
  const tuning = (arrangement && arrangement.tuningMidi) || (instrument && instrument.tuning) || [];
  const capo = (arrangement && arrangement.capo) || 0;
  const placeOf = (note) => {
    const index = arrangement && fitNotes ? fitNotes.indexOf(note) : -1;
    return index === -1 ? null : arrangement.placements.get(index) || null;
  };
  const sec = (tick) => (clock ? clock(tick, origin) : null);
  // The key in force at a tick, and a pitch spelled in it as the staff does (written pitch, written key).
  const keyAt = (tick) => { let k = (song && song.key) || { tonic: 0, mode: 'major' }; for (const c of (song && song.keyChanges) || []) if (c.tick <= tick) k = c; return k; };
  const letterOf = (midi, tick) => { const sp = spellMidi(writtenMidi(instrument || {}, midi), writtenKeyName(instrument || {}, keyAt(tick))); return sp.letter + ({ '#': '♯', b: '♭' }[sp.accidental] || ''); };

  function target(note, n) {
    const durSec = clock ? sec(note.start + note.dur) - sec(note.start) : null;
    if (plain) return { n, durSec };
    if (kind === 'drum') return { n, piece: note.piece || null, durSec };
    const place = placeOf(note);
    if (kind === 'fret') {
      const placed = !!place && Number.isInteger(place.string);
      return placed ? { n, durSec, ...fretTarget(tuning, place.string, place.fret, capo) } : { n, midi: note.midi, durSec, string: null, stringIndex: null, fret: null, open: false };
    }
    if (kind === 'key') {
      const hand = (place && place.hand) || note.hand || null, letter = letterOf(note.midi, note.start);
      return place && place.finger != null ? { n, midi: note.midi, durSec, hand, finger: place.finger, letter } : { n, midi: note.midi, durSec, hand, letter };
    }
    return place ? { n, midi: note.midi, durSec, place } : { n, midi: note.midi, durSec };
  }

  function accepts(tg) {
    if (plain) return ['any'];
    if (kind === 'drum') return drumAccepts(tg.piece, input, sharedHat);
    if (kind === 'fret' && input === 'mic') {
      // The mic hears a pitch, not a string: any place that gives it is right.
      return positionsFor(tg.midi, tuning, { capo, maxFret: 24, short: instrument.shortString }).map((p) => fretTarget(tuning, p.stringIndex, p.fret, capo));
    }
    return [{ midi: tg.midi }];
  }

  function label(tgs) {
    if (plain) return t('cue.now');
    if (kind === 'drum') return tgs.map((x) => pieceLabel(x.piece)).join(' + ');
    if (kind === 'fret') return tgs.map((x) => (x.fret == null ? name(x.midi, true) : stringLabel(x))).join(', ');
    return tgs.map((x) => name(x.midi, true)).join(' + ');
  }

  const byTick = new Map();
  notes.forEach((note, n) => { if (!byTick.has(note.start)) byTick.set(note.start, []); byTick.get(note.start).push(n); });
  const ticks = [...byTick.keys()].sort((a, b) => a - b);
  const cues = ticks.map((tick, i) => {
    const group = byTick.get(tick);
    const startSec = sec(tick);
    const durSec = clock ? Math.max(...group.map((n) => sec(notes[n].start + notes[n].dur))) - startSec : null;
    const base = { i, startTick: tick, startSec, durSec, kind, next: i + 1 < ticks.length ? i + 1 : null };
    if (kind === 'chord' && !plain) {
      const note = notes[group[0]], shape = chordShape(note.symbol, instrument, { tuning, capo }) || [];
      const words = shape.map((s) => (s.pc !== undefined ? name(s.pc, false) : stringLabel(s))).join(', ');
      return { ...base, n: group[0], symbol: note.symbol, dir: note.dir, targets: shape, accepts: [{ symbol: note.symbol, pcs: note.pcs }], checkable: true, label: note.symbol + ': ' + words };
    }
    const targets = group.map((n) => target(notes[n], n));
    const checkable = kind !== 'drum' || plain || targets.every((x) => x.piece && (input !== 'mic' || DRUM[x.piece].mic));
    return { ...base, targets, accepts: targets.map(accepts), checkable, label: label(targets) };
  });

  // The beat grid the strip counts and clicks on, from the same clock.
  const beats = [];
  if (clock && song && song.metre && notes.length) {
    const beatTicks = song.ticksPerQuarter * (4 / song.metre.den);
    const lastTick = Math.max(...notes.map((x) => x.start + x.dur));
    for (let tick = origin; tick < lastTick; tick += beatTicks) beats.push(sec(tick));
  }
  const fretted = kind === 'fret' || (kind === 'chord' && cues.some((c) => c.targets.some((x) => x.stringIndex !== undefined)));
  const short = instrument && instrument.shortString;
  return { cues, allowed, beats, latencyMs, ...(fretted ? { fretboard: { tuning, capo, ...(short ? { short } : {}) } } : {}) };
}
