// Part E: Practice (the trainer in src/app.js) and Songs read the same tables,
// so they cannot disagree about a hit or about where a note is played.
// - Marks: the same hit at the same time relative to its target gets the same
//   verdict id from Practice's marking path (the drum bar judge, the "Play in
//   time" judge) and from Songs' judge (judgeAttempt) read through markFor.
// - Targets: a guitar-family note shows the same string, fret and open string
//   in a Practice string item and in the cue list, for every tuning, capo and
//   hand; and Practice draws that string in the row the How panel draws it (string
//   1 on top for either hand: left-handed flips the pictures left to right only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeKitBar, kitOnsetVerdict } from '../../src/core/kit-judge.js';
import { markFor, timingVerdict, HIT_MS, HIT_MS_TIGHT } from '../../src/core/timing-windows.js';
import { scoreTake, noteMark } from '../../src/core/groove.js';
import { judgeAttempt } from '../../src/ui/songs/practice.js';
import { buildCueList } from '../../src/song/cue-list.js';
import { arrangeFor } from '../../src/song/arrange/index.js';
import { stringItemTarget, rowFromTop } from '../../src/core/strings.js';
import { positionsFor } from '../../src/instruments/how/fretboard.js';
import { instrumentSetup } from '../../src/ui/fingerings/setup.js';
import { alternateTuningsFor } from '../../src/ui/fingerings/how.js';
import { DRUMS } from '../../src/core/drum-table.js';
import { byId } from '../../src/instruments/index.js';
import { OCTAVE_POLICY } from '../../src/core/judge.js';

// Offsets in ms, every 5 ms from -200 to 200, plus each boundary and a hair either side.
const OFFSETS = [...new Set([...Array.from({ length: 81 }, (_, i) => -200 + 5 * i), ...[59, 60, 61, 109, 110, 111, 149, 150, 151].flatMap((x) => [x, -x])])].sort((a, b) => a - b);

// Songs: one written note at tick 0 (0 s at any tempo), one played event; the
// match read through the one mark rule (markFor) both halves use.
function songsMark(note, played, opts) {
  const m = judgeAttempt([note], [played], { bpm: 60, ticksPerQuarter: 480, timed: true, ...opts }).matches[0];
  return markFor({ errorMs: m.ok ? m.errorMs : null, wrong: m.pieceOk === false || m.pitchOk === false });
}

test('mark rule: missed outside the window, wrong only for a hit inside it, else timingVerdict', () => {
  assert.equal(markFor({ errorMs: null }), 'missed');
  assert.equal(markFor({ errorMs: 151 }), 'missed');
  assert.equal(markFor({ errorMs: 200, wrong: true }), 'missed', 'a hit outside the window is not this note\'s hit');
  assert.equal(markFor({ errorMs: 30, wrong: true }), 'wrong');
  for (const e of OFFSETS) assert.equal(markFor({ errorMs: e }), timingVerdict(e), String(e));
});

test('drums over MIDI: the Practice bar judge and the Songs judge mark the same hit the same way', () => {
  for (const { id } of DRUMS) {
    for (const e of OFFSETS) {
      const at = e / 1000;
      const onsets = [{ t: 0, pieces: [id] }];
      judgeKitBar(onsets, [{ t: at, piece: id, source: 'midi', used: false }], HIT_MS / 1000, new Set());
      const practice = kitOnsetVerdict(onsets[0].res);
      const songs = songsMark({ start: 0, dur: 480, piece: id }, { atSec: at, piece: id, source: 'midi' }, { percussion: true });
      assert.equal(practice, songs, `${id} hit ${e} ms off`);
    }
  }
  // the wrong drum inside the window is "wrong" in both; outside it, "missed" in both
  for (const e of [-140, -30, 0, 45, 140, 160, -190]) {
    const onsets = [{ t: 0, pieces: ['snare'] }];
    judgeKitBar(onsets, [{ t: e / 1000, piece: 'kick', source: 'midi', used: false }], HIT_MS / 1000, new Set());
    const songs = songsMark({ start: 0, dur: 480, piece: 'snare' }, { atSec: e / 1000, piece: 'kick', source: 'midi' }, { percussion: true });
    assert.equal(kitOnsetVerdict(onsets[0].res), songs, `kick for a snare, ${e} ms off`);
    assert.equal(songs, Math.abs(e) <= HIT_MS ? 'wrong' : 'missed');
  }
});

test('drums: past the last level the bar window tightens, and the mark follows the same window', () => {
  for (const e of [100, 109, 111, 130]) {
    const onsets = [{ t: 0, pieces: ['snare'] }];
    judgeKitBar(onsets, [{ t: e / 1000, piece: 'snare', source: 'midi', used: false }], HIT_MS_TIGHT / 1000, new Set());
    assert.equal(kitOnsetVerdict(onsets[0].res), markFor({ errorMs: e }, HIT_MS_TIGHT), String(e));
  }
});

test('the drum mark of a bar note with two drums: the worse one wins', () => {
  assert.equal(kitOnsetVerdict([{ p: 'kick', dt: 0.01 }, { p: 'hihat-closed', dt: -0.08 }]), 'early');
  assert.equal(kitOnsetVerdict([{ p: 'kick', dt: 0.01 }, { p: 'hihat-closed', miss: true }]), 'missed');
  assert.equal(kitOnsetVerdict([{ p: 'kick', wrong: 'snare' }, { p: 'hihat-closed', miss: true }]), 'wrong');
  assert.equal(kitOnsetVerdict([{ p: 'snare', flam: 0.07 }]), 'missed', 'a flam with its two hits too far apart is not the note asked for');
  assert.equal(kitOnsetVerdict([{ p: 'snare', dt: 0.055 }]), 'on-time', 'on time is under 60 ms, as in Songs (the old dot turned yellow past 50 ms)');
});

// Practice's "Play in time" judge: one note on beat 0 (grid at 0 s), scored with the trainer's own window.
function practiceGroove(target, heard, at, fold = false) {
  const p = (m) => (fold ? ((m % 12) + 12) % 12 : m);
  const n = scoreTake({ onsets: [{ t: at, midi: p(heard) }], grid: [0], expected: [{ beat: 0, midi: p(target) }], latencyMs: 0, windowMs: HIT_MS }).notes[0];
  return noteMark(n);
}

test('keyboard: the Practice "Play in time" judge and the Songs judge mark the same note the same way', () => {
  for (const e of OFFSETS) {
    const songs = songsMark({ start: 0, dur: 480, midi: 60 }, { atSec: e / 1000, midi: 60, source: 'midi' }, {});
    assert.equal(practiceGroove(60, 60, e / 1000), songs, `C4 ${e} ms off`);
  }
});

test('guitar single note: the same, with the trainer\'s fretted pitch folding', () => {
  for (const e of OFFSETS) {
    const songs = songsMark({ start: 0, dur: 480, midi: 45 }, { atSec: e / 1000, midi: 45, source: 'mic' }, { policy: OCTAVE_POLICY.gtr });
    assert.equal(practiceGroove(45, 45, e / 1000, true), songs, `A2 ${e} ms off`);
  }
});

// Every guitar-family instrument, several capos, both hands, every tuning it offers.
const FRETTED = Object.values(byId).filter((r) => r.fretted && Array.isArray(r.tuning));

test('a guitar note shows the same string, fret and open string in Practice and in the cue list (tuning, capo, hand)', () => {
  let checked = 0;
  for (const inst of FRETTED) {
    for (const tuning of [null, ...(alternateTuningsFor(inst) || [])]) {
      for (const capo of [0, 1, 2, 5]) {
        for (const leftHanded of [false, true]) {
          const setup = instrumentSetup(inst, { fingeringsStore: { byInstrument: { [inst.id]: { capo, tuning, leftHanded } } }, prefs: {} });
          const tun = setup.tuningMidi, ns = tun.length;
          for (let midi = Math.min(...tun) + capo; midi <= Math.max(...tun) + capo + 12; midi++) {
            const notes = [{ start: 0, dur: 480, midi }];
            const arrangement = arrangeFor(notes, inst, setup);
            const cue = buildCueList({ step: { notes }, instrument: inst, arrangement, fitNotes: notes }).cues[0].targets[0];
            if (cue.fret == null) continue;
            const practice = stringItemTarget('s' + cue.string + 'f' + cue.fret, tun, setup.capo);
            const where = `${inst.id} ${tuning || 'standard'} capo ${capo} ${leftHanded ? 'left' : 'right'} midi ${midi}`;
            assert.deepEqual(practice, { midi: cue.midi, string: cue.string, stringIndex: cue.stringIndex, fret: cue.fret, open: cue.open }, where);
            const how = positionsFor(midi, tun, { capo, leftHanded, maxFret: 24 }).find((p) => p.stringIndex === cue.stringIndex && p.fret === cue.fret);
            assert.ok(how, where + ': the How panel has the place');
            assert.equal(rowFromTop(practice.stringIndex, ns), ns - 1 - how.stringIndex, where + ': drawn in the same row, for either hand');
            checked++;
          }
        }
      }
    }
  }
  assert.ok(checked > 2000, 'checked ' + checked);
});

test('examples: a capo counts frets from the capo, an alternate tuning names the tuned string (as the tab does)', () => {
  const gtr = byId.gtr.tuning;
  assert.deepEqual(stringItemTarget('s6f1', gtr, 2), { midi: 43, string: 6, stringIndex: 0, fret: 1, open: false }, 'capo 2, string 6 fret 1 is G2, as the tab writes it');
  assert.deepEqual(stringItemTarget('s1f0', gtr, 2), { midi: 66, string: 1, stringIndex: 5, fret: 0, open: true }, 'capo 2, string 1 open sounds at the capo');
  assert.equal(stringItemTarget('s6f0', [38, 45, 50, 55, 59, 64], 0).midi, 38, 'drop D: string 6 open is D2');
  assert.equal(stringItemTarget('s9f0', gtr, 0), null, 'no such string');
  assert.equal(stringItemTarget('p4', gtr, 0), null, 'not a string item');
  assert.equal(rowFromTop(5, 6), 0, 'string 1 (the highest) on top, for either hand');
});
