// Marks while you play, from the SAME judge that gives the final result: at any
// moment the marks are what judgeAttempt (src/ui/songs/practice.js) says about
// the inputs so far, read through one verdict mapping (verdictOf). At the end
// they are judgeAttempt's per-note result, so live and final cannot disagree.
// Pure; every time is song seconds from the step origin (the judge's atSec).
// On screen in Songs (src/ui/songs/try-marks.js).
//
// createLiveMarker({ cues, notes, judgeOptions, passRule })
//   onInput(ev)       an input as the judge takes it ({ piece | midi, atSec, source, ... })
//   marksAt(nowSec, wallSec = nowSec) -> { cues: [{ i, verdict, targets: [{ n, verdict, settled }] }], extras }
//   finalFromLive() -> { result, verdicts, passed }  (verdicts[n] per step note)
// A verdict is an id from src/core/verdicts.js, or null (nothing to show yet).
// A target shows a mark once the judge pairs it with a hit (a timed pitched
// note no sooner than HIT_MS before it is due, so a wrong note that happens to
// be a later note's pitch does not mark that note ahead of time), or 'missed' once
// its time is over (timed: past the midpoint to the next cue, and for pitched
// notes at least HIT_MS after it; untimed: once a later note is paired).
// marksAt(Infinity) is the end of the try: every mark shown and settled.
// Chord (strum) cues get no live mark: the strum judge needs audio.
//
// The judge matches globally, so a mark can change after it is shown. Bounds:
// - A mark, once shown, changes only when an input arrives.
// - `settled: true` marks never change again. Drums and rhythm steps (each hit
//   goes to its nearest cue): settled once the clock passes the midpoint to the
//   next cue; the last cue settles at the end. Drums in order: settled once
//   enough hits have arrived for that beat. One exception holds these back: in
//   a drum try with microphone hits and no MIDI hit yet, the first MIDI hit
//   drops every mic hit (judgeAttempt's rule for an e-kit's echo), so a cue
//   holding a mic hit is not settled until a MIDI hit has arrived or the try ends.
// - Pitched steps (single notes, keyboard chords) settle only at the end: a
//   later note can re-pair an earlier one (the judge's in-order best match),
//   e.g. a D shown early because it was played in the E's place turns on time
//   once the real D and the rest of the phrase arrive.
// - Settling assumes inputs arrive in time order (pass nowSec net of latency).
import { judgeAttempt, phraseSec, passesRule } from '../ui/songs/practice.js';
import { HIT_MS, markFor } from '../core/timing-windows.js';

// The one reading of a judged note as a mark, through Practice's mark rule
// (markFor), so the same hit at the same moment gets the same mark in both.
// `near`: a missed note with a left-over input inside its window (wrongNear).
export function verdictOf(match, near = false) {
  if (!match.ok) return near ? 'wrong' : 'missed';
  const wrong = match.pieceOk === false;
  return match.errorMs == null ? (wrong ? 'wrong' : 'on-time') : markFor({ errorMs: match.errorMs, wrong });
}

// A wrong note at the right time: the pitched judge pairs no note with it (a
// miss, and the input left over); Practice marks that note "wrong". Each
// left-over input with a pitch marks the nearest still-missed written note
// inside HIT_MS of it. Timed pitched steps only (drums carry pieceOk; an onset
// step has no pitch). `played`: the inputs the judge was given.
function wrongNear(result, played, o) {
  const out = new Set();
  if (o.percussion || o.onsetsOnly || o.timed === false) return out;
  const paired = new Set(result.matches.map((m) => m.played).filter(Boolean));
  const missed = result.matches.filter((m) => !m.ok).map((m) => ({ note: m.note, at: phraseSec(m.note.start, o.originTick || 0, o.bpm, o.ticksPerQuarter || 480, o.clock) }));
  played.filter((ev) => ev.midi != null && !paired.has(ev)).sort((a, b) => a.atSec - b.atSec).forEach((ev) => {
    let best = null;
    for (const x of missed) if (!out.has(x.note) && Math.abs(x.at - ev.atSec) * 1000 <= HIT_MS && (!best || Math.abs(x.at - ev.atSec) < Math.abs(best.at - ev.atSec))) best = x;
    if (best) out.add(best.note);
  });
  return out;
}

// The marks for a judged try, note by note (the final result screen's marks).
export function verdictsFor(result, notes, played, o) {
  const near = wrongNear(result, played, o), match = new Map(result.matches.map((m) => [m.note, m]));
  return notes.map((note) => verdictOf(match.get(note), near.has(note)));
}
// The judge's result for a try with its marks note by note (verdictsFor) and
// `marked`, the notes marked on time, early or late: the count the result line
// states, so it can never disagree with the marks row. Pass/fail reads the
// judge's own fields, untouched.
export function judgeTry(notes, played, o) {
  const result = judgeAttempt(notes, played, o);
  result.verdicts = verdictsFor(result, notes, played, o);
  result.marked = result.verdicts.filter((v) => v === 'on-time' || v === 'early' || v === 'late').length;
  return result;
}
const RANK = { missed: 4, wrong: 3, early: 2, late: 2, 'on-time': 1 };
// A cue's mark: its worst target's (the larger timing error between equals); null until every target has one.
const worst = (targets) => (targets.some((t) => t.verdict == null) ? null : targets.reduce((a, b) => (RANK[b.verdict] > RANK[a.verdict] || (RANK[b.verdict] === RANK[a.verdict] && Math.abs(b.m.errorMs || 0) > Math.abs(a.m.errorMs || 0)) ? b : a)).verdict);

// The final result's marks per cue, from the judge's result and verdictsFor:
// the same shape and the same per-cue rule as marksAt(Infinity).cues.
export function cueMarks(cues, notes, result, verdicts) {
  const match = new Map(result.matches.map((m) => [m.note, m]));
  return cues.map((c) => {
    if (c.kind === 'chord') return { i: c.i, verdict: null, targets: c.targets.map(() => ({ n: null, verdict: null, settled: false })) };
    const targets = c.targets.map((t) => ({ n: t.n, verdict: verdicts[t.n], settled: true, m: match.get(notes[t.n]) }));
    return { i: c.i, verdict: worst(targets), targets: targets.map(({ n, verdict, settled }) => ({ n, verdict, settled })) };
  });
}

export function createLiveMarker({ cues, notes, judgeOptions, passRule = null }) {
  const o = judgeOptions;
  const inputs = [];
  const orderOnly = !!o.percussion && o.timed === false;
  const onsets = !orderOnly && !!(o.onsetsOnly || o.percussion);
  const timed = o.timed !== false;
  const at = cues.map((c) => (timed ? phraseSec(c.startTick, o.originTick || 0, o.bpm, o.ticksPerQuarter || 480, o.clock) : null));
  const mid = at.map((t, i) => (i + 1 < at.length ? (t + at[i + 1]) / 2 : Infinity));
  const close = at.map((t, i) => (onsets && i + 1 < at.length ? mid[i] : Math.max(i + 1 < at.length ? mid[i] : t, t + HIT_MS / 1000)));
  const nearest = (ev) => at.reduce((k, t, j) => (Math.abs(ev.atSec - t) < Math.abs(ev.atSec - at[k]) ? j : k), 0);
  let cache = null;

  const judge = (played) => judgeAttempt(notes, played, o);
  const byNote = (result) => new Map(result.matches.map((m) => [m.note, m]));

  function marksAt(nowSec, wallSec = nowSec) {
    const played = inputs.filter((ev) => ev.atSec <= nowSec);
    const key = inputs.length + ':' + played.length;
    if (!cache || cache.key !== key) { const result = judge(played); cache = { key, result, match: byNote(result), near: wrongNear(result, played, o) }; }
    const { result, match, near } = cache;
    const sawMidi = played.some((ev) => ev.source === 'midi');
    const micRisk = o.percussion && !sawMidi && played.some((ev) => ev.source === 'mic');
    let lastPaired = -1;
    cues.forEach((c, i) => { if (c.kind !== 'chord' && c.targets.some((t) => match.get(notes[t.n]).ok)) lastPaired = i; });
    let needed = 0;
    const out = cues.map((c, i) => {
      if (c.kind === 'chord') return { i, verdict: null, targets: c.targets.map(() => ({ n: null, verdict: null, settled: false })) };
      needed += c.targets.length;
      const ended = nowSec === Infinity;
      const over = ended || (timed ? nowSec > close[i] : lastPaired > i);
      let settled = ended;
      if (onsets && !ended) settled = nowSec > mid[i] && !(micRisk && played.some((ev) => ev.source === 'mic' && nearest(ev) === i));
      if (orderOnly && !ended) settled = (sawMidi && o.percussion ? played.filter((ev) => ev.source !== 'mic') : played).length >= needed && !micRisk;
      const due = onsets || !timed || nowSec >= at[i] - HIT_MS / 1000;
      const targets = c.targets.map((t) => {
        const m = match.get(notes[t.n]);
        const w = !m.ok && near.has(notes[t.n]);
        let verdict = (m.ok && due) || over || (w && due) ? verdictOf(m, w) : null;
        // A drum struck with its partner arrives a moment apart: the first one alone is not "wrong" yet.
        // In wall time (an input's wallSec, from try-run.js): song time stands still on a held cue.
        if (verdict === 'wrong' && m.played && !over && !settled && wallSec < (m.played.wallSec ?? m.played.atSec) + HIT_MS / 1000) verdict = null;
        return { n: t.n, verdict, settled, m };
      });
      return { i, verdict: worst(targets), targets: targets.map(({ n, verdict, settled: s }) => ({ n, verdict, settled: s })) };
    });
    return { cues: out, extras: result.extras.list, result };
  }

  function finalFromLive() {
    const result = judge(inputs);
    const match = byNote(result);
    return { result, verdicts: verdictsFor(result, notes, inputs, o), passed: passesRule(result, passRule) };
  }

  return { onInput: (ev) => { inputs.push(ev); }, marksAt, finalFromLive };
}
