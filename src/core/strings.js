// The ONE string-numbering helper. Three conventions meet here:
// - stringIndex: place in the tuning array, 0 first (the lowest string on a
//   standard instrument; src/instruments/how/fretboard.js, the arrangers);
// - display number: 1 = the last string in the tuning (the highest), as on a
//   tab and in every "string N" the learner reads;
// - left-handed: every picture is flipped left to right (flipX below); string
//   order top to bottom never changes.
import { name } from './note-names.js';

export const displayNumber = (stringIndex, count) => count - stringIndex;
export const stringIndexOf = (display, count) => count - display;
// A string's column from the left when the strings stand upright (a chord box):
// the low string on the left, on the right for a left-handed player.
export const drawIndex = (stringIndex, count, leftHanded) => (leftHanded ? count - 1 - stringIndex : stringIndex);

// The ONE left-handed rule: a left-handed player sees every picture of the
// instrument flipped left to right, the usual left-handed view. On a sideways
// fretboard (Practice, the Songs fretboard, How to play it) the nut and the
// first fret are on the RIGHT and higher frets go left; on a chord box the low
// string is on the right. String order top to bottom stays as right-handed, and
// text is never mirrored: a label moves to the other side and still reads left
// to right. `x` is where a thing sits on a `width`-wide right-handed picture.
export const flipX = (x, width, leftHanded) => (leftHanded ? width - x : x);

// The ONE naming rule (Songs and Practice): a string is named by the note it
// sounds with the capo on. stringLabel: "6 E"; stringName: a letter used twice
// gets "low"/"high" (guitar: low E ... high E).
export const stringNote = (tuning, stringIndex, capo = 0) => name(tuning[stringIndex] + capo);
export const stringLabel = (tuning, stringIndex, capo = 0) => displayNumber(stringIndex, tuning.length) + ' ' + stringNote(tuning, stringIndex, capo);
export function stringName(tuning, stringIndex, capo = 0) {
  const own = stringNote(tuning, stringIndex, capo);
  const same = tuning.filter((m, i) => stringNote(tuning, i, capo) === own);
  if (same.length < 2) return own;
  return (tuning[stringIndex] === Math.min(...same) ? 'low ' : 'high ') + own;
}

// Rows drawn top to bottom: string 1 (the highest) on top, as on a tab and in
// the How panel's diagram, for either hand (left-handed flips left to right only).
export const rowFromTop = (stringIndex, count) => count - 1 - stringIndex;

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
