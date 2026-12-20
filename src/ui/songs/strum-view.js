// What a strum-along step shows (src/song/chord-lesson.js steps, strum: true):
// each strum in order with its chord name and a down arrow, the hand shape
// for every chord in the step (low string to high on a guitar-family
// instrument, the chord's notes on a keyboard), and, while a try runs, the
// next chord named one beat before it comes.
//
// strumView/strumCue/chordShapeText are pure (no DOM) so they are unit
// tested; renderStrumView only turns a view into elements.

import { chordFromSymbol } from '../../song/chord-chart.js';
import { buildCueList, chordShape } from '../../song/cue-list.js';
import { stringName } from '../../core/strings.js';

export const DIRECTION_NOTE = "Strum direction isn't judged.";
const ARROWS = { down: '↓', up: '↑' };
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// { text, aria } for one chord on one instrument.
// The shape is the cue list's (src/song/cue-list.js chordShape), so the words
// and the cue list cannot name different frets. Strings read by name, low to high.
export function chordShapeText(symbol, instrument) {
  const c = chordFromSymbol(symbol);
  if (!c) return { text: '', aria: '', words: '' };
  const shape = chordShape(symbol, instrument);
  if (shape[0].stringIndex !== undefined) {
    const words = shape.map((s) => stringName(instrument.tuning, s.stringIndex));
    const how = (s) => (s.muted ? 'not played' : s.open ? 'open' : 'fret ' + s.fret);
    const text = shape.map((s) => (s.muted ? 'x' : String(s.fret))).join(' ');
    const aria = symbol + ': ' + shape.map((s, i) => words[i] + ' string ' + how(s)).join(', ');
    // Shown on screen: each string in words, low to high (bare fret numbers in a row are hard to read).
    const said = shape.map((s, i) => words[i] + ' ' + how(s)).join(' \u00b7 ');
    return { text, aria, words: said };
  }
  const names = c.pcs.map((pc) => NOTE_NAMES[pc]).join(' ');
  return { text: names, aria: symbol + ': the notes ' + names, words: 'the notes ' + names };
}

export function strumView(step, instrument, cueList) {
  const cues = (cueList || buildCueList({ step, instrument })).cues;
  const cells = cues.map((c) => ({ symbol: c.symbol, arrow: ARROWS[c.dir] || ARROWS.down, start: c.startTick }));
  const seen = [];
  cues.forEach((c) => { if (!seen.includes(c.symbol)) seen.push(c.symbol); });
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
