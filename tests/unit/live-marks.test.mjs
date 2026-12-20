// Part C live-equals-final: the marks shown while playing come from the same
// judge as the final result. For many generated performances on drums (MIDI and
// microphone), guitar single notes and keyboard (two hands, so chords), the live
// marks at the end equal judgeAttempt's per-note result note for note, pass/fail
// equals, a settled mark never changes, and a mark only changes when an input
// arrives (time alone only fills in a blank).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLiveMarker, verdictOf, verdictsFor } from '../../src/song/live-marks.js';
import { judgeAttempt, passesRule } from '../../src/ui/songs/practice.js';
import { VERDICT_IDS } from '../../src/core/verdicts.js';
import { DRUM } from '../../src/core/drum-table.js';
import { byId } from '../../src/instruments/index.js';
import { starterGrooves, starterSongs } from '../../src/song/starter/index.js';
import { lessonsFor } from '../helpers/lessons.mjs';

const PIECE_IDS = Object.keys(DRUM);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

// The learner's hits for a lesson: every target at its cue time (untimed: half a second apart), then bent.
function perform(L, kind, seed, source = 'midi') {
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
    if ((kind === 'missed' || kind === 'mixed') && r() < 0.2) return;
    if ((kind === 'wrong' || kind === 'mixed') && r() < 0.2) ev = wrong(t);
    evs.push({ ...ev, atSec: due + off, source });
    if ((kind === 'extras' || kind === 'mixed') && r() < 0.2) evs.push({ ...wrong(t), atSec: due + 0.04 + r() * 0.05, source });
    if (kind === 'double' && r() < 0.3) evs.push({ ...ev, atSec: due + off + 0.03, source });
  }));
  if (kind === 'mic-then-midi') evs.forEach((ev, j) => { if (j >= evs.length / 2) ev.source = 'midi'; });
  return evs.sort((a, b) => a.atSec - b.atSec);
}

const flat = (marks) => marks.cues.flatMap((c) => c.targets);

function check(L, kind, seed, source, stats) {
  const { step, list, judgeOptions } = L;
  const evs = perform(L, kind, seed, source);
  const at = `${L.at} ${kind}${source === 'mic' ? ' (mic)' : ''}`;
  const live = createLiveMarker({ cues: list.cues, notes: step.notes, judgeOptions, passRule: step.passRule });
  const judged = judgeAttempt(step.notes, evs, judgeOptions);
  // Changed when the marks went on screen: the final reading is verdictsFor, which adds
  // Practice's "wrong note at the right time" (a missed pitched note with a left-over
  // input inside its window is wrong) to verdictOf; the property tested is unchanged.
  const final = verdictsFor(judged, step.notes, evs, judgeOptions);
  // sample just before and after every input, and around every cue's time
  const times = new Set([-1]);
  evs.forEach((ev) => { times.add(ev.atSec - 1e-6); times.add(ev.atSec); });
  list.cues.forEach((c) => { if (c.startSec != null) [0.02, 0.07, 0.2, 0.4].forEach((d) => times.add(c.startSec + d)); });
  const samples = [...times].sort((a, b) => a - b);
  let fed = 0, prev = null, prevFed = 0;
  const shown = new Map();
  for (const t of samples) {
    while (fed < evs.length && evs[fed].atSec <= t) live.onInput(evs[fed++]);
    const marks = flat(live.marksAt(t));
    marks.forEach((m) => {
      assert.ok(m.verdict === null || VERDICT_IDS.includes(m.verdict), at);
      if (m.settled) assert.equal(m.verdict, final[m.n], `${at}: a settled mark is final (note ${m.n} at ${t})`);
      const before = shown.get(m.n);
      if (before && m.verdict !== before) {
        stats.flips[judgeOptions.percussion || judgeOptions.onsetsOnly ? 'onset' : 'pitched']++;
        if (['perfect', 'small-early', 'small-late'].includes(kind)) assert.fail(`${at}: a clean try's mark changed (note ${m.n}: ${before} -> ${m.verdict} at ${t})`);
      }
      shown.set(m.n, m.verdict);
    });
    if (prev && fed === prevFed) {
      marks.forEach((m, j) => {
        if (m.verdict !== prev[j].verdict) assert.equal(prev[j].verdict, null, `${at}: a shown mark changes only when an input arrives (note ${m.n} ${prev[j].verdict} -> ${m.verdict})`);
      });
    }
    prev = marks; prevFed = fed;
  }
  const end = live.finalFromLive();
  assert.deepEqual(end.verdicts, final, at + ': live equals final, note for note');
  assert.deepEqual(flat(live.marksAt(Infinity)).sort((a, b) => a.n - b.n).map((m) => m.verdict), final, at + ': the marks on screen at the end');
  assert.equal(end.passed, passesRule(judged, step.passRule), at + ': pass/fail');
  assert.equal(live.marksAt(Infinity).extras.length, judged.extras.count, at + ': extras');
  assert.equal(end.result.hitRate, judged.hitRate);
  stats.runs++;
  if (end.passed) stats.passed++;
}

const KINDS = ['perfect', 'small-early', 'small-late', 'early', 'late', 'jitter', 'missed', 'wrong', 'extras', 'double', 'mixed'];

test('live equals final on drums over USB/MIDI: every starter groove, many performances', (t) => {
  const stats = { runs: 0, passed: 0, flips: { onset: 0, pitched: 0 } };
  for (const song of starterGrooves) for (const L of lessonsFor(song, byId['drum-kit'])) KINDS.forEach((k, s) => check(L, k, s + 1, 'midi', stats));
  assert.ok(stats.runs > 300 && stats.passed > 50 && stats.passed < stats.runs, JSON.stringify(stats));
  t.diagnostic(JSON.stringify(stats));
});

test('live equals final on drums from a microphone, and when a MIDI hit takes over from the mic', (t) => {
  const stats = { runs: 0, passed: 0, flips: { onset: 0, pitched: 0 } };
  for (const song of starterGrooves.slice(0, 4)) {
    for (const L of lessonsFor(song, byId['drum-kit'], { input: 'mic' })) {
      ['perfect', 'jitter', 'missed', 'double', 'mixed'].forEach((k, s) => check(L, k, s + 7, 'mic', stats));
      check(L, 'mic-then-midi', 3, 'mic', stats);
    }
  }
  assert.ok(stats.runs > 100, JSON.stringify(stats));
  t.diagnostic(JSON.stringify(stats));
});

for (const id of ['gtr', 'kbd']) {
  test(`live equals final on ${id === 'gtr' ? 'guitar single notes' : 'keyboard, two hands included'}: starter songs, many performances`, (t) => {
    const stats = { runs: 0, passed: 0, flips: { onset: 0, pitched: 0 } };
    const songs = id === 'gtr' ? starterSongs.slice(0, 8) : starterSongs;
    for (const song of songs) for (const L of lessonsFor(song, byId[id])) KINDS.forEach((k, s) => check(L, k, s + 11, 'midi', stats));
    assert.ok(stats.runs > 300 && stats.passed > 50, JSON.stringify(stats));
    t.diagnostic(JSON.stringify(stats));
  });
}

test('the documented re-pairing: a D played in the E\'s place shows early, then on time once the phrase shows what happened', () => {
  // E D C D E E E, one a second; the learner plays D for the first E, then the rest right.
  const notes = [64, 62, 60, 62, 64, 64, 64].map((midi, i) => ({ start: i * 480, dur: 480, midi }));
  const cues = notes.map((n, i) => ({ i, startTick: n.start, startSec: i, durSec: 1, kind: 'key', targets: [{ n: i, midi: n.midi }], accepts: [[{ midi: n.midi }]], checkable: true }));
  const opts = { bpm: 60, ticksPerQuarter: 480, policy: 'exact', timed: true };
  const live = createLiveMarker({ cues, notes, judgeOptions: opts, passRule: { hitRate: 0.8, maxMeanErrorMs: 150, maxExtras: 0 } });
  [62, 62, 60, 62, 64, 64, 64].forEach((midi, i) => live.onInput({ midi, atSec: i, source: 'midi' }));
  const d = (now) => live.marksAt(now).cues[1].targets[0];
  // Was 'early': the first D is a second early, outside Practice's 150 ms window, so through
  // markFor (the Part E rule live marks now use) it reads "missed". The re-pairing it
  // documents is unchanged; on screen an unsettled pitched mark is drawn neutral anyway.
  assert.deepEqual(d(1.5), { n: 1, verdict: 'missed', settled: false }, 'after two Ds the judge pairs the first D with this note');
  assert.equal(d(4.5).verdict, 'on-time', 'the phrase shows the second D was this note');
  assert.equal(live.finalFromLive().verdicts[1], 'on-time');
  // Was 'missed': the D played at the E's moment is a wrong note at the right time, which
  // Practice marks wrong (Part E open issue, resolved toward Practice when the marks went on screen).
  assert.equal(live.marksAt(9).cues[0].targets[0].verdict, 'wrong');
});

test('verdictOf reads a judged note the way Practice reads a hit', () => {
  assert.equal(verdictOf({ ok: false }), 'missed');
  assert.equal(verdictOf({ ok: true, pieceOk: false, errorMs: 0 }), 'wrong');
  assert.equal(verdictOf({ ok: true, errorMs: null }), 'on-time');
  assert.equal(verdictOf({ ok: true, errorMs: -70 }), 'early');
  // Was 'late' ("a matched hit is never missed by timing"). The plan's Part E asks live marks
  // to read a hit through markFor so Songs and Practice agree by construction: past the
  // 150 ms window Practice says the hit was not this note's, so the mark says missed.
  assert.equal(verdictOf({ ok: true, errorMs: 400 }), 'missed', 'past the window, as Practice reads it (markFor)');
  assert.equal(verdictOf({ ok: true, errorMs: 140 }), 'late');
  assert.equal(verdictOf({ ok: false }, true), 'wrong', 'a missed note with a wrong one in its window');
  assert.equal(verdictOf({ ok: true, pieceOk: null, errorMs: 10 }), 'on-time', 'a drum the mic could not name is not held against you');
});

test('chord (strum) cues get no live mark', () => {
  const notes = [{ start: 0, dur: 480, symbol: 'G', pcs: [7, 11, 2] }];
  const cues = [{ i: 0, startTick: 0, startSec: 0, durSec: 1, kind: 'chord', n: 0, targets: [{ pc: 7 }, { pc: 11 }, { pc: 2 }], accepts: [{ symbol: 'G' }], checkable: true }];
  const live = createLiveMarker({ cues, notes, judgeOptions: { bpm: 60, onsetsOnly: true } });
  live.onInput({ midi: 55, atSec: 0 });
  assert.equal(live.marksAt(5).cues[0].verdict, null);
});
