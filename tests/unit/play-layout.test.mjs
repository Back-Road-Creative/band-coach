// Play view geometry for the guitar family and keyboard (plan Part B): which
// frets the fretboard shows, how a chord box is laid out, which keys the
// keyboard strip covers, and where the tab puts each note. Pure, so every rule
// a beginner relies on ("never cut off", "spread by time", "base fret named")
// is checked without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fretWindow, chordBox, keyRange, tabLayout } from '../../src/ui/songs/play-layout.js';

test('fretWindow: a low phrase shows the nut and the first frets, at least four, never past the span', () => {
  assert.deepEqual(fretWindow([1, 3, 5]), { lo: 1, hi: 6 }, 'one fret of room past the highest');
  assert.deepEqual(fretWindow([]), { lo: 1, hi: 4 }, 'open strings only: four frets for context');
  assert.deepEqual(fretWindow([2]), { lo: 1, hi: 4 });
  assert.deepEqual(fretWindow([8]), { lo: 1, hi: 8 }, 'reaches the span exactly, no more');
});

test('fretWindow: a high phrase moves the window up and still shows every fret it needs', () => {
  assert.deepEqual(fretWindow([5, 7, 10]), { lo: 4, hi: 11 }, 'one fret of room below the lowest');
  const w = fretWindow([1, 12]);
  assert.ok(w.lo <= 1 && w.hi >= 12, 'a stretch wider than the span is shown whole: never cut off');
});

test('fretWindow: the capo is always in the window, and a window that already fits is kept', () => {
  assert.deepEqual(fretWindow([4], 8, null, 3), { lo: 1, hi: 5 }, 'capo 3, a note one fret above it: the capo bar is on screen');
  assert.deepEqual(fretWindow([], 8, null, 5), { lo: 1, hi: 6 }, 'open strings under a capo at 5: the capo is still shown');
  assert.deepEqual(fretWindow([9, 10], 8, { lo: 4, hi: 11 }), { lo: 4, hi: 11 }, 'no jump while the notes fit');
  assert.deepEqual(fretWindow([12], 8, { lo: 1, hi: 8 }), { lo: 6, hi: 13 }, 'moves once a note falls outside, with one fret of room past it');
});

test('chordBox: open chords sit on the nut; O, X and dots come from the targets', () => {
  const g = [3, 2, 0, 0, 0, 3].map((fret, i) => ({ stringIndex: i, fret, open: fret === 0, muted: false }));
  const box = chordBox(g);
  assert.equal(box.base, 1);
  assert.equal(box.rows, 4);
  assert.deepEqual(box.strings.map((s) => s.mark), [null, null, 'o', 'o', 'o', null]);
  assert.deepEqual(box.strings.map((s) => s.row), [3, 2, null, null, null, 3]);
  const d = [null, null, 0, 2, 3, 2].map((fret, i) => ({ stringIndex: i, fret, open: fret === 0, muted: fret === null }));
  assert.deepEqual(chordBox(d).strings.map((s) => s.mark), ['x', 'x', 'o', null, null, null]);
});

test('chordBox: a shape up the neck names its base fret and keeps every dot inside the box', () => {
  const box = chordBox([5, 7, 7, 6, 5, 5].map((fret, i) => ({ stringIndex: i, fret, open: false, muted: false })));
  assert.equal(box.base, 5);
  assert.deepEqual(box.strings.map((s) => s.row), [1, 3, 3, 2, 1, 1]);
  assert.equal(chordBox([{ pc: 0 }, { pc: 4 }]), null, 'a keyboard chord has no box');
});

test('keyRange: whole keyboard groups around the notes, at least eight white keys', () => {
  const r = keyRange([64, 62, 60]);
  assert.equal(r.lo, 60, 'starts on a C or an F');
  assert.ok([4, 11].includes(r.hi % 12), 'ends on an E or a B');
  let whites = 0;
  for (let m = r.lo; m <= r.hi; m++) if ([0, 2, 4, 5, 7, 9, 11].includes(m % 12)) whites++;
  assert.ok(whites >= 8, `${whites} white keys`);
  const wide = keyRange([48, 76]);
  assert.ok(wide.lo <= 48 && wide.hi >= 76, 'every note is on the strip');
});

test('tabLayout: notes are spread across the width by time, in order, never closer than the gap', () => {
  const xs = tabLayout([0, 480, 960, 1920], { left: 20, right: 320, minGap: 24 });
  assert.deepEqual(xs.map((p) => p.row), [0, 0, 0, 0]);
  assert.equal(xs[0].x, 20);
  assert.equal(xs[3].x, 320, 'the last note reaches the right edge');
  assert.ok(Math.abs(xs[1].x - 95) < 1e-9 && Math.abs(xs[2].x - 170) < 1e-9, 'x follows the time between notes');
  const dense = tabLayout([0, 10, 20, 30, 1000], { left: 20, right: 320, minGap: 24 });
  for (let i = 1; i < dense.length; i++) assert.ok(dense[i].x - dense[i - 1].x >= 24 - 1e-9, 'close notes are pushed apart');
});

test('tabLayout: a long phrase wraps into rows; a short last row keeps the same spacing', () => {
  const ticks = Array.from({ length: 16 }, (_, i) => i * 120);
  const xs = tabLayout(ticks, { left: 20, right: 330, minGap: 24 });
  assert.ok(Math.max(...xs.map((p) => p.row)) >= 1, 'sixteen notes at 24 px do not fit one row of 310 px');
  for (const p of xs) assert.ok(p.x >= 20 && p.x <= 330, `x ${p.x} stays inside`);
  const row0 = xs.filter((p) => p.row === 0), last = xs.filter((p) => p.row === Math.max(...xs.map((q) => q.row)));
  const gap0 = row0[1].x - row0[0].x, gapLast = last.length > 1 ? last[1].x - last[0].x : gap0;
  assert.ok(Math.abs(gap0 - gapLast) < 1e-9, 'the last row is not stretched to fill the width');
  assert.deepEqual(tabLayout([], {}), []);
});

test('tabLayout with bar lines: rows hold whole bars, x follows the time inside the bars, and each bar line is placed', () => {
  // Four bars of four quarters (480 ticks each); thirteen fit a row at 24 px, so two bars to a row.
  const ticks = Array.from({ length: 16 }, (_, i) => i * 480), bars = [0, 1920, 3840, 5760, 7680];
  const out = tabLayout(ticks, { left: 30, right: 330, minGap: 24, bars });
  assert.deepEqual(out.map((p) => p.row), [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1], 'a row never splits a bar');
  const gaps = out.slice(1, 8).map((p, k) => p.x - out[k].x);
  assert.ok(gaps.every((g) => Math.abs(g - gaps[0]) < 1e-9), 'even quarters are evenly spaced');
  assert.ok(Math.abs(out[8].x - 30) < 1e-9, 'a new row starts at the left');
  assert.deepEqual(out.lines.map((l) => [l.row, Math.round(l.x)]), [[0, 168], [0, 342], [1, 168], [1, 342]], 'a bar line half a gap before each bar\'s first beat and after the row');
  const rest = tabLayout([0, 960], { left: 30, right: 330, minGap: 24, bars: [0, 1920] });
  assert.equal(rest[1].x, 180, 'a note after a rest sits where its beat falls');
});

test('tabLayout with bar lines: a bar with more notes than a row holds falls back to rows by count, so nothing runs off the edge', () => {
  const ticks = Array.from({ length: 16 }, (_, i) => i * 120);
  const out = tabLayout(ticks, { left: 30, right: 316, minGap: 24, bars: [0, 1920] });
  assert.ok(Math.max(...out.map((p) => p.row)) >= 1, 'sixteen notes in one bar wrap');
  for (const p of out) assert.ok(p.x >= 30 && p.x <= 316, `x ${p.x} stays inside`);
  assert.deepEqual(out.lines, [], 'no bar lines when the bar does not fit a row');
});
