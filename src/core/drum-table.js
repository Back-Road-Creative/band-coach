// The ONE drum table. Every other list of drums derives from it or is checked
// against it (tests/unit/cue-list-tables.test.mjs): the kit record's PIECES
// (src/instruments/drum-kit.js), the strip's row order, the percussion staff
// (src/notation/percussion.js), the kit drawing's slots, what a microphone can
// name (src/audio/drum-classify.js reports kick, snare or hihat) and the one
// pair of pads that may share a note. Pure data.
//
// Order is the kit record's order (the trainer's "one drum at a time" level
// walks it). `gm`: General MIDI notes, the first is the one the app plays.
// `row`: place on the strip, top to bottom as a drum staff reads.
// `notation`: staff position in staff.js step units, notehead and stem.
// `mic`: the classifier kind a microphone reports for it, or null (it cannot).
const d = (id, gm, pcKey, alias, row, notation, mic, hat = null) =>
  ({ id, key: 'kit.piece.' + id, slot: id, gm, pcKey, alias, row, notation, mic, hat });
const n = (position, notehead, stem, mark) => (mark ? { position, notehead, stem, mark } : { position, notehead, stem });
export const DRUMS = [
  d('kick', [35, 36], 'f', 'K', 9, n(1, 'oval', 'down'), 'kick'),
  d('snare', [38, 37, 40], 'j', 'S', 7, n(5, 'oval', 'up'), 'snare'),
  d('hihat-closed', [42], 'd', 'H', 3, n(9, 'x', 'up'), 'hihat', 'hihat-open'),
  d('hihat-pedal', [44], 'c', 'P', 4, n(-1, 'oval', 'down'), 'hihat'),
  d('hihat-open', [46], 'e', 'O', 2, n(9, 'x', 'up', 'open'), 'hihat', 'hihat-closed'),
  d('tom-floor', [41, 43], 'k', 'T3', 8, n(3, 'oval', 'up'), null),
  d('tom-mid', [45, 47], 'i', 'T2', 6, n(6, 'oval', 'up'), null),
  d('tom-high', [48, 50], 'u', 'T1', 5, n(7, 'oval', 'up'), null),
  d('crash', [49, 52, 55, 57], 'r', 'C', 0, n(10, 'x', 'up'), null),
  d('ride', [51, 53, 59], 'o', 'R', 1, n(8, 'x', 'up'), null),
];
export const DRUM = Object.fromEntries(DRUMS.map((x) => [x.id, x]));
export const DRUM_ROWS = DRUMS.slice().sort((a, b) => a.row - b.row).map((x) => x.id);
export const MIC_KINDS = [...new Set(DRUMS.map((x) => x.mic).filter(Boolean))];
