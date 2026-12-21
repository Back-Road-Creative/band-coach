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
// A time within a microsecond of a cue's start is that cue: Wait for me holds song
// time exactly on a cue's start, and reading it back through the try's start and
// the latency can come out a rounding error early, which left the picture on the
// cue before while the clock waited on this one.
const START_EPS = 1e-6;
export function cueAt(cues, at) {
  let i = -1;
  while (i + 1 < cues.length && cues[i + 1].startSec <= at + START_EPS) i++;
  if (i < 0) return { now: null, next: cues.length ? 0 : null };
  const c = cues[i], after = cues[i + 1];
  const end = c.startSec + Math.min(c.durSec, after ? after.startSec - c.startSec : Infinity);
  return { now: at < end ? i : null, next: c.next };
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

// The guard's cues to check on this frame: every cue that has started since
// `done` (the last one checked, -1 before any), in order, so a frame that lands
// late, past several cues, still checks each of them.
export function cuesToCheck(cues, done, at) {
  const out = [];
  for (let i = done + 1; i < cues.length && cues[i].startSec <= at + START_EPS; i++) out.push(i); // the same start rule as cueAt
  return out;
}

// Untimed in-order pitched step: NOW is the first cue the judge's forward search has not
// found in `played` (a wrong note is skipped, as the judge skips it). `same`: its pitch test.
export function orderCue(cues, played, same) {
  let from = 0, i = 0;
  for (; i < cues.length; i++) {
    let to = from;
    for (const x of cues[i].targets) {
      let k = from;
      while (k < played.length && !same(played[k].midi, x.midi)) k++;
      if (k === played.length) return i;
      to = Math.max(to, k + 1);
    }
    from = to;
  }
  return i;
}

// The keys of earlier cues still sounding when cue `i` starts (a held left-hand note).
export const heldAt = (cues, i) => (i == null || cues[i].startSec == null ? [] : cues.slice(0, i).flatMap((c) => c.targets.filter((x) => x.durSec != null && c.startSec + x.durSec > cues[i].startSec + 1e-6)));
