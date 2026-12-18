// Strum-along lessons (src/song/chord-lesson.js): steps built from a song's
// chord changes for a guitar-family or keyboard instrument.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildChordLessonPlan, chordWindows, isChordSong, canStrum, patternEvents, DEFAULT_PATTERN_NAME } from '../../src/song/chord-lesson.js';
import { parseChordChart, chartToSong } from '../../src/song/chord-chart.js';
import { nextStep } from '../../src/song/lesson.js';
import { passesRule } from '../../src/core/pass-rule.js';
import { byId } from '../../src/instruments/index.js';

const song8 = chartToSong(parseChordChart('G C G D G C D G'), { id: 'eight', title: 'Eight bars' });
const guitar = byId.gtr, keyboard = byId.kbd, violin = byId.violin;

test('which songs and instruments get a strum-along lesson', () => {
  assert.equal(isChordSong(song8), true);
  assert.equal(isChordSong({ ...song8, chords: [] }), false);
  assert.equal(canStrum(guitar), true);
  assert.equal(canStrum(keyboard), true);
  assert.equal(canStrum(violin), false);
});

test('chord windows run from each change to the next, the last to the end of the song', () => {
  const w = chordWindows(song8);
  assert.equal(w.length, 8);
  assert.deepEqual([w[0].start, w[0].end, w[0].symbol], [0, 1920, 'G']);
  assert.deepEqual(w[0].pcs, [7, 11, 2]);
  assert.equal(w[7].end, 8 * 1920);
});

test('the default pattern is four downs a bar in 4/4, one strum per beat', () => {
  assert.equal(DEFAULT_PATTERN_NAME, 'Four downs');
  const ev = patternEvents(song8, 0, 1920);
  assert.deepEqual(ev.map((e) => [e.start, e.dir, e.symbol]), [[0, 'down', 'G'], [480, 'down', 'G'], [960, 'down', 'G'], [1440, 'down', 'G']]);
  const waltz = chartToSong(parseChordChart('3/4\nG C'), { id: 'w', title: 'W' });
  assert.equal(patternEvents(waltz, 0, 1440).length, 3);
});

test('steps per 4-bar phrase: shapes, change on the beat, pattern at 55%, tempo ladder; then the whole song', () => {
  const plan = buildChordLessonPlan(song8, guitar, { level: 1 });
  assert.equal(plan.partId, 'chords');
  assert.equal(plan.chordLesson, true);
  const kinds = plan.steps.map((s) => s.kind + (s.tempoScale ? '@' + s.tempoScale : ''));
  const phrase = ['chord-shapes', 'chord-change@0.75', 'phrase-slow@0.55', 'tempo-ladder@0.6', 'tempo-ladder@0.75', 'tempo-ladder@0.9', 'tempo-ladder@1'];
  assert.deepEqual(kinds, [...phrase, ...phrase, 'whole@1']);
  assert.ok(plan.steps.every((s) => s.strum === true));
  const shapes = plan.steps[0];
  assert.equal(shapes.bpm, 0, 'shapes is untimed');
  assert.deepEqual(shapes.notes.map((n) => n.symbol), ['G', 'C', 'G', 'D']);
  const change = plan.steps[1];
  assert.equal(change.notes.length, 4, 'one strum per bar');
  const slow = plan.steps[2];
  assert.equal(slow.notes.length, 16, 'four downs a bar for four bars');
  assert.equal(plan.steps[14].notes.length, 32, 'whole song, full pattern');
});

test('strum events carry what the view and judge need, and no pitch to credit as a note', () => {
  const plan = buildChordLessonPlan(song8, guitar);
  const e = plan.steps[2].notes[0];
  assert.equal(e.midi, null);
  assert.deepEqual(e.pcs, [7, 11, 2]);
  assert.equal(e.symbol, 'G');
  assert.equal(e.dir, 'down');
  assert.ok(Array.isArray(e.voicing) && e.voicing.length >= 3);
});

test('pass rules: shapes needs every chord; timed steps judge timing; stray strums never fail a step', () => {
  const plan = buildChordLessonPlan(song8, guitar);
  assert.equal(plan.steps[0].passRule.hitRate, 1);
  assert.equal(plan.steps[0].passRule.maxMeanErrorMs, null);
  for (const s of plan.steps.filter((x) => x.kind !== 'chord-shapes')) {
    assert.equal(s.passRule.maxExtras, null);
    assert.ok(s.passRule.maxMeanErrorMs > 0);
  }
  const allRight = { hitRate: 1, meanErrorMs: 40, judgedCount: 4, extras: { count: 5, list: [] } };
  // a change step has few chords, so one wrong chord in four is a fail
  assert.equal(passesRule({ hitRate: 0.75, meanErrorMs: 40, judgedCount: 4, extras: { count: 0, list: [] } }, plan.steps[1].passRule), false);
  assert.equal(passesRule(allRight, plan.steps[1].passRule), true);
});

test('the normal lesson flow (nextStep) drives a chord plan, ladder drop-back included', () => {
  const plan = buildChordLessonPlan(song8, guitar);
  assert.equal(nextStep(plan, [{ stepIndex: 0, passed: true }]), 1);
  assert.equal(nextStep(plan, [{ stepIndex: 4, passed: false }, { stepIndex: 4, passed: false }]), 3);
});

test('an instrument that cannot strum gets no plan', () => {
  assert.throws(() => buildChordLessonPlan(song8, violin), /can't play chords/);
});
