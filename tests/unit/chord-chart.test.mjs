// Typed chord charts (src/song/chord-chart.js): "G C G D" becomes a song a
// strum-along lesson can teach. Pure; no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chordFromSymbol, parseChordChart, chartToSong } from '../../src/song/chord-chart.js';
import { validateSong, barsOf } from '../../src/song/model.js';

test('chord symbols resolve to pitch classes', () => {
  assert.deepEqual(chordFromSymbol('G').pcs, [7, 11, 2]);
  assert.deepEqual(chordFromSymbol('Am').pcs, [9, 0, 4]);
  assert.deepEqual(chordFromSymbol('D7').pcs, [2, 6, 9, 0]);
  assert.deepEqual(chordFromSymbol('F#m').pcs, [6, 9, 1]);
  assert.deepEqual(chordFromSymbol('Bbmaj7').pcs, [10, 2, 5, 9]);
  assert.deepEqual(chordFromSymbol('Dsus4').pcs, [2, 7, 9]);
  assert.equal(chordFromSymbol('G/B').symbol, 'G/B');
  assert.deepEqual(chordFromSymbol('G/B').pcs, [7, 11, 2]);
  assert.equal(chordFromSymbol('H7'), null);
  assert.equal(chordFromSymbol(''), null);
});

test('one chord per bar when no bar lines are typed', () => {
  const r = parseChordChart('G C G D');
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.deepEqual(r.metre, { num: 4, den: 4 });
  assert.equal(r.bars.length, 4);
  assert.deepEqual(r.chords.map((c) => [c.start, c.symbol]), [[0, 'G'], [1920, 'C'], [3840, 'G'], [5760, 'D']]);
  assert.equal(r.totalTicks, 4 * 1920);
});

test('bar lines group chords; two chords split a bar evenly; % repeats a bar', () => {
  const r = parseChordChart('| G | C D | % | G |');
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.deepEqual(r.chords.map((c) => [c.start, c.symbol]), [[0, 'G'], [1920, 'C'], [2880, 'D'], [3840, 'C'], [4800, 'D'], [5760, 'G']]);
});

test('an optional header sets metre and tempo', () => {
  const r = parseChordChart('3/4 100 bpm\nG C D G');
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.deepEqual(r.metre, { num: 3, den: 4 });
  assert.equal(r.bpm, 100);
  assert.equal(r.chords[1].start, 1440);
});

test('bad input gets plain-word errors, never a half-made chart', () => {
  const unknown = parseChordChart('G H7 C');
  assert.equal(unknown.ok, false);
  assert.match(unknown.errors[0], /Bar 2.*"H7".*isn't a chord/);
  const uneven = parseChordChart('| G C D |');
  assert.equal(uneven.ok, false);
  assert.match(uneven.errors[0], /Bar 1 has 3 chords/);
  const empty = parseChordChart('   ');
  assert.equal(empty.ok, false);
  assert.match(empty.errors[0], /Type at least one chord/);
  const repeatFirst = parseChordChart('% G');
  assert.equal(repeatFirst.ok, false);
  assert.match(repeatFirst.errors[0], /nothing before it to repeat/);
});

test('a parsed chart becomes a valid song with a chords part that sounds each chord', () => {
  const r = parseChordChart('G C G D');
  const song = chartToSong(r, { id: 'typed-1', title: 'My chart' });
  const v = validateSong(song);
  assert.equal(v.ok, true, v.errors.join('; '));
  assert.equal(song.parts.length, 1);
  assert.equal(song.parts[0].id, 'chords');
  assert.deepEqual(song.chords.map((c) => c.symbol), ['G', 'C', 'G', 'D']);
  // bar 1 sounds a G chord: every G-major pitch class, and only those
  const bar1 = song.parts[0].notes.filter((n) => n.start === 0).map((n) => n.midi % 12);
  assert.deepEqual([...new Set(bar1)].sort((a, b) => a - b), [2, 7, 11]);
  assert.equal(barsOf(song).length - 1, 4);
});
