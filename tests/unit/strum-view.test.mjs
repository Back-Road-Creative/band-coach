// What a strum-along step shows (src/ui/songs/strum-view.js): the chords on
// the beat with strum arrows, each chord's shape, and the next chord a beat
// before it comes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strumView, strumCue, chordShapeText, DIRECTION_NOTE } from '../../src/ui/songs/strum-view.js';
import { buildChordLessonPlan } from '../../src/song/chord-lesson.js';
import { parseChordChart, chartToSong } from '../../src/song/chord-chart.js';
import { byId } from '../../src/instruments/index.js';

const song = chartToSong(parseChordChart('G C G D'), { id: 's', title: 'S' });
const plan = buildChordLessonPlan(song, byId.gtr);

test('guitar shapes read low string to high, root in the bass', () => {
  assert.equal(chordShapeText('C', byId.gtr).text, 'x 3 2 0 1 0');
  assert.equal(chordShapeText('D', byId.gtr).text, 'x x 0 2 3 2');
  assert.equal(chordShapeText('G', byId.gtr).text, '3 2 0 0 0 3');
  assert.match(chordShapeText('C', byId.gtr).aria, /low E string not played/);
});

test('a keyboard shows the chord\'s notes instead of a fret shape', () => {
  assert.equal(chordShapeText('Am', byId.kbd).text, 'A C E');
});

test('the view lists every strum with its chord and arrow, one shape per chord, and the direction note', () => {
  const v = strumView(plan.steps[2], byId.gtr);
  assert.equal(v.cells.length, 16);
  assert.deepEqual(v.cells.slice(0, 5).map((c) => c.symbol + c.arrow), ['G↓', 'G↓', 'G↓', 'G↓', 'C↓']);
  assert.deepEqual(v.shapes.map((s) => s.symbol), ['G', 'C', 'D']);
  assert.equal(v.directionNote, DIRECTION_NOTE);
  assert.equal(DIRECTION_NOTE, "Strum direction isn't judged.");
});

test('the next chord is named one beat before it comes, never earlier', () => {
  const step = plan.steps[2]; // pattern at 55%: 4 strums a bar
  const onsetAt = (tick) => tick / 480 * 0.6; // 100 bpm at 55%
  assert.deepEqual(strumCue(step.notes, 0.1, onsetAt), { nowIndex: 0, next: null });
  // bar 1's last beat starts at tick 1440: C comes next
  assert.deepEqual(strumCue(step.notes, onsetAt(1440) + 0.05, onsetAt), { nowIndex: 3, next: 'C' });
  assert.deepEqual(strumCue(step.notes, onsetAt(960) + 0.05, onsetAt), { nowIndex: 2, next: null });
  assert.deepEqual(strumCue(step.notes, -0.5, onsetAt), { nowIndex: -1, next: 'G' });
});

// Beginners read the shape in words, string by string, low to high (fret numbers in a row were
// hard to read; reviewed on a phone screenshot, Dec 18 2026).
test('each guitar shape also reads in plain words, string by string', () => {
  assert.equal(chordShapeText('C', byId.gtr).words, 'low E not played · A fret 3 · D fret 2 · G open · B fret 1 · high E open');
  assert.equal(chordShapeText('G', byId.gtr).words, 'low E fret 3 · A fret 2 · D open · G open · B open · high E fret 3');
  assert.equal(chordShapeText('Am', byId.kbd).words, 'the notes A C E');
});
