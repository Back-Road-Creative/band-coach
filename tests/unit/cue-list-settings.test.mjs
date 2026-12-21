// Part A settings test: left-handed, capo, alternate tuning, speed, hidden
// drums, language and a learned pad map change the cues consistently, and only
// in the way each setting should.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCueList } from '../../src/song/cue-list.js';
import { tabView } from '../../src/ui/songs/step-view.js';
import { judgeAttempt, phraseSec } from '../../src/ui/songs/practice.js';
import { atSpeed } from '../../src/ui/songs/my-speed.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { arrangeFor } from '../../src/song/arrange/index.js';
import { createSongClock } from '../../src/song/clock.js';
import { starterSongs, starterGrooves } from '../../src/song/starter/index.js';
import { positionsFor, DROP_D } from '../../src/instruments/how/fretboard.js';
import { drawIndex } from '../../src/core/strings.js';
import { learnPad, kitNoteFor, sanitizeKitPrefs, LEARN_VERSION } from '../../src/instruments/how/kit-presets.js';
import { kitLayout } from '../../src/instruments/how/drum-kit.js';
import { pieceForMidi, PIECES } from '../../src/instruments/drum-kit.js';
import { setLocale, registerLocale, en as EN } from '../../src/core/i18n.js';
import { byId } from '../../src/instruments/index.js';

const song = starterSongs[0];
const groove = starterGrooves[0];
function cuesFor(sng, instrument, setup = {}, extra = {}) {
  const plan = buildLessonPlan(sng, sng.parts[0].id, instrument);
  const arrangement = arrangeFor(plan.fit.notes, instrument, setup, { songKey: sng.key });
  const step = plan.steps.find((s) => s.kind === 'whole');
  const clock = createSongClock(sng);
  const bpm = atSpeed(step.bpm, extra.speed || 100);
  const tickSec = (tick, origin) => phraseSec(tick, origin, bpm, sng.ticksPerQuarter, clock);
  return { plan, arrangement, step, bpm, clock, list: buildCueList({ song: sng, step, instrument, arrangement, fitNotes: plan.fit.notes, tickSec, ...extra }) };
}
const targetsOf = (list) => list.cues.flatMap((c) => c.targets);
const strip = (list) => list.cues.map(({ label, ...rest }) => rest);

test('left-handed changes only the drawing order: same strings, frets and drums', () => {
  const { list, arrangement } = cuesFor(song, byId.gtr);
  for (const t of targetsOf(list).filter((x) => x.fret != null)) {
    const mirrored = positionsFor(t.midi, arrangement.tuningMidi, { leftHanded: true }).find((p) => p.stringIndex === t.stringIndex && p.fret === t.fret);
    assert.ok(mirrored, 'the cue\'s place exists for a left-handed player');
    assert.equal(mirrored.displayIndex, drawIndex(t.stringIndex, 6, true));
  }
  const right = kitLayout({}), left = kitLayout({ leftHanded: true });
  assert.deepEqual(left.map((p) => [p.id, p.y]), right.map((p) => [p.id, p.y]), 'the kit mirrors left to right only');
});

test('a capo moves every fret down by its size; every shown fret still sounds the written note', () => {
  const open = cuesFor(song, byId.gtr), capo2 = cuesFor(song, byId.gtr, { capo: 2 });
  assert.equal(capo2.arrangement.capo, 2);
  const a = targetsOf(open.list), b = targetsOf(capo2.list);
  assert.deepEqual(b.map((t) => t.midi), a.map((t) => t.midi), 'the notes do not change');
  let moved = 0;
  b.forEach((t, k) => {
    if (t.fret == null) return;
    assert.equal(byId.gtr.tuning[t.stringIndex] + 2 + t.fret, t.midi);
    if (a[k].fret != null && a[k].stringIndex === t.stringIndex) { assert.equal(t.fret, a[k].fret - 2); moved++; }
  });
  assert.ok(moved > 0);
  assert.match(tabView(capo2.step, capo2.arrangement, byId.gtr, capo2.plan.fit.notes).label, /^Tab, capo 2:/);
});

test('an alternate tuning: frets count from the tuned strings (drop D: low D is string 6 open)', () => {
  const notes = [{ start: 0, dur: 480, midi: 38 }];
  const arrangement = arrangeFor(notes, byId.gtr, { tuning: 'drop-d', tuningMidi: DROP_D });
  const t = buildCueList({ step: { notes }, instrument: byId.gtr, arrangement, fitNotes: notes }).cues[0].targets[0];
  assert.deepEqual([t.string, t.fret, t.open], [6, 0, true]);
  const mic = buildCueList({ step: { notes }, instrument: byId.gtr, arrangement, fitNotes: notes, input: 'mic' }).cues[0].accepts[0];
  assert.ok(mic.some((p) => p.stringIndex === 0 && p.fret === 0), 'a microphone accepts the open low D the tuning gives');
  for (const p of mic) assert.equal(DROP_D[p.stringIndex] + p.fret, 38);
  const { list } = cuesFor(song, byId.gtr, { tuning: 'drop-d', tuningMidi: DROP_D });
  for (const x of targetsOf(list)) if (x.fret != null) assert.equal(DROP_D[x.stringIndex] + x.fret, x.midi);
});

test('speed scales every cue time and length, and nothing else', () => {
  const full = cuesFor(song, byId.gtr), half = cuesFor(song, byId.gtr, {}, { speed: 50 });
  assert.equal(half.bpm * 2, full.bpm);
  half.list.cues.forEach((c, i) => {
    assert.ok(Math.abs(c.startSec - 2 * full.list.cues[i].startSec) < 1e-9);
    assert.ok(Math.abs(c.durSec - 2 * full.list.cues[i].durSec) < 1e-9);
  });
  assert.deepEqual(targetsOf(half.list).map(({ durSec, ...t }) => t), targetsOf(full.list).map(({ durSec, ...t }) => t));
});

test('hidden drums: the cues still ask for them, and the kit picture brings each one back', () => {
  const { list } = cuesFor(groove, byId['drum-kit']);
  const pieces = [...new Set(targetsOf(list).map((t) => t.piece))];
  const prefs = { hiddenPieces: PIECES.map((p) => p.id) };
  const drawn = kitLayout(prefs, pieces).map((p) => p.id);
  for (const p of pieces) assert.ok(drawn.includes(p), p + ' is drawn though hidden');
});

// English is the only language that ships; a registered table stands in for one added later.
test('the string table changes the spoken labels and nothing else', () => {
  const en = cuesFor(groove, byId['drum-kit']).list, enG = cuesFor(song, byId.gtr).list;
  registerLocale('xx', Object.fromEntries(Object.entries(EN).filter(([k]) => k.startsWith('cue.') || k.startsWith('kit.piece.')).map(([k, v]) => [k, 'XX ' + v])));
  setLocale('xx');
  try {
    const xx = cuesFor(groove, byId['drum-kit']).list, xxG = cuesFor(song, byId.gtr).list;
    assert.deepEqual(strip(xx), strip(en));
    assert.deepEqual(strip(xxG), strip(enG));
    assert.notEqual(xx.cues[0].label, en.cues[0].label);
    assert.match(xxG.cues.find((c) => c.targets[0].fret != null).label, /^XX String /);
  } finally { setLocale('en'); }
  assert.match(enG.cues.find((c) => c.targets[0].fret != null).label, /^String /);
});

test('a learned pad map (non-GM notes) gives the same cues and the same 100% judging', () => {
  const { list, step, bpm, clock } = cuesFor(groove, byId['drum-kit']);
  // A kit whose pads send 60, 61, ... in table order, taught with Hit each pad; one GM note (38) re-taught as the high tom.
  let map = {};
  PIECES.forEach((p, i) => { map = learnPad(map, p.id, 60 + i); });
  map = learnPad(map, 'tom-high', 38);
  const raw = sanitizeKitPrefs({ learnVersion: LEARN_VERSION, midiMaps: { Pads: map } });
  const noteFor = (piece) => Number(Object.keys(raw.midiMaps.Pads).find((n) => raw.midiMaps.Pads[n] === piece));
  assert.equal(pieceForMidi(kitNoteFor(raw, 'Pads', 38)), 'tom-high');
  const events = list.cues.flatMap((c) => c.targets.map((t) => ({ piece: pieceForMidi(kitNoteFor(raw, 'Pads', noteFor(t.piece))), atSec: c.startSec, source: 'midi' })));
  const r = judgeAttempt(step.notes, events, { bpm, ticksPerQuarter: groove.ticksPerQuarter, originTick: step.originTick, clock, percussion: true });
  assert.equal(r.hitRate, 1);
  assert.equal(r.pieceRate, 1);
  assert.deepEqual(strip(cuesFor(groove, byId['drum-kit']).list), strip(list), 'the cues do not depend on the device');
});
