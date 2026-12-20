// Generated tries for a lesson (tests/helpers/lessons.mjs): the learner's hits,
// every target at its cue time (untimed: half a second apart), then bent by
// `kind`. Shared by the live-marks tests (moved here from live-marks.test.mjs;
// 'far', a hit 200 ms off that the judge still pairs, added for the count line).
import { DRUM } from '../../src/core/drum-table.js';

const PIECE_IDS = Object.keys(DRUM);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

export const KINDS = ['perfect', 'small-early', 'small-late', 'early', 'late', 'jitter', 'missed', 'wrong', 'extras', 'double', 'mixed'];

// The learner's hits for a lesson: every target at its cue time (untimed: half a second apart), then bent.
export function perform(L, kind, seed, source = 'midi') {
  const r = rng(seed), kit = L.judgeOptions.percussion;
  const hit = (t) => (kit ? { piece: source === 'mic' ? DRUM[t.piece].mic : t.piece } : { midi: t.midi });
  const wrong = (t) => (kit ? { piece: PIECE_IDS[(PIECE_IDS.indexOf(t.piece) + 3) % PIECE_IDS.length] } : { midi: (t.midi ?? 60) + 2 });
  const evs = [];
  L.list.cues.forEach((c, i) => c.targets.forEach((t, k) => {
    const due = c.startSec != null ? c.startSec : i * 0.5 + k * 0.01;
    let off = 0, ev = hit(t);
    if (kind === 'early') off = -0.08;
    if (kind === 'late') off = 0.09;
    if (kind === 'small-early') off = -0.035;
    if (kind === 'small-late') off = 0.035;
    if (kind === 'jitter' || kind === 'mixed') off = (r() - 0.5) * 0.1;
    if (kind === 'far' && r() < 0.3) off = r() < 0.5 ? -0.2 : 0.2;
    if ((kind === 'missed' || kind === 'mixed') && r() < 0.2) return;
    if ((kind === 'wrong' || kind === 'mixed') && r() < 0.2) ev = wrong(t);
    evs.push({ ...ev, atSec: due + off, source });
    if ((kind === 'extras' || kind === 'mixed') && r() < 0.2) evs.push({ ...wrong(t), atSec: due + 0.04 + r() * 0.05, source });
    if (kind === 'double' && r() < 0.3) evs.push({ ...ev, atSec: due + off + 0.03, source });
  }));
  if (kind === 'mic-then-midi') evs.forEach((ev, j) => { if (j >= evs.length / 2) ev.source = 'midi'; });
  return evs.sort((a, b) => a.atSec - b.atSec);
}

