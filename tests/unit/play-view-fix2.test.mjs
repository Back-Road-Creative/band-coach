// Fix pass 2 (guitar, keys, chords), the pure parts:
// 1. One string-label rule: a string is named by the note it sounds with the capo on
//    (what Practice always showed); the fretboard, the strip rows, the tab and the chord words use it.
// 2. Chord shapes follow the capo and the tuning, in the cue list (one place).
// 3. Re-entrant tunings (ukulele, banjo): the standard shapes, not a root-in-the-bass search.
// 6. An untimed "in order" step: NOW is the first cue the judge's forward search has not found.
// 7. A key still held from an earlier cue (heldAt).
// 18. Banjo: the short 5th string is played open only (it has no frets 1 to 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stringLabel, stringName } from '../../src/core/strings.js';
import { buildCueList, chordShape } from '../../src/song/cue-list.js';
import { orderCue, heldAt } from '../../src/song/cue-follow.js';
import { guideSpec } from '../../src/core/beat-cues.js';
import { tabView } from '../../src/ui/songs/step-view.js';
import { strumView } from '../../src/ui/songs/strum-view.js';
import { buildChordLessonPlan } from '../../src/song/chord-lesson.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { arrangeFor } from '../../src/song/arrange/index.js';
import { chordFromSymbol } from '../../src/song/chord-chart.js';
import { createSongClock } from '../../src/song/clock.js';
import { phraseSec } from '../../src/ui/songs/practice.js';
import { instrumentSetup } from '../../src/ui/fingerings/setup.js';
import { positionsFor } from '../../src/instruments/how/fretboard.js';
import { judgePitch } from '../../src/core/judge.js';
import { starterSongs, starterFolkTunes, starterChordCharts } from '../../src/song/starter/index.js';
import { byId } from '../../src/instruments/index.js';

const GTR = byId.gtr.tuning, DROP_D = [38, 45, 50, 55, 59, 64];
const setupOf = (inst, entry) => instrumentSetup(inst, { fingeringsStore: { byInstrument: { [inst.id]: entry } }, prefs: {} });
function lessons(song, inst, setup, strum) {
  const plan = strum ? buildChordLessonPlan(song, inst) : buildLessonPlan(song, song.parts[0].id, inst);
  const arrangement = arrangeFor(plan.fit.notes, inst, setup, { songKey: song.key }), clock = createSongClock(song);
  return plan.steps.filter((s) => s.notes.length).map((step) => ({ step, arrangement, plan, list: buildCueList({ song, step, instrument: inst, arrangement, fitNotes: plan.fit.notes, tickSec: (tick, o) => phraseSec(tick, o, step.bpm, song.ticksPerQuarter, clock) }) }));
}

test('1. a string is labelled by the note it sounds with the capo on', () => {
  assert.equal(stringLabel(GTR, 0, 0), '6 E');
  assert.equal(stringLabel(GTR, 0, 2), '6 F♯', 'capo 2: the low string sounds F sharp');
  assert.equal(stringLabel(DROP_D, 0, 2), '6 E', 'drop D, capo 2: D two frets up');
  assert.equal(stringLabel(GTR, 5, 2), '1 F♯');
  assert.equal(stringName(GTR, 0, 0), 'low E');
  assert.equal(stringName(GTR, 0, 2), 'low F♯');
  assert.equal(stringName(GTR, 3, 2), 'A');
});

test('1. the strip rows and the tab name the strings by the same rule', () => {
  const setup = setupOf(byId.gtr, { capo: 2, tuning: 'drop-d' });
  const { list, step, arrangement, plan } = lessons(starterSongs[0], byId.gtr, setup).find((l) => l.step.kind === 'phrase-slow');
  const spec = guideSpec({ song: starterSongs[0], cueList: list });
  assert.deepEqual(spec.rowText, ['1 F♯', '2 C♯', '3 A', '4 E', '5 B', '6 E']);
  const names = tabView(step, arrangement, byId.gtr, plan.fit.notes, list).rows[0].primitives.filter((p) => p.type === 'line').map((p) => p.name);
  assert.deepEqual(names, ['F♯', 'C♯', 'A', 'E', 'B', 'E']);
});

// Every string played sounds a note of the chord, every note of the chord is there, the root is the
// lowest note (guitar), no muted string inside the shape, and it fits a hand (four frets, fifth fret at most).
function assertPlayable(cue, board, where) {
  const c = chordFromSymbol(cue.symbol), on = cue.targets.filter((s) => !s.muted);
  const pitch = (s) => board.tuning[s.stringIndex] + board.capo + s.fret;
  for (const s of on) assert.ok(c.pcs.includes(pitch(s) % 12), `${where}: string ${s.string} fret ${s.fret} is in ${cue.symbol}`);
  for (const pc of c.pcs) assert.ok(on.some((s) => pitch(s) % 12 === pc), `${where}: ${cue.symbol} has all its notes`);
  assert.equal(Math.min(...on.map(pitch)) % 12, c.pcs[0], `${where}: ${cue.symbol} has its root lowest`);
  const lo = cue.targets.findIndex((s) => !s.muted);
  assert.ok(cue.targets.slice(lo).every((s) => !s.muted), `${where}: muted strings only on the low side`);
  const fretted = on.filter((s) => s.fret > 0).map((s) => s.fret);
  if (fretted.length) assert.ok(Math.max(...fretted) <= 5 && Math.max(...fretted) - Math.min(...fretted) <= 4, `${where}: ${cue.symbol} fits a hand`);
}

test('2. chord shapes follow the capo and an alternate tuning, on both chord charts; the words name the same frets', () => {
  let checked = 0;
  for (const entry of [{ capo: 2 }, { tuning: 'drop-d' }, { capo: 2, tuning: 'drop-d' }]) {
    const setup = setupOf(byId.gtr, entry);
    for (const song of starterChordCharts) {
      for (const { list, step } of lessons(song, byId.gtr, setup, true)) {
        assert.deepEqual(list.fretboard, { tuning: setup.tuningMidi, capo: setup.capo }, 'a chord list says what its frets count from');
        const view = strumView(step, byId.gtr, list);
        for (const cue of list.cues) {
          assertPlayable(cue, list.fretboard, `${song.title} ${JSON.stringify(entry)}`);
          assert.equal(view.shapes.find((s) => s.symbol === cue.symbol).text, cue.targets.map((s) => (s.muted ? 'x' : String(s.fret))).join(' '), 'the words are the box');
          checked++;
        }
      }
    }
  }
  assert.ok(checked > 100, String(checked));
  // capo 2: the fingers make a G shape for a sounding A
  assert.deepEqual(chordShape('A', byId.gtr, { tuning: GTR, capo: 2 }).map((s) => s.fret), [3, 2, 0, 0, 0, 3]);
  // no setup given: as before
  assert.deepEqual(chordShape('C', byId.gtr).map((s) => s.fret), [null, 3, 2, 0, 1, 0]);
});

test('2. a capo changes the words too: strings named by the capo note', () => {
  const setup = setupOf(byId.gtr, { capo: 2 });
  const { list, step } = lessons(starterChordCharts[0], byId.gtr, setup, true)[0];
  assert.match(strumView(step, byId.gtr, list).shapes[0].words, /^low F♯ /);
});

test('3. ukulele (re-entrant G): the standard shapes, in G-C-E-A order', () => {
  const frets = (s) => chordShape(s, byId.uke).map((x) => x.fret);
  assert.deepEqual(frets('C'), [0, 0, 0, 3]);
  assert.deepEqual(frets('G'), [0, 2, 3, 2]);
  assert.deepEqual(frets('F'), [2, 0, 1, 0]);
  assert.deepEqual(frets('Am'), [2, 0, 0, 0]);
  assert.deepEqual(frets('D'), [2, 2, 2, 0]);
  assert.deepEqual(frets('G7'), [0, 2, 1, 2]);
});

const BANJO = byId['banjo-5-string'];
test('18. banjo: the short 5th string is only ever played open (it has no frets 1 to 5)', () => {
  assert.deepEqual(BANJO.shortString, { stringIndex: 0, from: 5 });
  assert.deepEqual(positionsFor(69, BANJO.tuning, { maxFret: 24, short: BANJO.shortString }).map((p) => p.stringIndex), [4, 3, 2, 1], 'A4: not "5th string, fret 2"');
  assert.equal(positionsFor(67, BANJO.tuning, { short: BANJO.shortString })[0].stringIndex, 0, 'G4 open on the 5th string');
  let notes = 0;
  for (const song of [...starterSongs, ...starterFolkTunes]) {
    for (const { list } of lessons(song, BANJO, {})) {
      for (const c of list.cues) for (const x of c.targets) if (x.stringIndex === 0) { assert.equal(x.fret, 0, `${song.title}: the 5th string open`); notes++; }
    }
  }
  assert.ok(notes > 0, 'the open 5th string is still used');
  for (const s of ['G', 'C', 'D', 'D7', 'Em']) assert.ok([0, null].includes(chordShape(s, BANJO)[0].fret), `${s}: 5th string open or not played`);
});

test('6. untimed in-order step: NOW is the first cue the forward search has not found; a wrong note is skipped', () => {
  const cues = [60, 62, 64, 62].map((m, i) => ({ i, kind: 'key', targets: [{ n: i, midi: m }] }));
  const same = (heard, want) => judgePitch({ heardMidi: heard, targetMidi: want, policy: 'exact' }).ok;
  const at = (...midis) => orderCue(cues, midis.map((midi) => ({ midi })), same);
  assert.equal(at(), 0);
  assert.equal(at(60), 1);
  assert.equal(at(60, 61), 1, 'a wrong note does not move NOW');
  assert.equal(at(60, 61, 62), 2);
  assert.equal(at(60, 62, 64, 62), 4, 'all found: past the end');
  const chord = [{ i: 0, kind: 'key', targets: [{ midi: 48 }, { midi: 64 }] }, { i: 1, kind: 'key', targets: [{ midi: 62 }] }];
  assert.equal(orderCue(chord, [{ midi: 64 }], same), 0, 'a chord waits for all its notes');
  assert.equal(orderCue(chord, [{ midi: 64 }, { midi: 48 }], same), 1);
});

test('7. heldAt: keys still sounding from an earlier cue when this one starts', () => {
  const cues = [
    { i: 0, startSec: 0, targets: [{ midi: 64, durSec: 0.5 }, { midi: 48, durSec: 2 }] },
    { i: 1, startSec: 0.5, targets: [{ midi: 64, durSec: 0.5 }] },
    { i: 2, startSec: 1, targets: [{ midi: 65, durSec: 0.5 }] },
    { i: 3, startSec: 2, targets: [{ midi: 67, durSec: 0.5 }] },
  ];
  assert.deepEqual(heldAt(cues, 1).map((x) => x.midi), [48]);
  assert.deepEqual(heldAt(cues, 2).map((x) => x.midi), [48]);
  assert.deepEqual(heldAt(cues, 3), [], 'it ended as cue 3 started');
  assert.deepEqual(heldAt(cues, null), []);
  assert.deepEqual(heldAt([{ startSec: null, targets: [{ midi: 60, durSec: null }] }, { startSec: null, targets: [] }], 1), [], 'untimed: nothing held');
});
