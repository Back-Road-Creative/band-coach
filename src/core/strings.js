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
