// Play view, guitar family and keyboard (plan Part B): what the cue list adds so
// the pictures and the named strip never work a target out for themselves --
// the key's letter spelled as the staff spells it, the strings and capo a
// fretboard draws -- and the strip as a thin view over the list: one row per
// string with each block's fret, or each key's letter (and hand).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCueList } from '../../src/song/cue-list.js';
import { guideSpec } from '../../src/core/beat-cues.js';
import { staffView } from '../../src/ui/songs/step-view.js';
import { phraseSec } from '../../src/ui/songs/practice.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { arrangeFor } from '../../src/song/arrange/index.js';
import { createSongClock } from '../../src/song/clock.js';
import { barsOf } from '../../src/song/model.js';
import { starterSongs, starterFolkTunes } from '../../src/song/starter/index.js';
import { byId } from '../../src/instruments/index.js';
import { tuningFor } from '../../src/instruments/how/fretboard.js';
import { cueNames } from '../../src/song/cue-follow.js';

function lessons(song, instrument, setup = {}) {
  const partId = song.parts[0].id, plan = buildLessonPlan(song, partId, instrument), arrangement = arrangeFor(plan.fit.notes, instrument, setup, { songKey: song.key }), clock = createSongClock(song);
  return plan.steps.filter((s) => s.notes.length && s.bars).map((step) => ({
    step, plan, arrangement,
    list: (opts = {}) => buildCueList({ song, step, instrument, arrangement, fitNotes: plan.fit.notes, timed: step.bpm > 0 && !['pitches'].includes(step.kind), tickSec: (tick, origin) => phraseSec(tick, origin, step.bpm, song.ticksPerQuarter, clock), ...opts }),
  }));
}

test('keyboard: every key cue carries its letter, spelled as the staff above spells that bar', () => {
  for (const song of [...starterSongs, ...starterFolkTunes]) {
    const bars = barsOf(song);
    for (const L of lessons(song, byId.kbd)) {
      const staff = staffView(song, L.step, byId.kbd, L.arrangement);
      const perBar = staff.label.slice(staff.label.indexOf(': ') + 2).split(', ').map((b) => b.split(' ').filter(Boolean));
      for (const c of L.list().cues) {
        const bar = bars.findIndex((b, i) => c.startTick >= b && c.startTick < bars[i + 1]) - L.step.bars[0];
        if (bar < 0 || bar >= perBar.length) continue;
        for (const x of c.targets) {
          assert.equal(typeof x.letter, 'string', `${song.id}: a letter for every key`);
          assert.ok(perBar[bar].includes(x.letter), `${song.id} bar ${bar + L.step.bars[0] + 1}: ${x.letter} is how the staff spells it (${perBar[bar].join(' ')})`);
        }
      }
    }
  }
});

test('fretted: the list carries the open strings and capo the frets count from', () => {
  const [L] = lessons(starterSongs[0], byId.gtr, { capo: 2, tuning: 'drop-d', tuningMidi: tuningFor('drop-d') });
  const list = L.list();
  assert.deepEqual(list.fretboard, { tuning: tuningFor('drop-d'), capo: 2 });
  assert.equal(lessons(starterSongs[0], byId.kbd)[0].list().fretboard, undefined, 'a keyboard has no strings');
});

const sec = (tick, origin) => (tick - origin) / 480;
const song = { ticksPerQuarter: 480, metre: { num: 4, den: 4 } };
const gtrNotes = [{ start: 0, dur: 480, midi: 64 }, { start: 480, dur: 480, midi: 62 }, { start: 960, dur: 480, midi: 30 }];
const gtrList = (opts = {}) => buildCueList({
  song, step: { notes: gtrNotes, originTick: 0, bpm: 60 }, fitNotes: gtrNotes, timed: true, tickSec: sec,
  instrument: byId.gtr,
  arrangement: { family: 'fretted', capo: 0, tuningMidi: byId.gtr.tuning, placements: new Map([[0, { string: 5, fret: 0 }], [1, { string: 3, fret: 7 }]]) },
  ...opts,
});

test('the strip for a fretted step: one row per string, string 1 on top as on the tab, each block its string and fret', () => {
  const spec = guideSpec({ song, cueList: gtrList() });
  assert.equal(spec.runway, true);
  assert.deepEqual(spec.rowText, ['1 E', '2 B', '3 G', '4 D', '5 A', '6 E']);
  assert.deepEqual(spec.notes.map((n) => [n.row, n.text, n.name, !!n.open]), [[0, '0', '1:0', true], [2, '7', '3:7', false]], 'a note with no place gets no block, as the tab leaves it blank');
  assert.deepEqual(spec.notes.map((n) => n.name), gtrList().cues.flatMap(cueNames), 'the blocks are the cue list\'s names');
});

// Changed (owner's decision): left-handed flips the pictures left to right and keeps the string order,
// so the strip (string rows, time left to right) is the same for either hand.
test('the strip for a fretted step keeps string 1 on top for a left-handed player, as the fretboard does', () => {
  const spec = guideSpec({ song, cueList: gtrList(), leftHanded: true });
  assert.deepEqual(spec.rowText, ['1 E', '2 B', '3 G', '4 D', '5 A', '6 E']);
  assert.deepEqual(spec.notes.map((n) => [n.row, n.name]), [[0, '1:0'], [2, '3:7']]);
});

test('the strip names nothing on a rhythm step and shows nothing in Check', () => {
  const clap = guideSpec({ song, cueList: gtrList({ rhythmOnly: true }) });
  assert.deepEqual(clap.rows, [null]);
  assert.ok(clap.notes.every((n) => n.text === undefined && n.name === undefined), 'no fret, no string');
  assert.equal(guideSpec({ song, cueList: gtrList({ mode: 'check' }) }).runway, false);
});

test('the strip for a keyboard step: higher keys on higher rows, each block its letter, and its hand when the song has hands', () => {
  const notes = [{ start: 0, dur: 480, midi: 61 }, { start: 0, dur: 480, midi: 48 }, { start: 480, dur: 480, midi: 64 }];
  const list = buildCueList({ song: { ...song, key: { tonic: 2, mode: 'major' } }, step: { notes, originTick: 0, bpm: 60 }, fitNotes: notes, timed: true, tickSec: sec, instrument: byId.kbd, arrangement: { family: 'keys', placements: new Map([[0, { hand: 'rh', finger: 2 }], [1, { hand: 'lh', finger: 5 }], [2, { hand: 'rh', finger: 3 }]]) } });
  assert.deepEqual(list.cues[0].targets.map((x) => x.letter), ['C♯', 'C'], 'D major spells 61 as C sharp');
  const plain = guideSpec({ song, cueList: list });
  assert.deepEqual(plain.notes.map((n) => [n.row, n.text, n.name]), [[1, 'C♯', '61'], [2, 'C', '48'], [0, 'E', '64']]);
  const hands = guideSpec({ song, cueList: list, hands: true });
  assert.deepEqual(hands.notes.map((n) => n.text), ['C♯ R', 'C L', 'E R']);
});
