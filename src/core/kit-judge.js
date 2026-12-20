// The drum trainer's bar judge (Practice, src/app.js) and the mark each bar
// note gets. Pure: the caller owns the clock. Marks use the one timing rule
// Songs uses (src/core/timing-windows.js), so the same hit reads the same in
// both (tests/unit/practice-songs-agreement.test.mjs).
//
// judgeKitBar(onsets, taps, winSec, micUnnamed) sets each onset's `res` (one
// per drum: { p, dt } a hit dt seconds off, { p, miss }, { p, wrong: piece } a
// hit inside the window on another drum, { p, flam: gap|null } a flam not
// played as two hits within 40 ms), marks the taps it used, and returns the
// right hits' timing errors. A mic hit the classifier could not name (piece
// null, source 'mic') counts for a drum in `micUnnamed`: a microphone can only
// tell kick, snare and hi-hat apart.
import { timingVerdict } from './timing-windows.js';

export function judgeKitBar(onsets, taps, winSec, micUnnamed) {
  const deltas = [];
  const near = (o, ok) => { let best = null; taps.forEach(tp => { if (!tp.used && ok(tp) && Math.abs(tp.t - o.t) <= winSec && (!best || Math.abs(tp.t - o.t) < Math.abs(best.t - o.t))) best = tp; }); if (best) best.used = true; return best; };
  const tapMatches = (tp, p) => tp.piece === p || (tp.alt && tp.alt === p) || (tp.piece === null && tp.source === 'mic' && micUnnamed.has(p));
  // right drum first (a flam wants a second snare hit within 40 ms), then an on-time hit on another drum is "wrong drum"; what is left over is extra
  onsets.forEach(o => { o.res = o.pieces.map(p => { const hit = near(o, tp => tapMatches(tp, p)); if (!hit) return { p: p, miss: true }; deltas.push(hit.t - o.t); if (!o.flam) return { p: p, dt: hit.t - o.t }; const two = near(o, tp => tapMatches(tp, p)), gap = two ? Math.abs(two.t - hit.t) : null; return gap !== null && gap <= 0.04 ? { p: p, dt: hit.t - o.t } : { p: p, flam: gap }; }); });
  onsets.forEach(o => o.res.forEach(r => { if (!r.miss) return; const other = near(o, tp => tp.piece && tp.piece !== r.p); if (other) { r.miss = false; r.wrong = other.piece; } }));
  return deltas;
}

// One mark per bar note (its drums together): a wrong drum, then a miss or a
// broken flam, else the timing of the drum furthest off. The hit was already
// found inside the bar's window, so no second window applies.
export function kitOnsetVerdict(res) {
  if (res.some(r => r.wrong)) return 'wrong';
  if (res.some(r => r.dt === undefined)) return 'missed';
  const worst = res.reduce((a, r) => (Math.abs(r.dt) > Math.abs(a.dt) ? r : a));
  return timingVerdict(worst.dt * 1000, Infinity);
}
