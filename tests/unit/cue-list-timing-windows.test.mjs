// Part A: one timing-strictness table and one verdict vocabulary, read by
// Songs (lesson pass rules, chord spread, strum tolerance) and Practice (the
// trainer's hit window and its on-time marks).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ON_TIME_MS, HIT_MS, HIT_MS_TIGHT, CHORD_SPREAD_MS, STEP_MEAN_MS, STRUM_MEAN_MS, timingVerdict } from '../../src/core/timing-windows.js';
import { VERDICTS, VERDICT_IDS } from '../../src/core/verdicts.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { buildChordLessonPlan } from '../../src/song/chord-lesson.js';
import { parseChordChart, chartToSong } from '../../src/song/chord-chart.js';
import { starterSongs } from '../../src/song/starter/index.js';
import { byId } from '../../src/instruments/index.js';
import { en, es } from '../../src/core/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// The values in force before Part A, recorded so a change to any of them is deliberate.
test('the table keeps every value that was in force before it existed', () => {
  assert.equal(ON_TIME_MS, 60, 'trainer: a hit within 60 ms is marked on time');
  assert.equal(HIT_MS, 150, 'trainer hit window, groove take and strum tolerance');
  assert.equal(HIT_MS_TIGHT, 110, 'trainer hit window past the last level');
  assert.equal(CHORD_SPREAD_MS, 80, 'Songs judge: notes of one chord may land this far apart');
  assert.deepEqual(STEP_MEAN_MS, { rhythm: 120, 'phrase-slow': 150, 'tempo-ladder': 100, chain: 120, whole: 120 });
  assert.deepEqual(STRUM_MEAN_MS, { 'chord-change': 150, 'phrase-slow': 150, 'tempo-ladder': 120, whole: 120 });
});

test('Songs pass rules read the table', () => {
  const plan = buildLessonPlan(starterSongs[0], starterSongs[0].parts[0].id, byId.gtr);
  for (const s of plan.steps) if (s.passRule && s.passRule.maxMeanErrorMs != null) assert.equal(s.passRule.maxMeanErrorMs, STEP_MEAN_MS[s.kind], s.kind);
  const chords = buildChordLessonPlan(chartToSong(parseChordChart('G C G D'), { id: 's', title: 'S' }), byId.gtr);
  for (const s of chords.steps) if (s.passRule.maxMeanErrorMs != null) assert.equal(s.passRule.maxMeanErrorMs, STRUM_MEAN_MS[s.kind], s.kind);
});

test('no copy of a window or mark colour is left in the code that judges', () => {
  assert.ok(!/0\.11 : 0\.15/.test(read('../../src/app.js')), 'trainer windows come from the table');
  assert.ok(!/< 0\.06/.test(read('../../src/app.js')), 'trainer on-time marks come from the table');
  assert.ok(!/o\.hit === null \? '#ff6b5e'/.test(read('../../src/app.js')), 'trainer mark colours come from the verdicts');
  assert.ok(!/CHORD_SPREAD_MS = 80/.test(read('../../src/ui/songs/practice.js')));
  assert.ok(!/STRUM_TOLERANCE_MS = 150/.test(read('../../src/song/strum.js')));
  assert.ok(!/maxMeanErrorMs: 1[025]0/.test(read('../../src/song/lesson.js') + read('../../src/song/chord-lesson.js')));
});

test('timingVerdict: on time inside 60 ms, early or late inside the window, missed outside it or with no hit', () => {
  assert.equal(timingVerdict(0), 'on-time');
  assert.equal(timingVerdict(-59), 'on-time');
  assert.equal(timingVerdict(60), 'late', 'the trainer marked on time strictly under 60 ms');
  assert.equal(timingVerdict(-100), 'early');
  assert.equal(timingVerdict(150), 'late');
  assert.equal(timingVerdict(151), 'missed');
  assert.equal(timingVerdict(120, HIT_MS_TIGHT), 'missed');
  assert.equal(timingVerdict(null), 'missed');
});

test('verdicts: every id has words in both languages, its own colour token and its own shape', () => {
  assert.deepEqual(VERDICT_IDS, ['on-time', 'early', 'late', 'missed', 'wrong', 'extra']);
  const css = read('../../src/styles.css');
  const shapes = new Set();
  for (const id of VERDICT_IDS) {
    const v = VERDICTS[id];
    assert.ok(en[v.key] && es[v.key] && en[v.key] !== es[v.key], v.key);
    const ref = new RegExp(v.token + ': var\\((--[a-z]+)\\)').exec(css);
    assert.ok(ref, v.token + ' is defined in styles.css from a meaning colour');
    assert.equal(new RegExp(ref[1] + ': (#[0-9a-f]+)').exec(css)[1], v.ink, v.id + ': the canvas ink is the dark theme\'s ' + ref[1]);
    shapes.add(v.shape);
  }
  assert.equal(shapes.size, VERDICT_IDS.length, 'colour is never the only signal: no two verdicts share a shape');
});
