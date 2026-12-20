// Part C on screen: what follows the held clock in a "Wait for me" try. The
// gate books a sound (backing segment, click, the other hand's note) only once
// the wait clock says when it falls; a sound on a held cue waits for the cue to
// be played; the backing is cut into runs between held cues. waitAllowed says
// which steps offer the toggle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWaitClock, holdsCue } from '../../src/song/wait-clock.js';
import { createGate, resumeRuns, waitAllowed } from '../../src/song/wait-gate.js';
import { buildCueList } from '../../src/song/cue-list.js';
import { byId } from '../../src/instruments/index.js';

const kit = byId['drum-kit'];
const drumCues = (pieces, input = 'midi') => buildCueList({
  step: { notes: pieces.flatMap((p, i) => [].concat(p).map((piece) => ({ start: i * 480, dur: 480, piece }))), bpm: 60, kind: 'whole' },
  instrument: kit, input, tickSec: (tick, origin) => (tick - origin) / 480,
}).cues;
const near = (a, b) => Math.abs(a - b) < 1e-9;

function rig(cues) {
  const clock = createWaitClock({ cues, now: 0 });
  const gate = createGate({ clock, cues });
  const booked = [];
  return { clock, gate, booked, add: (s, what) => gate.add(s, (at) => booked.push([what, at])) };
}

test('a sound between held cues is booked on the clock, a little ahead, never early', () => {
  const r = rig(drumCues(['snare', 'kick']));
  r.add(0.5, 'click');
  r.gate.pump(0.2, 0.15);
  assert.deepEqual(r.booked, [], 'not yet: song 0 holds first');
  r.clock.onInput({ piece: 'snare', atSec: 2, source: 'midi' });
  r.gate.pump(2.2, 0.15);
  assert.deepEqual(r.booked, [], 'released at wall 2: song 0.5 falls at wall 2.5, more than 0.15 ahead');
  r.gate.pump(2.4, 0.15);
  assert.equal(r.booked.length, 1);
  assert.ok(near(r.booked[0][1], 2.5), 'booked at the wall time the held clock gives');
});

test('a sound on a held cue waits until that cue is played, then sounds at once', () => {
  const r = rig(drumCues(['snare', 'kick']));
  r.add(1, 'other hand on the kick');
  r.clock.onInput({ piece: 'snare', atSec: 0.1, source: 'midi' });
  r.gate.pump(1.2, 0.15);
  assert.deepEqual(r.booked, [], 'the kick is due at wall 1.1 but not played yet');
  r.gate.pump(5, 0.15);
  assert.deepEqual(r.booked, [], 'still holding');
  r.clock.onInput({ piece: 'kick', atSec: 5.3, source: 'midi' });
  r.gate.pump(5.31, 0.15);
  assert.equal(r.booked.length, 1);
  assert.ok(near(r.booked[0][1], 5.31), 'played as soon as the cue was played (never in the past)');
});

test('Skip releases a held cue, and its sounds go with it', () => {
  const r = rig(drumCues(['snare', 'kick']));
  r.add(0, 'with the snare');
  r.add(0.5, 'between');
  r.gate.pump(0.3, 0.15);
  assert.deepEqual(r.booked, []);
  r.clock.skip(3);
  r.gate.pump(3, 0.15);
  assert.deepEqual(r.booked.map((b) => b[0]), ['with the snare']);
  r.gate.pump(3.45, 0.15);
  assert.deepEqual(r.booked.map((b) => b[0]), ['with the snare', 'between']);
});

test('a cue the input cannot check never holds, so nothing on it waits (crash on a microphone)', () => {
  const cues = drumCues(['crash', 'snare'], 'mic');
  assert.equal(holdsCue(cues[0]), false);
  const r = rig(cues);
  r.add(0, 'with the crash');
  r.gate.pump(0, 0.15);
  assert.deepEqual(r.booked.map((b) => b[0]), ['with the crash']);
});

test('the backing plays in runs from each held cue to the next one, and the last run to the end', () => {
  const cues = drumCues(['snare', 'kick', 'crash', 'snare'], 'mic');
  // snare (holds), kick (holds), crash (mic: never holds), snare (holds)
  assert.deepEqual(resumeRuns(cues, { originTick: 0, endTick: 4 * 480 }), [
    { cue: 0, s: 0, fromTick: 0, toTick: 480 },
    { cue: 1, s: 1, fromTick: 480, toTick: 1440 },
    { cue: 3, s: 3, fromTick: 1440, toTick: 1920 },
  ]);
  assert.deepEqual(resumeRuns(drumCues([['crash'], 'snare'], 'mic'), { originTick: 0, endTick: 960 }), [
    { cue: -1, s: 0, fromTick: 0, toTick: 480 },
    { cue: 1, s: 1, fromTick: 480, toTick: 960 },
  ], 'a lead-in before the first held cue is its own run');
});

test('the toggle is offered on timed, judged lesson steps in Learn and Rehearse only', () => {
  const step = { kind: 'phrase-slow', bpm: 80, passRule: {}, notes: [{}] };
  assert.equal(waitAllowed(step, { mode: 'learn' }), true);
  assert.equal(waitAllowed(step, { mode: 'rehearse' }), true);
  assert.equal(waitAllowed(step, { mode: 'check' }), false, 'Check promises no help');
  assert.equal(waitAllowed({ ...step, passRule: null }, { mode: 'learn' }), false, 'a listen step has no try');
  assert.equal(waitAllowed({ ...step, notes: [] }, { mode: 'learn' }), false);
  assert.equal(waitAllowed({ ...step, kind: 'drum-order', bpm: 0 }, { mode: 'learn' }), false, 'an in-order step already waits');
  assert.equal(waitAllowed({ ...step, kind: 'pitches', bpm: 0 }, { mode: 'learn' }), false);
  assert.equal(waitAllowed({ ...step, strum: true }, { mode: 'learn' }), false, 'a chord never holds');
  assert.equal(waitAllowed({ ...step, kind: 'rhythm' }, { mode: 'learn' }), false, 'clap the rhythm: any sound is right, nothing to wait for');
  assert.equal(waitAllowed({ ...step, kind: 'rhythm' }, { mode: 'learn', kit: true }), true, 'the kit beat step names its drums');
});
