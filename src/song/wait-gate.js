// What follows the held clock in a "Wait for me" try (src/song/wait-clock.js):
// a sound is booked on the audio clock only once the wait clock says when it
// falls, and a sound ON a cue that holds waits until that cue is played (the
// other hand's chord sounds with your note, not before it). Pure; `play(at)`
// gets wall seconds in the clock's own units, never earlier than `now`.
//
// createGate({ clock, cues }) -> { add(songSec, play), pump(nowWall, lookahead, tickAt), pending() }
// `tickAt` (default nowWall): the moment the clock is ticked to, when the
// caller judges inputs on a later frame than it books sound on (latency).
// resumeRuns(cues, { originTick, endTick }) -> the backing's runs between held cues
// waitAllowed(step, { mode, kit }) -> does this step offer the toggle
import { holdsCue } from './wait-clock.js';
import { isTimedStep } from './cue-list.js';

const SAME = 1e-3;

export function createGate({ clock, cues }) {
  const held = cues.filter((c) => c.startSec != null && holdsCue(c));
  const items = [];
  return {
    add(s, play) {
      const on = held.find((c) => Math.abs(c.startSec - s) < SAME);
      items.push({ s, cue: on ? on.i : -1, play });
      items.sort((a, b) => a.s - b.s);
    },
    pump(now, look, tickAt = now) {
      const at = clock.tick(tickAt).cueIndex;
      while (items.length) {
        const x = items[0];
        if (x.cue >= 0 && at <= x.cue) break;
        const w = clock.wallAt(x.s);
        if (w == null || w > now + look) break;
        items.shift();
        x.play(Math.max(w, now));
      }
    },
    pending: () => items.length,
  };
}

// The backing recording plays from the start to the first held cue, then from
// each held cue (once it is played) to the next one; the last run goes to the end.
export function resumeRuns(cues, { originTick, endTick }) {
  const held = cues.filter((c) => c.startSec != null && holdsCue(c));
  const runs = [];
  const run = (cue, s, fromTick) => {
    const next = held.find((c) => c.startTick > fromTick);
    const toTick = next ? next.startTick : endTick;
    if (toTick > fromTick) runs.push({ cue, s, fromTick, toTick });
  };
  if (!held.length || held[0].startTick > originTick) run(-1, 0, originTick);
  held.forEach((c) => run(c.i, c.startSec, c.startTick));
  return runs;
}

// Learn and Rehearse only; a timed, judged step with notes. Not an in-order
// step (it waits already), a strum (a chord never holds) or "clap the rhythm"
// (any sound is right, so there is nothing to wait for).
export function waitAllowed(step, { mode, kit = false }) {
  return mode !== 'check' && !!step.passRule && step.notes.length > 0 && isTimedStep(step) && step.bpm > 0
    && !step.strum && (kit || step.kind !== 'rhythm');
}
