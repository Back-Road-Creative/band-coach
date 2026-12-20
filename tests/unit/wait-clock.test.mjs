// Part C "wait for me": the song clock holds on each cue until the input the
// cue accepts arrives, never holds on a cue the input cannot check or on a
// chord, and always moves on with skip().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWaitClock } from '../../src/song/wait-clock.js';
import { buildCueList } from '../../src/song/cue-list.js';
import { HIT_MS } from '../../src/core/timing-windows.js';
import { byId } from '../../src/instruments/index.js';
import { starterGrooves, starterSongs } from '../../src/song/starter/index.js';
import { lessonsFor } from '../helpers/lessons.mjs';

const kit = byId['drum-kit'];
const beat = (tick) => tick / 480; // 60 bpm: one beat a second
const drumCues = (pieces, opts = {}) => buildCueList({
  step: { notes: pieces.flatMap((p, i) => [].concat(p).map((piece) => ({ start: i * 480, dur: 480, piece }))), bpm: 60, kind: 'whole' },
  instrument: kit, tickSec: (tick, origin) => beat(tick - origin), ...opts,
}).cues;
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('the clock runs through the count-in, then holds at the cue until the right drum', () => {
  const w = createWaitClock({ cues: drumCues(['snare', 'kick']), now: 10, startSec: -1 });
  assert.deepEqual(w.tick(10.5), { cueIndex: 0, holding: false, songSec: -0.5, holdAtSec: 0 });
  assert.deepEqual(w.tick(11.7), { cueIndex: 0, holding: true, songSec: 0, holdAtSec: 0 });
});

test('holds at a cue due at the start; a wrong drum does not advance; the right one does', () => {
  const w = createWaitClock({ cues: drumCues(['snare', 'kick']), now: 0 });
  let s = w.tick(0.2);
  assert.equal(s.holding, true);
  assert.equal(s.songSec, 0);
  assert.deepEqual(w.onInput({ piece: 'kick', atSec: 0.3, source: 'midi' }), { accepted: false, completed: false, cueIndex: 0 });
  s = w.tick(2);
  assert.equal(s.holding, true, 'a wrong drum never advances');
  assert.equal(s.songSec, 0);
  assert.deepEqual(w.onInput({ piece: 'snare', atSec: 2.5, source: 'midi' }), { accepted: true, completed: true, cueIndex: 1 });
  s = w.tick(3);
  assert.equal(s.holding, false);
  assert.ok(near(s.songSec, 0.5), 'resumes from the held point at the moment of the hit');
  s = w.tick(3.5);
  assert.equal(s.holding, true, 'holds again at the kick');
  assert.equal(s.songSec, 1);
  assert.equal(s.cueIndex, 1);
});

test('the song <-> wall mapping follows the held clock, and says "not known yet" past a hold', () => {
  const w = createWaitClock({ cues: drumCues(['snare', 'kick']), now: 100, startSec: -1 });
  // song -1 at wall 100: the snare (song 0) is due at wall 101
  assert.equal(w.wallAt(-0.5), 100.5);
  assert.equal(w.wallAt(0), 101);
  assert.equal(w.wallAt(0.5), null, 'past the next hold the wall time is not known');
  w.tick(103); // held at song 0 since wall 101
  assert.equal(w.songAt(102), 0);
  assert.equal(w.songAt(100.5), -0.5);
  assert.equal(w.wallAt(0), 101, 'first moment the clock reached it');
  assert.equal(w.wallAt(0.5), null);
  w.onInput({ piece: 'snare', atSec: 104, source: 'midi' });
  assert.equal(w.wallAt(0.5), 104.5);
  assert.equal(w.songAt(104.25), 0.25);
  assert.equal(w.songAt(102.5), 0, 'history is never rewritten');
  assert.equal(w.wallAt(1.5), null, 'the kick will hold at song 1');
});

test('uncheckable cues never hold: toms on a microphone, chords', () => {
  const mic = drumCues(['tom-high', 'crash', 'kick'], { input: 'mic' });
  assert.deepEqual(mic.map((c) => c.checkable), [false, false, true]);
  const w = createWaitClock({ cues: mic, now: 0 });
  let s = w.tick(0.5);
  assert.equal(s.holding, false);
  assert.equal(s.cueIndex, 1);
  s = w.tick(1.9);
  assert.equal(s.cueIndex, 2, 'passed the crash on time');
  assert.equal(s.holdAtSec, 2);
  s = w.tick(2.4);
  assert.equal(s.holding, true, 'the kick the mic can name holds');
  assert.equal(s.songSec, 2);
  const chords = [{ i: 0, startSec: 0, durSec: 1, kind: 'chord', targets: [], accepts: [{ symbol: 'G' }], checkable: true, next: null }];
  const c = createWaitClock({ cues: chords, now: 0 });
  s = c.tick(5);
  assert.equal(s.holding, false, 'chord cues are uncheckable for wait mode (the strum judge needs audio)');
  assert.equal(s.cueIndex, 1);
  assert.equal(s.songSec, 5);
  assert.equal(s.holdAtSec, null);
});

test('an uncheckable cue moves on with any input inside its window', () => {
  const w = createWaitClock({ cues: drumCues(['kick', 'tom-floor', 'kick'], { input: 'mic' }), now: 0 });
  w.tick(0);
  w.onInput({ piece: 'kick', atSec: 0.1, source: 'mic' });
  assert.equal(w.tick(0.95).cueIndex, 1);
  assert.deepEqual(w.onInput({ piece: null, atSec: 0.96, source: 'mic' }), { accepted: true, completed: true, cueIndex: 2 });
});

test('skip() always moves on, held or not', () => {
  const w = createWaitClock({ cues: drumCues(['snare', 'kick', 'snare']), now: 0 });
  w.tick(3);
  let s = w.skip(4);
  assert.equal(s.cueIndex, 1);
  assert.equal(s.holding, false);
  assert.equal(s.songSec, 0);
  s = w.skip(4.2); // skip the kick before its hold starts: it will not hold
  assert.equal(s.cueIndex, 2);
  s = w.tick(5.5);
  assert.ok(near(s.songSec, 1.5), 'ran straight through the skipped kick');
  assert.equal(s.holding, false);
  w.tick(7);
  s = w.skip(8);
  assert.equal(s.cueIndex, 3);
  assert.equal(w.tick(9).holding, false, 'past the last cue the clock runs freely');
  assert.equal(w.tick(9).holdAtSec, null);
});

test('multi-target cue: every drum must land within the grouping window (default HIT_MS); one hit counts once', () => {
  const cues = drumCues([['kick', 'hihat-closed'], 'snare']);
  const g = HIT_MS / 1000;
  const w = createWaitClock({ cues, now: 0 });
  w.tick(1);
  assert.deepEqual(w.onInput({ piece: 'kick', atSec: 1, source: 'midi' }), { accepted: true, completed: false, cueIndex: 0 });
  assert.equal(w.onInput({ piece: 'kick', atSec: 1.05, source: 'midi' }).completed, false, 'the same drum twice is not both');
  assert.equal(w.onInput({ piece: 'hihat-closed', atSec: 1.05 + g + 0.01, source: 'midi' }).completed, false, 'too far apart: start again');
  assert.equal(w.onInput({ piece: 'kick', atSec: 1.3, source: 'midi' }).completed, true, 'kick now lands with the hi-hat');
  const r = createWaitClock({ cues, now: 0 });
  r.tick(0.5);
  r.onInput({ piece: 'hihat-closed', atSec: 1, source: 'midi' });
  assert.equal(r.onInput({ piece: 'kick', atSec: 1 + g, source: 'midi' }).completed, true, 'exactly the window still counts');
  assert.equal(createWaitClock({ cues, now: 0, groupMs: 400 }).onInput({ piece: 'kick', atSec: 0, source: 'midi' }).completed, false);
});

test('a microphone hears drums struck together as one onset: one accepted onset completes the cue', () => {
  const cues = drumCues([['kick', 'hihat-closed'], 'snare'], { input: 'mic' });
  const w = createWaitClock({ cues, now: 0 });
  w.tick(0.5);
  assert.equal(w.onInput({ piece: 'snare', atSec: 0.6, source: 'mic' }).accepted, false, 'a snare is neither');
  assert.equal(w.onInput({ piece: 'hihat', atSec: 0.7, source: 'mic' }).completed, true);
  const v = createWaitClock({ cues, now: 0 });
  assert.equal(v.onInput({ piece: null, atSec: 0.2, source: 'mic' }).completed, true, 'an onset the mic could not name counts');
});

test('shared hi-hat note: either hi-hat is accepted on a kit that sends one note for both', () => {
  const shared = drumCues(['hihat-closed', 'hihat-open'], { sharedHat: true });
  const w = createWaitClock({ cues: shared, now: 0 });
  w.tick(0);
  assert.equal(w.onInput({ piece: 'hihat-open', alt: 'hihat-closed', atSec: 0.1, source: 'midi' }).completed, true);
  const strict = createWaitClock({ cues: drumCues(['hihat-closed']), now: 0 });
  assert.equal(strict.onInput({ piece: 'hihat-open', atSec: 0.1, source: 'midi' }).accepted, false, 'a kit with two notes must hit the right one');
  const alt = createWaitClock({ cues: drumCues(['hihat-closed']), now: 0 });
  assert.equal(alt.onInput({ piece: 'hihat-open', alt: 'hihat-closed', atSec: 0.1, source: 'midi' }).accepted, true, 'the judge counts the partner too');
});

test('a learned MIDI map: drums are judged by the piece id, never by the note number', () => {
  const w = createWaitClock({ cues: drumCues(['snare']), now: 0 });
  assert.equal(w.onInput({ piece: 'kick', midi: 38, atSec: 0, source: 'midi' }).accepted, false, 'GM 38 is a snare, but this kit mapped it to the kick');
  assert.equal(w.onInput({ piece: 'snare', midi: 60, atSec: 0, source: 'midi' }).completed, true);
});

test('early input: inside HIT_MS before the cue (and nearer it than the cue before) it counts, so no hold happens', () => {
  const g = HIT_MS / 1000;
  const w = createWaitClock({ cues: drumCues(['snare', 'kick', 'kick']), now: 0, startSec: -2 });
  assert.equal(w.onInput({ piece: 'snare', atSec: 2 - g - 0.01, source: 'midi' }).accepted, false, 'too early: not this cue yet');
  assert.equal(w.onInput({ piece: 'snare', atSec: 2 - g + 0.01, source: 'midi' }).completed, true);
  const s = w.tick(2.5);
  assert.equal(s.holding, false, 'already played: no hold');
  assert.ok(near(s.songSec, 0.5));
  assert.equal(s.cueIndex, 1);
  assert.equal(w.onInput({ piece: 'kick', atSec: 2.8, source: 'midi' }).accepted, false, 'more than HIT_MS early: not yet');
  assert.equal(w.onInput({ piece: 'kick', atSec: 2.9, source: 'midi' }).completed, true);
  assert.equal(w.tick(3.2).holding, false);
  const wide = createWaitClock({ cues: drumCues(['kick', 'kick']), now: 0, earlyMs: 1000 });
  wide.onInput({ piece: 'kick', atSec: 0, source: 'midi' });
  assert.equal(wide.onInput({ piece: 'kick', atSec: 0.5, source: 'midi' }).accepted, false, 'exactly halfway belongs to the cue before (the judge gives ties to the earlier note)');
  assert.equal(wide.onInput({ piece: 'kick', atSec: 0.51, source: 'midi' }).completed, true);
});

test('rapid repeated hits: a bounce right after a held hit does not complete the next cue', () => {
  const w = createWaitClock({ cues: drumCues(['kick', 'kick']), now: 0 });
  w.tick(1);
  assert.equal(w.onInput({ piece: 'kick', atSec: 1, source: 'midi' }).completed, true);
  assert.equal(w.onInput({ piece: 'kick', atSec: 1.02, source: 'midi' }).accepted, false, 'song time 0.02 is nearer the first kick');
  assert.equal(w.tick(3).holding, true, 'so the second kick still holds');
  // fast sixteenths: the next hit inside the early window is the next note, played early
  const fast = buildCueList({ step: { notes: [0, 1, 2].map((i) => ({ start: i * 120, dur: 120, piece: 'hihat-closed' })), bpm: 120, kind: 'whole' }, instrument: kit, tickSec: (t) => t / 960 }).cues;
  const f = createWaitClock({ cues: fast, now: 0 });
  f.tick(0);
  f.onInput({ piece: 'hihat-closed', atSec: 0.01, source: 'midi' });
  assert.equal(f.onInput({ piece: 'hihat-closed', atSec: 0.08, source: 'midi' }).completed, true);
  assert.equal(f.tick(0.08).cueIndex, 2);
});

test('an input delivered late (latency) completes the hold from the moment it is processed, never rewriting history', () => {
  const w = createWaitClock({ cues: drumCues(['snare', 'kick']), now: 0 });
  w.tick(0.5);
  w.tick(2);
  w.onInput({ piece: 'snare', atSec: 1, source: 'midi' });
  assert.equal(w.songAt(1.5), 0, 'already reported as held');
  assert.equal(w.tick(2.5).songSec, 0.5);
});

test('pitched cues: the judge\'s octave policy decides, and a keyboard chord needs every key', () => {
  const step = { notes: [{ start: 0, dur: 480, midi: 60 }, { start: 0, dur: 480, midi: 64 }, { start: 480, dur: 480, midi: 67 }], bpm: 60, kind: 'whole' };
  const cues = buildCueList({ step, instrument: byId.kbd, tickSec: (t) => t / 480 }).cues;
  const w = createWaitClock({ cues, now: 0 });
  w.tick(0.5);
  assert.equal(w.onInput({ midi: 72, atSec: 0.5, source: 'midi' }).accepted, false, 'exact octave on a keyboard');
  assert.equal(w.onInput({ midi: 64, atSec: 0.6, source: 'midi' }).completed, false);
  assert.equal(w.onInput({ midi: 60, atSec: 0.62, source: 'midi' }).completed, true);
  const voice = createWaitClock({ cues, now: 0, policy: 'nearest-octave' });
  voice.onInput({ midi: 48, atSec: 0, source: 'midi' });
  assert.equal(voice.onInput({ midi: 76, atSec: 0.01, source: 'midi' }).completed, true);
  const mic = createWaitClock({ cues, now: 0 });
  assert.equal(mic.onInput({ midi: 64, atSec: 0, source: 'mic' }).completed, true, 'a pitch tracker hears one note at a time');
});

test('untimed steps wait for every cue in order with no clock', () => {
  const step = { notes: [{ start: 0, dur: 480, midi: 60 }, { start: 480, dur: 480, midi: 62 }], kind: 'pitches' };
  const cues = buildCueList({ step, instrument: byId.kbd, tickSec: (t) => t / 480 }).cues;
  const w = createWaitClock({ cues, now: 0 });
  assert.deepEqual(w.tick(5), { cueIndex: 0, holding: true, songSec: null, holdAtSec: null });
  assert.equal(w.onInput({ midi: 62, atSec: 6, source: 'midi' }).accepted, false);
  w.onInput({ midi: 60, atSec: 7, source: 'midi' });
  w.onInput({ midi: 62, atSec: 30, source: 'midi' });
  assert.deepEqual(w.tick(31), { cueIndex: 2, holding: false, songSec: null, holdAtSec: null });
});

test('every starter groove and song: playing each cue (late, during the hold) walks the whole step; wrong input never moves it', () => {
  const sets = [...starterGrooves.slice(0, 3).flatMap((s) => lessonsFor(s, kit)), ...starterSongs.slice(0, 4).flatMap((s) => [...lessonsFor(s, byId.gtr), ...lessonsFor(s, byId.kbd)])];
  assert.ok(sets.length > 40);
  for (const L of sets) {
    const { cues } = L.list;
    const w = createWaitClock({ cues, now: 0, policy: L.judgeOptions.policy });
    let now = 0;
    for (const c of cues) {
      now = c.startSec == null ? now + 1 : w.wallAt(c.startSec) + 0.4;
      const s = w.tick(now);
      if (c.startSec != null) assert.equal(s.songSec, c.startSec, L.at + ' held at the cue');
      assert.equal(s.holding, true, L.at);
      if (!c.accepts[0].includes('any')) {
        const wrong = L.judgeOptions.percussion ? { piece: c.targets[0].piece === 'ride' ? 'crash' : 'ride' } : { midi: 20 };
        w.onInput({ ...wrong, atSec: now, source: 'midi' });
        assert.equal(w.tick(now + 0.01).cueIndex, c.i, L.at + ' wrong input does not advance');
      }
      now += 0.01;
      c.targets.forEach((t) => w.onInput({ ...(t.piece !== undefined ? { piece: t.piece } : { midi: t.midi }), atSec: now, source: 'midi' }));
      assert.equal(w.tick(now).cueIndex, c.i + 1, L.at + ' accepted input advances');
    }
  }
});
