// Live marks read a judged note through the same mark rule as Practice
// (markFor), so the same note at the same moment gets the same mark in both,
// including a keyboard's wrong note at the right time ("wrong", not "missed").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLiveMarker, verdictsFor } from '../../src/song/live-marks.js';
import { judgeAttempt, passesRule } from '../../src/ui/songs/practice.js';
import { scoreTake, noteMark } from '../../src/core/groove.js';
import { HIT_MS } from '../../src/core/timing-windows.js';

const OPTS = { bpm: 60, ticksPerQuarter: 480, policy: 'exact', timed: true };
const one = (midi) => ({ notes: [{ start: 0, dur: 480, midi }], cues: [{ i: 0, startTick: 0, startSec: 0, durSec: 1, kind: 'key', targets: [{ n: 0, midi }], accepts: [[{ midi }]], checkable: true }] });
const practice = (target, heard, at) => noteMark(scoreTake({ onsets: [{ t: at, midi: heard }], grid: [0], expected: [{ beat: 0, midi: target }], latencyMs: 0, windowMs: HIT_MS }).notes[0]);

test('keyboard: a wrong note inside the window is "wrong" live, at the end and in Practice; outside it, "missed"', () => {
  for (const ms of [-190, -140, -40, 0, 30, 100, 149, 151, 220]) {
    const { notes, cues } = one(60);
    const ev = { midi: 62, atSec: ms / 1000, source: 'midi' };
    const live = createLiveMarker({ cues, notes, judgeOptions: OPTS, passRule: { hitRate: 1, maxMeanErrorMs: 150, maxExtras: 0 } });
    live.onInput(ev);
    const judged = judgeAttempt(notes, [ev], OPTS);
    const want = practice(60, 62, ms / 1000);
    assert.equal(want, Math.abs(ms) <= HIT_MS ? 'wrong' : 'missed', `Practice at ${ms} ms`);
    assert.equal(verdictsFor(judged, notes, [ev], OPTS)[0], want, `final at ${ms} ms`);
    assert.equal(live.marksAt(Infinity).cues[0].verdict, want, `live at the end, ${ms} ms`);
    assert.equal(live.finalFromLive().verdicts[0], want);
    assert.equal(live.finalFromLive().passed, passesRule(judged, { hitRate: 1, maxMeanErrorMs: 150, maxExtras: 0 }), 'pass/fail is the judge\'s, unchanged');
    assert.equal(judged.matches[0].ok, false, 'the judge itself still counts it a miss plus an extra');
  }
});

test('the right note at any moment reads the same in Songs and Practice', () => {
  for (const ms of [-200, -151, -150, -100, -61, -59, 0, 59, 61, 110, 150, 151, 300]) {
    const { notes, cues } = one(60);
    const live = createLiveMarker({ cues, notes, judgeOptions: OPTS });
    live.onInput({ midi: 60, atSec: ms / 1000, source: 'midi' });
    assert.equal(live.marksAt(Infinity).cues[0].verdict, practice(60, 60, ms / 1000), `${ms} ms`);
  }
});

test('one wrong note marks one written note: two missed notes in its window, only the nearer is wrong', () => {
  const notes = [{ start: 0, dur: 48, midi: 60 }, { start: 48, dur: 48, midi: 64 }]; // 0 s and 0.1 s
  const evs = [{ midi: 70, atSec: 0.09, source: 'midi' }];
  assert.deepEqual(verdictsFor(judgeAttempt(notes, evs, OPTS), notes, evs, OPTS), ['missed', 'wrong']);
});

test('the final result\'s marks per cue (cueMarks) equal the live marks at the end, on every starter groove and song', async () => {
  const { cueMarks } = await import('../../src/song/live-marks.js');
  const { byId } = await import('../../src/instruments/index.js');
  const { starterGrooves, starterSongs } = await import('../../src/song/starter/index.js');
  const { lessonsFor } = await import('../helpers/lessons.mjs');
  let runs = 0;
  for (const [songs, id] of [[starterGrooves, 'drum-kit'], [starterSongs.slice(0, 6), 'kbd'], [starterSongs.slice(0, 6), 'gtr']]) {
    for (const song of songs) {
      for (const L of lessonsFor(song, byId[id])) {
        const evs = [];
        L.list.cues.forEach((c, i) => c.targets.forEach((x, k) => {
          const due = c.startSec != null ? c.startSec : i * 0.5;
          if ((i + k) % 5 === 3) return; // a miss
          const wrong = (i + k) % 7 === 2;
          evs.push({ ...(x.piece ? { piece: wrong ? 'snare' : x.piece } : { midi: (x.midi ?? 60) + (wrong ? 1 : 0) }), atSec: due + ((i % 3) - 1) * 0.07, source: 'midi' });
        }));
        const live = createLiveMarker({ cues: L.list.cues, notes: L.step.notes, judgeOptions: L.judgeOptions });
        evs.forEach((ev) => live.onInput(ev));
        const judged = judgeAttempt(L.step.notes, evs, L.judgeOptions);
        assert.deepEqual(cueMarks(L.list.cues, L.step.notes, judged, verdictsFor(judged, L.step.notes, evs, L.judgeOptions)), live.marksAt(Infinity).cues, L.at);
        runs++;
      }
    }
  }
  assert.ok(runs > 50, String(runs));
});
