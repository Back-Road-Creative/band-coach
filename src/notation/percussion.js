// Pure percussion-staff layer: turns drum-kit piece ids into notes layout.js's
// layoutMeasure() can draw on the 'percussion' clef. No DOM, no AudioContext --
// a later drum-kit trainer unit calls layoutPercussionMeasure() and hands the
// resulting primitives to draw-canvas.js / draw-svg.js exactly like any other
// measure.

import { layoutMeasure } from './layout.js';
import { DRUMS } from '../core/drum-table.js';

// Standard 5-line drum-key staff placement, from the one drum table
// (src/core/drum-table.js `notation`): `position` is in staff.js's own step
// units (0/2/4/6/8 = the five lines, bottom to top; odd numbers are the spaces;
// negative or >8 is below/above the staff), derived once from the treble
// position of a landmark pitch next to each slot.
export const PERCUSSION_SLOTS = Object.fromEntries(DRUMS.map((d) => [d.id, d.notation]));

function slotOrThrow(pieceId) {
  const slot = PERCUSSION_SLOTS[pieceId];
  if (!slot) throw new Error(`unknown percussion piece: ${pieceId}`);
  return slot;
}

// A chord (several pieces sounding at the same onset, e.g. kick + closed
// hi-hat on beat 1) is rendered stacked on a single shared stem -- the
// simpler of the two options; independent per-voice stems (hands vs. feet)
// are out of scope here. The shared stem points down only when every piece
// in the chord is itself stem-down (kick and/or hihat-pedal alone); any hand
// piece present pulls the stem up.
function stemForHits(hits) {
  return hits.every((h) => h.stem === 'down') ? 'down' : 'up';
}

// hits: [{ piece, start (beats from bar start), duration }]. Several hits
// sharing a `start` become one stacked chord (see stemForHits above). Beats
// are in the same units layoutMeasure() already uses for `dur` (a quarter
// note is 1, matching tests/unit/notation/layout.test.mjs's existing notes).
// `time` is the measure's [numerator, denominator] (denominator 4 assumed,
// matching every other caller of layoutMeasure in this codebase).
export function layoutPercussionMeasure({ hits, time, width }) {
  const byStart = new Map();
  for (const hit of hits) {
    if (!byStart.has(hit.start)) byStart.set(hit.start, []);
    byStart.get(hit.start).push(hit);
  }
  const starts = [...byStart.keys()].sort((a, b) => a - b);
  const barEndBeats = time[0];

  const notes = starts.map((start, i) => {
    const group = byStart.get(start);
    const nextStart = i + 1 < starts.length ? starts[i + 1] : barEndBeats;
    const hitsInfo = group.map((h) => ({ piece: h.piece, ...slotOrThrow(h.piece) }));
    return { midi: null, dur: nextStart - start, perc: { hits: hitsInfo, stem: stemForHits(hitsInfo) } };
  });

  return layoutMeasure({ clef: 'percussion', key: 'C', time, width, notes });
}
