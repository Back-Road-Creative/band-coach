// The ONE string-numbering helper. Three conventions meet here:
// - stringIndex: place in the tuning array, 0 first (the lowest string on a
//   standard instrument; src/instruments/how/fretboard.js, the arrangers);
// - display number: 1 = the last string in the tuning (the highest), as on a
//   tab and in every "string N" the learner reads;
// - draw order: left-handed players see the strings mirrored, nothing else.
import { nameFor } from './note-names.js';

export const displayNumber = (stringIndex, count) => count - stringIndex;
export const stringIndexOf = (display, count) => count - display;
export const drawIndex = (stringIndex, count, leftHanded) => (leftHanded ? count - 1 - stringIndex : stringIndex);

// The open note in plain letters; a letter used twice gets "low"/"high"
// (guitar: low E ... high E).
export function stringName(tuning, stringIndex) {
  const own = nameFor(tuning[stringIndex]);
  const same = tuning.filter((m) => nameFor(m) === own);
  if (same.length < 2) return own;
  return (tuning[stringIndex] === Math.min(...same) ? 'low ' : 'high ') + own;
}

// Rows drawn top to bottom: string 1 (the highest) on top, as on a tab and in
// the How panel's diagram; a left-handed player sees them mirrored.
export const rowFromTop = (stringIndex, count, leftHanded) => count - 1 - drawIndex(stringIndex, count, leftHanded);

// The ONE place a string and a fret become a note: the cue list's placements
// and Practice's string items both call it. `fret` counts from the capo (the
// tab's rule: a capo is the new nut), so `open` is the string at the capo.
export const fretTarget = (tuning, stringIndex, fret, capo = 0) =>
  ({ midi: tuning[stringIndex] + capo + fret, string: displayNumber(stringIndex, tuning.length), stringIndex, fret, open: fret === 0 });

// A Practice string item id ("s6f3": string 6, fret 3) on this tuning and capo,
// or null for anything else.
export function stringItemTarget(id, tuning, capo = 0) {
  const m = /^s(\d+)f(\d+)$/.exec(id || '');
  if (!m || +m[1] < 1 || +m[1] > tuning.length) return null;
  return fretTarget(tuning, stringIndexOf(+m[1], tuning.length), +m[2], capo);
}
