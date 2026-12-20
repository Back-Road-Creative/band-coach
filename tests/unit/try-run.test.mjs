// One Songs try on the Part C modules (src/ui/songs/try-run.js) in "Wait for
// me": what the held clock does with each input, and what the marks show while
// a cue is held. Times are the audio clock; the try starts at 0 with no latency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTryRun, heldExtrasOnly, extrasOnly } from '../../src/ui/songs/try-run.js';
import { judgeAttempt, passesRule } from '../../src/ui/songs/practice.js';
import { buildCueList } from '../../src/song/cue-list.js';
import { byId } from '../../src/instruments/index.js';

const kit = byId['drum-kit'];
const PASS = { hitRate: 1, maxMeanErrorMs: 120, maxExtras: 0, minPieceRate: 1 };
// One drum (or drums together) a second apart, at 60 a minute.
function rig(pieces, { input = 'midi', midiKit = false } = {}) {
  const notes = pieces.flatMap((p, i) => [].concat(p).map((piece) => ({ start: i * 480, dur: 480, piece })));
  const list = buildCueList({ step: { notes, bpm: 60, kind: 'whole' }, instrument: kit, input, tickSec: (tick, origin) => (tick - origin) / 480 });
  const clock = { t: 0 };
  const judgeOptions = { bpm: 60, ticksPerQuarter: 480, timed: true, originTick: 0, percussion: true };
  const run = createTryRun({ list, notes, judgeOptions, passRule: PASS, wait: true, startSec: 0, latencyMs: 0, now: () => clock.t, midiKit: () => midiKit });
  const events = [];
  const at = (t) => { clock.t = t; return run.pump(); };
  const hit = (t, piece, source = 'midi') => { clock.t = t; const ev = { piece, atSec: t, source }; events.push(ev); run.input(ev); return run.pump(); };
  return { run, list, notes, judgeOptions, events, at, hit };
}

test('while a cue is held, a wrong drum shows on the marks the strip and the row draw, once the partner-drum moment has passed in wall time', () => {
  const r = rig([['kick', 'hihat-closed'], 'snare']);
  assert.equal(r.at(0.2).holding, true, 'held on the first beat');
  r.hit(0.3, 'snare');
  assert.equal(r.run.marks().cues[0].verdict, null, 'a moment after: it may be the first of two drums struck together');
  r.at(0.5);
  assert.equal(r.at(0.5).holding, true, 'still held (song time frozen)');
  assert.equal(r.run.marks().cues[0].verdict, 'wrong', 'wall time has passed the moment: the wrong drum shows');
  r.hit(2, 'kick'); r.hit(2.02, 'hihat-closed');
  assert.equal(r.at(2.1).holding, false, 'the right drums release it');
  assert.equal(r.run.marks().cues[0].verdict, 'on-time', 'and the cue takes the right drums');
});

test('with a MIDI kit connected, a microphone hit never releases a held cue', () => {
  const r = rig(['snare', 'kick'], { midiKit: true });
  assert.equal(r.at(0.2).holding, true);
  assert.equal(r.hit(0.3, 'snare', 'mic').holding, true, 'the mic heard the right drum, but a MIDI kit is connected');
  assert.equal(r.hit(0.6, 'snare', 'midi').holding, false, 'the kit\'s own note releases it');
});

test('once the kit has sent a note this try, a microphone hit never releases a held cue', () => {
  const r = rig(['snare', 'kick', 'snare']);
  r.at(0.2);
  assert.equal(r.hit(0.3, 'snare', 'midi').holding, false);
  assert.equal(r.at(1.4).holding, true, 'held on the kick (song time resumed at 0.3)');
  assert.equal(r.hit(1.5, 'kick', 'mic').holding, true, 'the mic does not release it');
  assert.equal(r.hit(1.7, 'kick', 'midi').holding, false);
});

test('without a MIDI kit the microphone still releases a held cue (an acoustic kit)', () => {
  const r = rig(['snare', 'kick'], { input: 'mic' });
  r.at(0.2);
  assert.equal(r.hit(0.3, 'snare', 'mic').holding, false);
});

test('a step failed only by extra hits made while a cue was held is told so; other fails are not', () => {
  const judge = (r) => judgeAttempt(r.notes, r.run.judged(r.events), r.judgeOptions);
  const a = rig(['snare', 'kick']);
  a.at(0.2); a.hit(0.4, 'tom-high'); a.hit(0.8, 'snare'); a.at(1.9); a.hit(2, 'kick');
  const ra = judge(a);
  assert.equal(passesRule(ra, PASS), false, 'the extra fails a step that allows none (the pass rule is kept)');
  assert.equal(heldExtrasOnly(ra, PASS), true, 'only the held extra failed it');
  const b = rig(['snare', 'kick']);
  b.at(0.2); b.hit(0.4, 'tom-high'); b.hit(0.8, 'snare'); b.run.skip(); b.at(3);
  assert.equal(heldExtrasOnly(judge(b), PASS), false, 'a missed beat failed it too');
  const c = rig(['snare', 'kick']);
  c.hit(0.0, 'snare'); c.hit(0.5, 'tom-high'); c.at(1.2); c.hit(1.5, 'kick');
  assert.equal(passesRule(judge(c), PASS), false);
  assert.equal(heldExtrasOnly(judge(c), PASS), false, 'an extra between beats, with nothing held, is an ordinary extra');
});

// Fix pass 2, item 10: with Wait for me off, a try that failed only on extra hits is told so in the
// same plain way (the pass rule is unchanged).
test('extrasOnly: a fail that only the extra hits caused, held or not; never a fail with another cause, never a pass', () => {
  const judge = (r) => judgeAttempt(r.notes, r.run.judged(r.events), r.judgeOptions);
  const c = rig(['snare', 'kick']);
  c.hit(0.0, 'snare'); c.hit(0.5, 'tom-high'); c.at(1.2); c.hit(1.5, 'kick');
  assert.equal(extrasOnly(judge(c), PASS), true, 'an ordinary extra between beats');
  const b = rig(['snare', 'kick']);
  b.at(0.2); b.hit(0.4, 'tom-high'); b.hit(0.8, 'snare'); b.run.skip(); b.at(3);
  assert.equal(extrasOnly(judge(b), PASS), false, 'a missed beat failed it too');
  const d = rig(['snare', 'kick']);
  d.hit(0.0, 'snare'); d.at(1.2); d.hit(1.5, 'kick');
  assert.equal(extrasOnly(judge(d), PASS), false, 'a pass is not an extras fail');
});
