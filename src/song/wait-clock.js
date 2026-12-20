// "Wait for me": a song clock over a cue list (src/song/cue-list.js) that runs
// normally until the next cue is due, then HOLDS there (song time frozen) until
// the input that cue accepts arrives, then resumes from that point. Pure: every
// time is a parameter (wall seconds, the caller's audio clock); song seconds are
// the cue list's startSec. On screen in Songs (src/ui/songs.js, "Wait for me").
//
// createWaitClock({ cues, now, startSec = 0, groupMs = HIT_MS, earlyMs = HIT_MS, policy = 'exact' })
//   tick(nowSec)  -> { cueIndex, holding, songSec, holdAtSec }
//   onInput({ piece | midi, alt, atSec, source }) -> { accepted, completed, cueIndex }
//   skip(nowSec)  -> tick result, with the current cue passed
//   songAt(wallSec), wallAt(songSec) -> the mapping the backing track, click and
//   picture follow; wallAt is null past a hold that has not been released yet.
// cueIndex is the cue being waited for (cues.length when all are done);
// holdAtSec is the song time the clock will next hold at (null: none ahead).
//
// The rules:
// - It never traps you. A cue holds only if the input can check it
//   (cue.checkable) and it is not a chord (the strum judge needs audio, so a
//   chord is uncheckable here). Any other cue passes on time, or on any input
//   inside its window. skip() always moves on.
// - What counts is what the judge counts: a drum by its piece id (a learned
//   MIDI map's id, never the note number) or the shared hi-hat partner (alt),
//   a note by judgePitch under the judge's octave policy.
// - A cue with several targets (kick + hi-hat, a keyboard chord) completes when
//   every target has its own accepted input and they all land within groupMs of
//   each other (wall time: song time is frozen in a hold). A repeat of a drum
//   already hit replaces it; anything older than the window falls away.
//   From a microphone ONE accepted input completes the cue: a mic hears drums
//   struck together as one onset, and a pitch tracker hears one note at a time.
// - An input counts for the cue being waited for when it lands inside earlyMs
//   before the cue and nearer it than the cue before (ties go to the earlier
//   cue, as in the judge's nearest-onset matching). A cue played early in full
//   is passed and never holds. A wrong input does nothing.
// - Untimed cues (startSec null) wait in order; songSec is null.
// - History is never rewritten: an input delivered after a later tick
//   releases the hold at the latest time already reported.
import { HIT_MS } from '../core/timing-windows.js';
import { judgePitch } from '../core/judge.js';

// Exported: the gate that books sounds around a hold (src/song/wait-gate.js) uses the same rule.
export const holdsCue = (cue) => cue.checkable && cue.kind !== 'chord';
const holds = holdsCue;

function accepts(list, ev, policy) {
  return list.some((a) => a === 'any'
    || (typeof a === 'string' && (a === ev.piece || a === ev.alt))
    || (a === null && ev.piece == null)
    || (a && typeof a === 'object' && a.midi != null && judgePitch({ heardMidi: ev.midi, targetMidi: a.midi, policy }).ok));
}

export function createWaitClock({ cues, now = 0, startSec = 0, groupMs = HIT_MS, earlyMs = HIT_MS, policy = 'exact' }) {
  const segs = [{ wall: now, song: startSec, held: false }];
  let last = now;
  let index = cues.findIndex((c) => c.startSec == null || c.startSec >= startSec - 1e-9);
  if (index === -1) index = cues.length;
  let hits = [];
  const seg = () => segs[segs.length - 1];
  const holding = () => seg().held;

  function songAt(wall) {
    let s = segs[0];
    for (const x of segs) if (x.wall <= wall) s = x;
    return s.held ? s.song : s.song + (wall - s.wall);
  }
  function nextHold() {
    for (let i = index; i < cues.length; i++) if (cues[i].startSec != null && holds(cues[i])) return cues[i].startSec;
    return null;
  }
  function wallAt(song) {
    const ahead = nextHold();
    if (ahead != null && song > ahead + 1e-9) return null;
    for (let k = 0; k < segs.length; k++) {
      const x = segs[k], next = segs[k + 1];
      if (x.held) { if (Math.abs(song - x.song) < 1e-9) return x.wall; continue; }
      if (song >= x.song - 1e-9 && (!next || song <= next.song + 1e-9)) return x.wall + (song - x.song);
    }
    return song < segs[0].song ? segs[0].wall + (song - segs[0].song) : null;
  }
  function pass(wall) {
    if (holding()) segs.push({ wall, song: seg().song, held: false });
    index++;
    hits = [];
  }
  function state() {
    const cue = cues[index];
    const untimed = !!cue && cue.startSec == null;
    return { cueIndex: index, holding: untimed || holding(), songSec: untimed || (!cue && cues.length && cues[cues.length - 1].startSec == null) ? null : songAt(last), holdAtSec: nextHold() };
  }
  function tick(nowSec) {
    last = Math.max(last, nowSec);
    while (index < cues.length && !holding()) {
      const cue = cues[index];
      if (cue.startSec == null) break;
      const x = seg(), at = x.wall + (cue.startSec - x.song);
      if (at > last) break;
      if (holds(cue)) segs.push({ wall: at, song: cue.startSec, held: true });
      else { index++; hits = []; }
    }
    return state();
  }
  function onInput(ev) {
    tick(ev.atSec);
    const wall = Math.max(ev.atSec, last);
    const no = { accepted: false, completed: false, cueIndex: index };
    const cue = cues[index];
    if (!cue) return no;
    if (cue.startSec != null && !holding()) {
      const song = songAt(ev.atSec), prev = cues[index - 1];
      if (song < cue.startSec - earlyMs / 1000) return no;
      if (prev && prev.startSec != null && song <= (prev.startSec + cue.startSec) / 2) return no;
    }
    if (!holds(cue)) { pass(wall); return { accepted: true, completed: true, cueIndex: index }; }
    const ks = cue.accepts.map((list, k) => (accepts(list, ev, policy) ? k : -1)).filter((k) => k >= 0);
    if (!ks.length) return no;
    if (ev.source === 'mic') { pass(wall); return { accepted: true, completed: true, cueIndex: index }; }
    const k = ks.find((j) => !hits.some((h) => h.k === j)) ?? ks[0];
    hits = hits.filter((h) => h.k !== k && ev.atSec - h.at <= groupMs / 1000 + 1e-9).concat({ k, at: ev.atSec });
    if (hits.length < cue.targets.length) return { accepted: true, completed: false, cueIndex: index };
    pass(wall);
    return { accepted: true, completed: true, cueIndex: index };
  }
  function skip(nowSec = last) {
    tick(nowSec);
    if (index < cues.length) pass(last);
    return tick(last);
  }
  return { tick, onInput, skip, songAt, wallAt };
}
