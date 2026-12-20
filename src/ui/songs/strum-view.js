// What a strum-along step shows (src/song/chord-lesson.js steps, strum: true):
// each strum in order with its chord name and a down arrow, the hand shape
// for every chord in the step (low string to high on a guitar-family
// instrument, the chord's notes on a keyboard). What comes next is the chord
// box's tag and the screen-reader line, both from the cue list (play-view.js).
//
// strumView/chordShapeText are pure (no DOM) so they are unit
// tested; renderStrumView only turns a view into elements.

import { chordFromSymbol } from '../../song/chord-chart.js';
import { buildCueList, chordShape } from '../../song/cue-list.js';
import { stringName } from '../../core/strings.js';

export const DIRECTION_NOTE = "Strum direction isn't judged.";
const ARROWS = { down: '↓', up: '↑' };
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// { text, words } for one chord: the cue list's shape (src/song/cue-list.js chordShape) on
// `board`, the list's { tuning, capo } (default: the instrument's strings), strings low to high.
export function chordShapeText(symbol, instrument, board) {
  const c = chordFromSymbol(symbol);
  if (!c) return { text: '', words: '' };
  const shape = chordShape(symbol, instrument, board);
  if (shape[0].stringIndex !== undefined) {
    const b = board || { tuning: instrument.tuning }, words = shape.map((s) => stringName(b.tuning, s.stringIndex, b.capo));
    const how = (s) => (s.muted ? 'not played' : s.open ? 'open' : 'fret ' + s.fret);
    const text = shape.map((s) => (s.muted ? 'x' : String(s.fret))).join(' ');
    // Shown on screen: each string in words, low to high (bare fret numbers in a row are hard to read).
    const said = shape.map((s, i) => words[i] + ' ' + how(s)).join(' \u00b7 ');
    return { text, words: said };
  }
  const names = c.pcs.map((pc) => NOTE_NAMES[pc]).join(' ');
  return { text: names, words: 'the notes ' + names };
}

export function strumView(step, instrument, cueList) {
  const list = cueList || buildCueList({ step, instrument }), cues = list.cues;
  const cells = cues.map((c) => ({ symbol: c.symbol, arrow: ARROWS[c.dir] || ARROWS.down, start: c.startTick }));
  const seen = [];
  cues.forEach((c) => { if (!seen.includes(c.symbol)) seen.push(c.symbol); });
  const shapes = seen.map((symbol) => ({ symbol, ...chordShapeText(symbol, instrument, list.fretboard) }));
  return { cells, shapes, directionNote: DIRECTION_NOTE };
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
    // The strum NOW (a cue index from the follower, the chord box's clock), or null.
    cue(i) {
      row.querySelectorAll('.is-now').forEach((li) => li.classList.remove('is-now'));
      const cur = row.querySelector('[data-index="' + i + '"]');
      if (cur) cur.classList.add('is-now');
    },
  };
}
