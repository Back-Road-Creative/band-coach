// Part A timing test: a cue's time IS the judge's time for that note, at full
// speed, at half speed, and on a slowed backing track whose tempo map moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCueList } from '../../src/song/cue-list.js';
import { judgeAttempt, phraseSec } from '../../src/ui/songs/practice.js';
import { atSpeed } from '../../src/ui/songs/my-speed.js';
import { alignedSong } from '../../src/song/backing-align.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { createSongClock } from '../../src/song/clock.js';
import { starterSongs, starterGrooves } from '../../src/song/starter/index.js';
import { byId } from '../../src/instruments/index.js';

function judgeAtCueTimes(sng, instrument, speed) {
  const plan = buildLessonPlan(sng, sng.parts[0].id, instrument), clock = createSongClock(sng);
  let checked = 0;
  for (const step of plan.steps.filter((s) => s.notes.length && s.bpm > 0 && s.kind !== 'listen')) {
    const bpm = atSpeed(step.bpm, speed);
    const tickSec = (tick, origin) => phraseSec(tick, origin, bpm, sng.ticksPerQuarter, clock);
    const { cues } = buildCueList({ song: sng, step, instrument, timed: true, tickSec });
    const events = cues.flatMap((c) => c.targets.map((x) => ({ midi: x.midi, piece: x.piece, atSec: c.startSec, source: 'midi' })));
    const r = judgeAttempt(step.notes, events, { bpm, ticksPerQuarter: sng.ticksPerQuarter, originTick: step.originTick, clock, onsetsOnly: step.kind === 'rhythm', percussion: !!instrument.kit, policy: 'exact' });
    assert.equal(r.hitRate, 1, step.kind);
    for (const m of r.matches) assert.ok(Math.abs(m.errorMs) < 1e-6, `${step.kind}: ${m.errorMs} ms off`);
    checked++;
  }
  return checked;
}

test('cue times equal the judge\'s times at 100% and 50% speed', () => {
  for (const speed of [100, 50]) {
    assert.ok(judgeAtCueTimes(starterSongs[0], byId.gtr, speed) > 0);
    assert.ok(judgeAtCueTimes(starterGrooves[0], byId['drum-kit'], speed) > 0);
  }
});

test('cue times equal the judge\'s times on a backing track whose tempo map slows down', () => {
  const sng = starterSongs[0];
  const tpq = sng.ticksPerQuarter;
  const slowed = alignedSong(sng, { bpm: sng.bpm * 0.9, tempoMap: [{ tick: 4 * tpq, bpm: sng.bpm * 0.8 }, { tick: 8 * tpq, bpm: sng.bpm * 0.7 }] });
  assert.equal(slowed.tempoMap.length, 2);
  for (const speed of [100, 50]) assert.ok(judgeAtCueTimes(slowed, byId.gtr, speed) > 0);
});
