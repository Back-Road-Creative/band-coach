// What a strum-along step shows (src/song/chord-lesson.js steps, strum: true):
// each strum in order with its chord name and a down arrow, the hand shape
// for every chord in the step (low string to high on a guitar-family
// instrument, the chord's notes on a keyboard), and, while a try runs, the
// next chord named one beat before it comes.
//
// strumView/strumCue/chordShapeText are pure (no DOM) so they are unit
// tested; renderStrumView only turns a view into elements.

import { chord, voicingsOnFretboard } from '../../core/theory/chords.js';
import { chordFromSymbol } from '../../song/chord-chart.js';

export const DIRECTION_NOTE = "Strum direction isn't judged.";
const ARROWS = { down: '↓', up: '↑' };
const STRING_WORDS = ['low E', 'A', 'D', 'G', 'B', 'high E'];
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

function shapeFor(symbol, tuning) {
  const c = chordFromSymbol(symbol);
  if (!c) return null;
  const all = voicingsOnFretboard(chord(c.root, c.quality), tuning, { maxFret: 5, maxSpan: 4 });
  if (!all.length) return null;
  const rootPc = c.pcs[0];
  // Prefer the shape with the chord's own root on its lowest sounding string.
  // Among those, the strummable one: no muted string in the middle of the
  // shape (a strum can't skip it), then lowest position, then most strings.
  const gaps = (v) => { const on = v.frets.map((f) => f !== null); const lo = on.indexOf(true), hi = on.lastIndexOf(true); return on.slice(lo, hi + 1).filter((x) => !x).length; };
  const highest = (v) => Math.max(...v.frets.filter((f) => f !== null));
  const rooted = all.filter((v) => {
    const low = v.frets.findIndex((f) => f !== null);
    return low >= 0 && (tuning[low] + v.frets[low]) % 12 === rootPc;
  }).sort((a, b) => gaps(a) - gaps(b) || highest(a) - highest(b) || b.stringCount - a.stringCount || a.span - b.span);
  return rooted[0] || all[0];
}

// { text, aria } for one chord on one instrument.
export function chordShapeText(symbol, instrument) {
  const c = chordFromSymbol(symbol);
  if (!c) return { text: '', aria: '', words: '' };
  if (instrument && Array.isArray(instrument.tuning) && instrument.family === 'fretted') {
    const v = shapeFor(symbol, instrument.tuning);
    if (v) {
      const words = instrument.tuning.length === 6 ? STRING_WORDS : instrument.tuning.map((_, i) => 'string ' + (i + 1));
      const text = v.frets.map((f) => (f === null ? 'x' : String(f))).join(' ');
      const aria = symbol + ': ' + v.frets.map((f, i) => words[i] + ' string ' + (f === null ? 'not played' : f === 0 ? 'open' : 'fret ' + f)).join(', ');
      // Shown on screen: each string in words, low to high (bare fret numbers in a row are hard to read).
      const said = v.frets.map((f, i) => words[i] + ' ' + (f === null ? 'not played' : f === 0 ? 'open' : 'fret ' + f)).join(' \u00b7 ');
      return { text, aria, words: said };
    }
  }
  const names = c.pcs.map((pc) => NOTE_NAMES[pc]).join(' ');
  return { text: names, aria: symbol + ': the notes ' + names, words: 'the notes ' + names };
}

export function strumView(step, instrument) {
  const cells = step.notes.map((n) => ({ symbol: n.symbol, arrow: ARROWS[n.dir] || ARROWS.down, start: n.start }));
  const seen = [];
  step.notes.forEach((n) => { if (!seen.includes(n.symbol)) seen.push(n.symbol); });
  const shapes = seen.map((symbol) => ({ symbol, ...chordShapeText(symbol, instrument) }));
  return { cells, shapes, directionNote: DIRECTION_NOTE, timed: step.bpm > 0 };
}

// Which strum is sounding at tSec (seconds from the phrase's zero), and the
// next chord's name only during the last beat before it changes.
export function strumCue(events, tSec, onsetAt) {
  let nowIndex = -1;
  events.forEach((e, i) => { if (onsetAt(e.start) <= tSec) nowIndex = i; });
  if (nowIndex < 0) return { nowIndex: -1, next: events.length ? events[0].symbol : null };
  const cur = events[nowIndex], after = events[nowIndex + 1];
  if (!after || after.symbol === cur.symbol) return { nowIndex, next: null };
  const beatSec = onsetAt(after.start) - onsetAt(cur.start);
  const untilChange = onsetAt(after.start) - tSec;
  return { nowIndex, next: untilChange <= beatSec + 1e-9 ? after.symbol : null };
}

export function renderStrumView(container, view) {
  const wrap = document.createElement('div');
  wrap.className = 'panel-songs-view panel-songs-strum';
  wrap.setAttribute('data-view', 'strum');
  const row = document.createElement('ol');
  row.className = 'panel-songs-strum-row';
  view.cells.forEach((c, i) => {
    const li = document.createElement('li');
    li.className = 'panel-songs-strum-cell';
    li.dataset.index = String(i);
    li.textContent = c.symbol + ' ' + c.arrow;
    li.setAttribute('aria-label', c.symbol + ', strum down');
    row.appendChild(li);
  });
  wrap.appendChild(row);
  const next = document.createElement('p');
  next.className = 'panel-songs-strum-next';
  next.setAttribute('aria-live', 'polite');
  wrap.appendChild(next);
  const shapes = document.createElement('ul');
  shapes.className = 'panel-songs-strum-shapes';
  view.shapes.forEach((s) => {
    const li = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = s.symbol + ':';
    li.appendChild(name);
    li.appendChild(document.createTextNode(' ' + s.words));
    shapes.appendChild(li);
  });
  wrap.appendChild(shapes);
  const note = document.createElement('p');
  note.className = 'panel-songs-strum-note';
  note.textContent = view.directionNote;
  wrap.appendChild(note);
  container.appendChild(wrap);
  return {
    el: wrap,
    // Live cue while a try runs: highlight the strum now, name the chord coming next.
    cue({ nowIndex, next: nextSymbol }) {
      row.querySelectorAll('.is-now').forEach((li) => li.classList.remove('is-now'));
      const cur = row.querySelector('[data-index="' + nowIndex + '"]');
      if (cur) cur.classList.add('is-now');
      next.textContent = nextSymbol ? 'Next: ' + nextSymbol : '';
    },
  };
}
