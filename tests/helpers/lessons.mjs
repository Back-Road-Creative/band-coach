// Lessons as Songs builds them (src/ui/songs.js startPractice): each step's cue
// list on the judge's own clock, and the judge's options for that step. Shared
// by the wait-mode, live-marks and auto-end tests.
import { buildCueList, isTimedStep } from '../../src/song/cue-list.js';
import { phraseSec } from '../../src/ui/songs/practice.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { arrangeFor } from '../../src/song/arrange/index.js';
import { createSongClock } from '../../src/song/clock.js';

export function lessonsFor(song, instrument, cueOpts = {}) {
  const kit = !!instrument.kit;
  const partId = (song.parts.find((p) => p.role === 'percussion') || song.parts[0]).id;
  const plan = buildLessonPlan(song, partId, instrument);
  const arrangement = arrangeFor(plan.fit.notes, instrument, {}, { songKey: song.key });
  const clock = createSongClock(song);
  return plan.steps.filter((s) => s.notes.length && s.passRule).map((step) => {
    const tickSec = (tick, origin) => phraseSec(tick, origin, step.bpm, song.ticksPerQuarter, clock);
    const list = buildCueList({ song, step, instrument, arrangement, fitNotes: plan.fit.notes, tickSec, rhythmOnly: step.kind === 'rhythm', ...cueOpts });
    const judgeOptions = {
      bpm: step.bpm || song.bpm, ticksPerQuarter: song.ticksPerQuarter, policy: instrument.octavePolicy || 'exact',
      timed: isTimedStep(step), originTick: step.originTick, onsetsOnly: step.kind === 'rhythm' && !kit,
      clock: step.bpm > 0 ? clock : undefined, percussion: kit,
    };
    return { song, step, list, judgeOptions, at: `${song.id} on ${instrument.id} ${step.kind} bars ${step.bars}` };
  });
}
