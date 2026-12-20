// The ONE timing-strictness table, read by Practice (src/app.js) and Songs
// (src/song/lesson.js, src/song/chord-lesson.js, src/song/strum.js,
// src/ui/songs/practice.js). The two halves judge differently on purpose:
// - Practice marks each hit: on time under ON_TIME_MS, early or late inside
//   HIT_MS (HIT_MS_TIGHT past the last level), otherwise not that note.
// - Songs matches each played note to the nearest written one and passes a
//   step on the take's MEAN timing error, capped per step kind below.
// timingVerdict() is the one per-hit reading both use for marks.
export const ON_TIME_MS = 60;
export const HIT_MS = 150;
export const HIT_MS_TIGHT = 110;
export const CHORD_SPREAD_MS = 80;
export const STEP_MEAN_MS = { rhythm: 120, 'phrase-slow': 150, 'tempo-ladder': 100, chain: 120, whole: 120 };
// How long an untimed try (or a timed one with no beat to measure) runs on after its last note (src/song/auto-end.js).
export const TRY_END_GRACE_SEC = 1.5;
export const STRUM_MEAN_MS = { 'chord-change': 150, 'phrase-slow': 150, 'tempo-ladder': 120, whole: 120 };

// errorMs: played minus due (negative is early), or null for no hit.
export function timingVerdict(errorMs, hitMs = HIT_MS) {
  if (errorMs == null || Math.abs(errorMs) > hitMs) return 'missed';
  if (Math.abs(errorMs) < ON_TIME_MS) return 'on-time';
  return errorMs < 0 ? 'early' : 'late';
}

// The ONE mark for a written note: no hit, or a hit outside the window, is
// missed (it was not this note's hit); a hit inside it on the wrong drum or
// pitch is wrong; otherwise timingVerdict. Practice and Songs both read it.
export function markFor({ errorMs, wrong = false }, hitMs = HIT_MS) {
  if (errorMs == null || Math.abs(errorMs) > hitMs) return 'missed';
  return wrong ? 'wrong' : timingVerdict(errorMs, hitMs);
}
