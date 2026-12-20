// Part A mode test: Check (no help) and rhythm-only steps expose nothing beyond
// the cue list's `allowed`, in the cue list itself and in every view over it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCueList, isTimedStep } from '../../src/song/cue-list.js';
import { guideSpec } from '../../src/core/beat-cues.js';
import { phraseSec } from '../../src/ui/songs/practice.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { arrangeFor } from '../../src/song/arrange/index.js';
import { createSongClock } from '../../src/song/clock.js';
import { starterSongs, starterGrooves } from '../../src/song/starter/index.js';
import { t } from '../../src/core/i18n.js';
import { byId } from '../../src/instruments/index.js';

function* steps() {
  for (const [sng, id] of [[starterSongs[0], 'gtr'], [starterSongs[1], 'kbd'], [starterGrooves[0], 'drum-kit']]) {
    const instrument = byId[id], plan = buildLessonPlan(sng, sng.parts[0].id, instrument);
    const arrangement = arrangeFor(plan.fit.notes, instrument, {}, { songKey: sng.key }), clock = createSongClock(sng);
    for (const step of plan.steps.filter((s) => s.notes.length)) {
      const tickSec = (tick, origin) => phraseSec(tick, origin, step.bpm, sng.ticksPerQuarter, clock);
      yield { sng, instrument, step, tickSec, build: (o) => buildCueList({ song: sng, step, instrument, arrangement, fitNotes: plan.fit.notes, tickSec, ...o }) };
    }
  }
}

test('Check shows nothing: no picture, names, runway or next, and the guide is the count-in only', () => {
  for (const s of steps()) {
    const { allowed } = s.build({ mode: 'check', rhythmOnly: s.step.kind === 'rhythm' });
    assert.deepEqual(allowed, { picture: false, names: false, runway: false, next: false });
    const spec = guideSpec({ notes: s.step.notes, originTick: s.step.originTick, song: s.sng, tickSec: s.tickSec, help: false, timed: true, kit: !!s.instrument.kit, rhythmOnly: false });
    assert.deepEqual([spec.runway, spec.notes, spec.rows, spec.phraseBeats], [false, [], [], []]);
  }
});

test('a rhythm-only step carries no pitch, string, fret or key: only when to play', () => {
  let seen = 0;
  for (const s of steps()) {
    if (s.step.kind !== 'rhythm' || s.instrument.kit) continue;
    const list = s.build({ rhythmOnly: true });
    assert.equal(list.allowed.names, false);
    assert.equal(list.allowed.picture, false);
    for (const c of list.cues) {
      for (const x of c.targets) assert.deepEqual(Object.keys(x).sort(), ['durSec', 'n']);
      assert.equal(c.label, t('cue.now'));
      assert.ok(c.accepts.every((a) => a[0] === 'any'));
    }
    const spec = guideSpec({ notes: s.step.notes, originTick: s.step.originTick, song: s.sng, tickSec: s.tickSec, help: true, timed: true, kit: false, rhythmOnly: true });
    assert.deepEqual(spec.rows, [null]);
    seen++;
  }
  assert.ok(seen > 0);
});

test('a drum kit\'s rhythm step still names the drums (it is judged on them), and an untimed step has no runway', () => {
  for (const s of steps()) {
    const list = s.build({ rhythmOnly: s.step.kind === 'rhythm' });
    if (s.instrument.kit) assert.equal(list.allowed.names, true);
    const timed = isTimedStep(s.step) && s.step.bpm > 0;
    assert.equal(list.allowed.runway, timed, s.step.kind);
    if (!timed) assert.ok(list.cues.every((c) => c.startSec === null), 'no clock to show on an untimed step');
  }
});
