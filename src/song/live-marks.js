// Marks while you play, from the SAME judge that gives the final result: at any
// moment the marks are what judgeAttempt (src/ui/songs/practice.js) says about
// the inputs so far, read through one verdict mapping (verdictOf). At the end
// they are judgeAttempt's per-note result, so live and final cannot disagree.
// Pure; every time is song seconds from the step origin (the judge's atSec).
// Not on screen yet.
//
// createLiveMarker({ cues, notes, judgeOptions, passRule })
//   onInput(ev)       an input as the judge takes it ({ piece | midi, atSec, source, ... })
//   marksAt(nowSec) -> { cues: [{ i, verdict, targets: [{ n, verdict, settled }] }], extras }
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
import { HIT_MS, timingVerdict } from '../core/timing-windows.js';

// The one reading of a judged note as a mark (Practice reads hits the same way: a matched hit is never "missed").
export function verdictOf(match) {
  if (!match.ok) return 'missed';
  if (match.pieceOk === false) return 'wrong';
  return match.errorMs == null ? 'on-time' : timingVerdict(match.errorMs, Infinity);
}
const RANK = { missed: 4, wrong: 3, early: 2, late: 2, 'on-time': 1 };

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

  function marksAt(nowSec) {
    const played = inputs.filter((ev) => ev.atSec <= nowSec);
    const key = inputs.length + ':' + played.length;
    if (!cache || cache.key !== key) { const result = judge(played); cache = { key, result, match: byNote(result) }; }
    const { result, match } = cache;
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
        let verdict = (m.ok && due) || over ? verdictOf(m) : null;
        // A drum struck with its partner arrives a moment apart: the first one alone is not "wrong" yet.
        if (verdict === 'wrong' && !over && !settled && nowSec < m.played.atSec + HIT_MS / 1000) verdict = null;
        return { n: t.n, verdict, settled, m };
      });
      const worst = targets.some((t) => t.verdict == null) ? null : targets.reduce((a, b) => (RANK[b.verdict] > RANK[a.verdict] || (RANK[b.verdict] === RANK[a.verdict] && Math.abs(b.m.errorMs || 0) > Math.abs(a.m.errorMs || 0)) ? b : a));
      return { i, verdict: worst && worst.verdict, targets: targets.map(({ n, verdict, settled: s }) => ({ n, verdict, settled: s })) };
    });
    return { cues: out, extras: result.extras.list };
  }

  function finalFromLive() {
    const result = judge(inputs);
    const match = byNote(result);
    return { result, verdicts: notes.map((note) => verdictOf(match.get(note))), passed: passesRule(result, passRule) };
  }

  return { onInput: (ev) => { inputs.push(ev); }, marksAt, finalFromLive };
}
