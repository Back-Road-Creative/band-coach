// Which cue of a step's cue list (src/song/cue-list.js) is being played now and
// which comes next: the one rule every picture, the strip, the tab, the spoken
// line and the guard follow. Pure; `at` is seconds from the phrase's first beat.

// The drums of a cue, each once, sorted: kick and hi-hat together are one answer.
export const cuePieces = (cue) => (cue ? [...new Set(cue.targets.map((x) => x.piece).filter(Boolean))].sort() : []);

// What every view stamps for a cue, each once, sorted: drums by name, a fretted
// note by "string:fret" (a note with no place is left out, as the tab leaves it
// blank), a key by its MIDI number, a chord by its symbol.
export function cueNames(cue) {
  if (!cue) return [];
  if (cue.kind === 'chord') return [cue.symbol];
  const of = cue.kind === 'fret' ? (x) => (x.fret == null ? null : x.string + ':' + x.fret) : cue.kind === 'key' ? (x) => (x.midi == null ? null : String(x.midi)) : (x) => x.piece;
  return [...new Set(cue.targets.map(of).filter(Boolean))].sort();
}

// { now, next } cue indexes (or null). A cue is now from its start until its
// note ends or the next cue starts; in a rest only the coming cue shows, as next.
export function cueAt(cues, at) {
  let i = -1;
  while (i + 1 < cues.length && cues[i + 1].startSec <= at) i++;
  if (i < 0) return { now: null, next: cues.length ? 0 : null };
  const c = cues[i], after = cues[i + 1];
  const end = c.startSec + Math.min(c.durSec, after ? after.startSec - c.startSec : Infinity);
  return { now: at < end ? i : null, next: c.next };
}

// The in-order step: `got` marks which of the cue's drums are in. A hit (its
// drum, and the partner a shared hi-hat note also stands for) fills the first
// open place that accepts it; null for a hit that fills none (a wrong drum).
// An `exact` hit (MIDI names the pad) must be the drum itself, as the judge
// holds it; a microphone's hit is read through the list's accepts.
export function orderHit(cue, got, piece, alt = null, exact = false) {
  const takes = (k) => (exact ? [cue.targets[k].piece] : cue.accepts[k]);
  const ok = (k) => !got[k] && (takes(k).includes(piece) || (alt !== null && takes(k).includes(alt)));
  const k = cue.targets.findIndex((_, j) => ok(j));
  if (k < 0) return null;
  const out = cue.targets.map((_, j) => !!got[j]);
  out[k] = true;
  return out;
}

// Does a view's stamp ({ cue, now, next } as written on it) say what the list
// says for `state`? A strip may not have the next block on screen yet.
export function stampMatches(list, state, stamp, { nextMayBeOff = false } = {}) {
  const names = (i) => cueNames(i === null ? null : list.cues[i]).join(' ');
  return stamp.cue === (state.now === null ? '' : String(state.now)) && stamp.now === names(state.now)
    && (stamp.next === names(state.next) || (nextMayBeOff && stamp.next === ''));
}

// An untimed step's playback sounds its notes `spacing` apart, one by one; each
// cue starts at its first note and lasts until the next cue's.
// A chord cue is one strum, at its own note's place.
export const untimedCues = (cues, spacing) => cues.map((c) => {
  const ns = c.kind === 'chord' ? [c.n] : c.targets.map((x) => x.n);
  return { ...c, startSec: Math.min(...ns) * spacing, durSec: ns.length * spacing };
});
