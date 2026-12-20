// The try's "N of M notes" (the pass line, and the failed try's "Missed ... N of
// M") and its marks row come from ONE reading of the judge: the count is the
// number of notes marked on time, early or late. Before, the count was the
// judge's hitCount, which also counts a hit the marks call missed (more than
// 150 ms off, Practice's window) or wrong (the wrong drum), so the line could
// say 8 of 8 under a row showing a cross. Pass/fail is the judge's, unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLiveMarker, judgeTry } from '../../src/song/live-marks.js';
import { judgeAttempt, passesRule, firstCorrection } from '../../src/ui/songs/practice.js';
import { byId } from '../../src/instruments/index.js';
import { starterGrooves, starterSongs } from '../../src/song/starter/index.js';
import { lessonsFor } from '../helpers/lessons.mjs';
import { perform, KINDS } from '../helpers/tries.mjs';

const TIMED = new Set(['on-time', 'early', 'late']);

function check(L, kind, seed, source, stats) {
  const { step, list, judgeOptions } = L, at = `${L.at} ${kind}`;
  const evs = perform(L, kind, seed, source);
  const live = createLiveMarker({ cues: list.cues, notes: step.notes, judgeOptions, passRule: step.passRule });
  evs.forEach((ev) => live.onInput(ev));
  const row = live.marksAt(Infinity).cues.flatMap((c) => c.targets.map((x) => x.verdict));
  const r = judgeTry(step.notes, evs, judgeOptions);
  assert.equal(r.marked, row.filter((v) => TIMED.has(v)).length, `${at}: the count line equals the on-time, early and late marks`);
  assert.equal(passesRule(r, step.passRule), passesRule(judgeAttempt(step.notes, evs, judgeOptions), step.passRule), `${at}: pass/fail unchanged`);
  const line = firstCorrection(r, step.passRule), n = line && line.match(/(\d+) of (\d+)/);
  if (n) { assert.equal(Number(n[1]), r.marked, `${at}: "${line}"`); stats.lines++; }
  if (r.marked !== r.hitCount) stats.differ++;
  stats.runs++;
}

test('the count line equals the marks row on every generated try (drums MIDI and mic, guitar, keyboard)', (t) => {
  const stats = { runs: 0, differ: 0, lines: 0 };
  const kinds = [...KINDS, 'far'];
  for (const song of starterGrooves) for (const L of lessonsFor(song, byId['drum-kit'])) kinds.forEach((k, s) => check(L, k, s + 1, 'midi', stats));
  for (const song of starterGrooves.slice(0, 4)) for (const L of lessonsFor(song, byId['drum-kit'], { input: 'mic' })) kinds.forEach((k, s) => check(L, k, s + 5, 'mic', stats));
  for (const id of ['gtr', 'kbd']) for (const song of starterSongs.slice(0, 8)) for (const L of lessonsFor(song, byId[id])) kinds.forEach((k, s) => check(L, k, s + 11, 'midi', stats));
  // The old count (hitCount) disagreed with the row on some of these: the property has teeth.
  assert.ok(stats.runs > 1000 && stats.differ > 20 && stats.lines > 20, JSON.stringify(stats));
  t.diagnostic(JSON.stringify(stats));
});
