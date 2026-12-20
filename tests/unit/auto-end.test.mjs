// Part C: a try ends by itself. Timed: one beat after the last cue ends.
// Untimed: a fixed grace after the last required cue is matched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoEndSec } from '../../src/song/auto-end.js';
import { TRY_END_GRACE_SEC } from '../../src/core/timing-windows.js';
import { byId } from '../../src/instruments/index.js';
import { starterGrooves, starterSongs } from '../../src/song/starter/index.js';
import { lessonsFor } from '../helpers/lessons.mjs';

test('timed: the end of the last cue plus one beat', () => {
  const cues = [{ startSec: 0, durSec: 0.5 }, { startSec: 1, durSec: 2 }, { startSec: 1, durSec: 0.5 }];
  assert.equal(autoEndSec({ cues, beats: [0, 0.75, 1.5, 2.25] }), 3.75);
  assert.equal(autoEndSec({ cues, beats: [0, 1, 1.5, 2] }), 3.5, 'the last beat\'s length, so a tempo change is followed');
  assert.equal(autoEndSec({ cues, beats: [0] }), 3 + TRY_END_GRACE_SEC, 'no beat length: the fixed grace');
  assert.equal(autoEndSec({ cues, beats: [] }, { doneAtSec: 0.2 }), 3 + TRY_END_GRACE_SEC, 'done early changes nothing on a timed step');
});

test('untimed: never on its own until the last required cue is matched, then a fixed grace', () => {
  const cues = [{ startSec: null, durSec: null }, { startSec: null, durSec: null }];
  assert.equal(autoEndSec({ cues, beats: [] }), null);
  assert.equal(autoEndSec({ cues, beats: [] }, { doneAtSec: 7 }), 7 + TRY_END_GRACE_SEC);
  assert.equal(autoEndSec({ cues, beats: [] }, { doneAtSec: 7, graceSec: 3 }), 10);
  assert.ok(TRY_END_GRACE_SEC >= 1 && TRY_END_GRACE_SEC <= 3);
});

test('an empty step has no end', () => {
  assert.equal(autoEndSec({ cues: [], beats: [] }, { doneAtSec: 1 }), null);
});

test('every starter groove and song: the try ends after its last note, and not more than a beat or the grace later', () => {
  const sets = [...starterGrooves.flatMap((s) => lessonsFor(s, byId['drum-kit'])), ...starterSongs.flatMap((s) => lessonsFor(s, byId.kbd))];
  for (const L of sets) {
    const { cues, beats } = L.list;
    const end = autoEndSec(L.list, { doneAtSec: 5 });
    if (cues[0].startSec == null) { assert.equal(end, 5 + TRY_END_GRACE_SEC, L.at); continue; }
    const last = Math.max(...cues.map((c) => c.startSec + c.durSec));
    const beat = beats[beats.length - 1] - beats[beats.length - 2];
    assert.ok(beat > 0, L.at);
    assert.ok(Math.abs(end - (last + beat)) < 1e-9, L.at);
  }
});
