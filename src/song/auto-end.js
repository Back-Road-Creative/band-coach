// When a try ends by itself (Part C; src/ui/songs/try-run.js). Pure; song seconds.
// Timed step: one beat after the last cue ends (the length of the cue list's
// last beat, so a tempo change is followed; TRY_END_GRACE_SEC with no beat to
// measure). In wait mode the song clock holds, so this end moves with it.
// Untimed step: TRY_END_GRACE_SEC after the caller's doneAtSec, the moment the
// last required cue was matched (the wait clock reaching the end, or every
// note marked); null (no end on its own) until then. "Stop and check" stays.
import { TRY_END_GRACE_SEC } from '../core/timing-windows.js';

export function autoEndSec({ cues, beats = [] }, { doneAtSec = null, graceSec = TRY_END_GRACE_SEC } = {}) {
  if (!cues.length) return null;
  if (cues[0].startSec == null) return doneAtSec == null ? null : doneAtSec + graceSec;
  const last = Math.max(...cues.map((c) => c.startSec + c.durSec));
  return last + (beats.length > 1 ? beats[beats.length - 1] - beats[beats.length - 2] : graceSec);
}
