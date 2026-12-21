import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dimsFromStep, assessmentLines } from '../../src/ui/songs/assessed.js';
import { isIndependentOk, summarizeEvents } from '../../src/core/learning-events.js';
import { judgeTry } from '../../src/song/live-marks.js';
import { byId } from '../../src/instruments/index.js';
import { starterGrooves } from '../../src/song/starter/index.js';
import { lessonsFor } from '../helpers/lessons.mjs';
import { perform, KINDS } from '../helpers/tries.mjs';

function rule(overrides = {}) {
  return { maxMeanErrorMs: 60, minDurationScore: 0.6, maxMeanAbsCents: 40, ...overrides };
}

function step(overrides = {}) {
  return { kind: 'phrase', passRule: rule(), ...overrides };
}

function result(overrides = {}) {
  return { judgedCount: 4, matches: [{ ok: true, pitchOk: true }], meanErrorMs: 10, durationScore: 0.9, meanAbsCents: 5, ...overrides };
}

const kbd = { id: 'kbd', family: 'keys' };
const gtr = { id: 'gtr', family: 'fretted', fretted: true };
const voice = { id: 'voice', family: 'voice' };

test('dimsFromStep is unchanged: a rhythm step marks pitch unassessed', () => {
  const { dims, unassessed } = dimsFromStep(step({ kind: 'rhythm' }), result());
  assert.equal(dims.onset, 'ok');
  assert.deepEqual(unassessed, ['pitch']);
});

test('dimsFromStep is unchanged: a judged sustained step with a full rule grades hold/tune', () => {
  const { dims, unassessed } = dimsFromStep(step(), result({ durationScore: 0.9, meanAbsCents: 90 }));
  assert.equal(dims.pitch, 'ok');
  assert.equal(dims.hold, 'ok');
  assert.equal(dims.tune, 'miss');
  assert.deepEqual(unassessed, []);
});

test('dimsFromStep is unchanged: no result, or judgedCount 0, unassesses everything', () => {
  assert.deepEqual(dimsFromStep(step(), null).unassessed, ['pitch', 'onset', 'hold', 'tune']);
  assert.deepEqual(dimsFromStep(step(), result({ judgedCount: 0 })).unassessed, ['pitch', 'onset', 'hold', 'tune']);
});

test('a rhythm step says Notes: Not assessed', () => {
  const { dims, unassessed } = dimsFromStep(step({ kind: 'rhythm' }), result());
  const lines = assessmentLines(dims, unassessed, { step: step({ kind: 'rhythm' }), instrument: kbd });
  const notes = lines.find((l) => l.dim === 'pitch');
  assert.equal(notes.state, 'not-assessed');
  assert.equal(notes.text, 'Notes: Not assessed (a clapped rhythm has no pitches)');
});

test('a keyboard says In tune: Not assessed', () => {
  const { dims, unassessed } = dimsFromStep(step({ passRule: rule({ maxMeanAbsCents: undefined }) }), result({ meanAbsCents: undefined }));
  const lines = assessmentLines(dims, unassessed, { step: step(), instrument: kbd });
  const tune = lines.find((l) => l.dim === 'tune');
  assert.equal(tune.state, 'not-assessed');
  assert.equal(tune.text, 'In tune: Not assessed (keyboards are always in tune)');
});

// Changed 21 Dec 2026 (screen fixes C8): a guitar was told "keyboards are always in tune". A fretted
// note's pitch is set by the fret, so it gets its own reason.
test('a fretted instrument gets its own In tune reason: the fret sets the pitch', () => {
  const { dims, unassessed } = dimsFromStep(step({ passRule: rule({ maxMeanAbsCents: undefined }) }), result({ meanAbsCents: undefined }));
  const lines = assessmentLines(dims, unassessed, { step: step(), instrument: gtr });
  assert.equal(lines.find((l) => l.dim === 'tune').text, 'In tune: Not assessed (the fret sets each note\'s pitch)');
});

// Changed 21 Dec 2026 (screen fixes, PR 3b): a drum step has no "Notes" line at all. Before, a drum
// rhythm step said "Notes: Not assessed (drums have no pitches...)", and every other drum step read
// "Notes: Miss" for a beat with no hit beside "Which drum: Right" for the hits there were. What the
// Notes line measured on drums is whether each written hit was played: it is now "Hits", with how
// many were not played, and the lines that can never apply to drums (Holding notes, In tune) are gone.
test('a drum step has no Notes, Holding notes or In tune line', () => {
  const drumStep = step({ kind: 'rhythm', passRule: rule({ minPieceRate: 0.8 }) });
  const { dims, unassessed } = dimsFromStep(drumStep, result({ pieceRate: 1 }), { assess: 'midi' });
  const lines = assessmentLines(dims, unassessed, { step: drumStep, instrument: { id: 'drum-kit', family: 'percussion', kit: true }, verdicts: ['on-time', 'missed', 'on-time'] });
  assert.deepEqual(lines.map((l) => l.text), ['Hits: Miss (1 not played)', 'Timing: Right', 'Which drum: Right']);
});

// Every generated drum try (each groove's lesson, MIDI and microphone, perfect, early, late, missed,
// wrong drum, extra and mixed hits): the lines and the marks above them say the same thing. A Hits
// line says Right only when no hit is marked missed and counts the hits marked missed; Which drum
// says Right only when no hit is marked the wrong drum ("Close enough" when the step passed on most
// of them); no drum line is about notes, holding or tuning. So a drum result never shows a Miss and
// a Right for the same thing.
test('a drum result never says Miss and Right about the same thing', () => {
  const words = new Set();
  let runs = 0, missedRight = 0;
  for (const song of starterGrooves) for (const source of ['midi', 'mic']) for (const L of lessonsFor(song, byId['drum-kit'], source === 'mic' ? { input: 'mic' } : undefined)) {
    KINDS.forEach((kind, seed) => {
      const evs = perform(L, kind, seed + 3, source), r = judgeTry(L.step.notes, evs, L.judgeOptions), at = `${song.id} ${L.at} ${kind} ${source}`;
      const { dims, unassessed, extras } = dimsFromStep(L.step, r, { assess: 'midi' });
      const lines = assessmentLines(dims, unassessed, { step: L.step, instrument: byId['drum-kit'], extras, verdicts: r.verdicts });
      const text = lines.map((l) => l.text).join(' | ');
      assert.ok(!/^(Notes|Holding notes|In tune):/m.test(lines.map((l) => l.text).join('\n')), `${at}: ${text}`);
      const missed = r.verdicts.filter((v) => v === 'missed').length, wrong = r.verdicts.filter((v) => v === 'wrong').length;
      const hits = lines.find((l) => l.dim === 'hits'), drum = lines.find((l) => l.dim === 'drum');
      assert.ok(hits, `${at}: a Hits line: ${text}`);
      assert.equal(hits.state, missed ? 'miss' : 'ok', `${at}: ${text}`);
      assert.equal(hits.text, missed ? `Hits: Miss (${missed} not played)` : 'Hits: Right (all played)', at);
      if (drum && /Right/.test(drum.text)) assert.equal(wrong, 0, `${at}: Which drum says Right under a wrong-drum mark: ${text}`);
      if (missed && drum && drum.state === 'ok') missedRight++;
      lines.forEach((l) => words.add(l.text.replace(/\(.*\)/, '(...)')));
      runs++;
    });
  }
  // The property has teeth: tries with a missed beat and every hit played on the right drum.
  assert.ok(runs > 200 && missedRight > 5, JSON.stringify({ runs, missedRight }));
  assert.ok(words.has('Which drum: Close enough') || [...words].some((w) => /Which drum: Miss/.test(w)), [...words].join(' / '));
});

// C8: a mark is late from 60 ms, a step passes on its average; a pass with early or late marks
// says "close enough" so the summary never reads as the opposite of the marks above it.
test('a passing timing with early or late marks reads "close enough", a clean one "Right"', () => {
  const { dims, unassessed } = dimsFromStep(step(), result());
  const line = (verdicts) => assessmentLines(dims, unassessed, { step: step(), instrument: kbd, verdicts }).find((l) => l.dim === 'onset');
  assert.equal(line(['on-time', 'late', 'on-time']).text, 'Timing: Close enough');
  assert.equal(line(['on-time', 'late', 'on-time']).state, 'ok');
  assert.equal(line(['on-time', 'early']).text, 'Timing: Close enough');
  assert.equal(line(['on-time', 'on-time']).text, 'Timing: Right');
  assert.equal(line(undefined).text, 'Timing: Right');
});

test('an instrument that can be judged for tune gets the plain reason instead', () => {
  const { dims, unassessed } = dimsFromStep(step({ passRule: rule({ maxMeanAbsCents: undefined }) }), result({ meanAbsCents: undefined }));
  const lines = assessmentLines(dims, unassessed, { step: step(), instrument: voice });
  assert.equal(lines.find((l) => l.dim === 'tune').text, 'In tune: Not assessed (not judged on this step)');
});

test('nothing heard marks every dimension Not assessed, with one shared honest reason', () => {
  const { dims, unassessed } = dimsFromStep(step(), null);
  const lines = assessmentLines(dims, unassessed, { step: step(), instrument: kbd });
  assert.equal(lines.length, 4);
  lines.forEach((l) => {
    assert.equal(l.state, 'not-assessed');
    assert.match(l.text, /Not assessed \(nothing was heard this try\)$/);
  });
});

test('E3b: a capability that cannot prove a dim moves it from graded to unassessed', () => {
  // 'midi' (src/core/input-event.js DIM_CAPABILITY) can prove pitch/onset/
  // hold/drum but never tune -- a keyboard's own passRule never sets
  // maxMeanAbsCents (family 'keys' is not a sustain recipe), but this
  // proves the gate itself: even a rule that DID grade tune gets overruled
  // by what the capability can actually prove.
  const { dims, unassessed } = dimsFromStep(step(), result(), { assess: 'midi' });
  assert.equal(dims.pitch, 'ok');
  assert.equal(dims.hold, 'ok');
  assert.equal(dims.tune, undefined);
  assert.ok(unassessed.includes('tune'));
});

test('E3b: a percussion step\'s drum dim is unassessed when the capability cannot prove it', () => {
  const percStep = step({ passRule: { minPieceRate: 0.8, maxMeanErrorMs: 60 } });
  const percResult = result({ pieceRate: 0.9, meanAbsCents: undefined, durationScore: undefined });
  const { dims, unassessed } = dimsFromStep(percStep, percResult, { assess: 'mic-single-note' });
  assert.equal(dims.drum, undefined);
  assert.ok(unassessed.includes('drum'));
});

test('E3b: omitting the third argument keeps the 2-arg behaviour byte-identical', () => {
  const withOpts = dimsFromStep(step(), result(), undefined);
  const without = dimsFromStep(step(), result());
  assert.deepEqual(withOpts, without);
});

// Unit XTR: a try that clears every threshold EXCEPT extras (a wrong note
// struck alongside the right ones, passesRule/failedDimension's own
// maxExtras gate, src/ui/songs/practice.js) must not read as "passed on your
// own" -- extras aren't one of the four dims judgeAttempt grades, so without
// this fold-in every dim above would log 'ok' and isIndependentOk/
// summarizeEvents/pathway.js's qualifies() would all wrongly agree it passed
// independently.
function makeDrillEvent(dims, unassessed = []) {
  return { v: 1, id: 'a', at: 1, instrument: 'kbd', skill: 'n4', source: 'song', assistance: 'none', dims, unassessed, activeMs: 400 };
}

test('XTR: an extras-only failure marks pitch a miss, not a silent ok', () => {
  const { dims, unassessed } = dimsFromStep(step({ passRule: rule({ maxExtras: 0 }) }), result({ extras: { count: 1 } }));
  assert.equal(dims.pitch, 'miss');
  assert.equal(dims.onset, 'ok');
  assert.equal(dims.hold, 'ok');
  assert.equal(dims.tune, 'ok');
  assert.ok(!unassessed.includes('pitch'));
  assert.equal(isIndependentOk(makeDrillEvent(dims, unassessed)), false);
  const s = summarizeEvents([makeDrillEvent(dims, unassessed)]);
  assert.equal(s.independent, 0);
});

test('XTR control: the same try with extras.count 0 is still independent-ok', () => {
  const { dims, unassessed } = dimsFromStep(step({ passRule: rule({ maxExtras: 0 }) }), result({ extras: { count: 0 } }));
  assert.equal(dims.pitch, 'ok');
  assert.equal(isIndependentOk(makeDrillEvent(dims, unassessed)), true);
  const s = summarizeEvents([makeDrillEvent(dims, unassessed)]);
  assert.equal(s.independent, 1);
});

test('XTR: a rhythm step\'s extras-only failure marks onset a miss (pitch has no dim to fold into)', () => {
  const { dims, unassessed } = dimsFromStep(step({ kind: 'rhythm', passRule: rule({ maxExtras: 0 }) }), result({ extras: { count: 1 } }));
  assert.equal(dims.onset, 'miss');
  assert.equal(dims.pitch, undefined);
  assert.deepEqual(unassessed, ['pitch']);
  assert.equal(isIndependentOk(makeDrillEvent(dims, unassessed)), false);
});

test('XTR: a capability that can only prove onset (tap) folds the extras miss onto onset, surviving gateByCapability', () => {
  const { dims, unassessed } = dimsFromStep(step({ passRule: rule({ maxExtras: 0 }) }), result({ extras: { count: 1 } }), { assess: 'tap' });
  assert.equal(dims.onset, 'miss');
  assert.equal(dims.pitch, undefined);
  assert.ok(unassessed.includes('pitch'));
  assert.ok(!unassessed.includes('onset'));
  assert.equal(isIndependentOk(makeDrillEvent(dims, unassessed)), false);
});

test('XTR: a capability that can prove nothing (none) invents no dim for extras, and the row still does not count', () => {
  const { dims, unassessed } = dimsFromStep(step({ passRule: rule({ maxExtras: 0 }) }), result({ extras: { count: 1 } }), { assess: 'none' });
  assert.deepEqual(dims, {});
  assert.ok(unassessed.includes('pitch'));
  assert.equal(isIndependentOk(makeDrillEvent(dims, unassessed)), false);
});

test('each line is plain words, never a key name', () => {
  const { dims, unassessed } = dimsFromStep(step({ kind: 'rhythm' }), result());
  const lines = assessmentLines(dims, unassessed, { step: step({ kind: 'rhythm' }), instrument: kbd });
  lines.forEach((l) => {
    assert.ok(!l.text.startsWith('pitch:'), l.text);
    assert.ok(!l.text.startsWith('onset:'), l.text);
    assert.ok(!l.text.startsWith('hold:'), l.text);
    assert.ok(!l.text.toLowerCase().startsWith('tune:'), l.text);
  });
});

// Fix pass 2, item 10: a try that failed only on extra hits logs the miss as before (XTR above), but
// the lines on screen say what failed -- the extra hits -- instead of "Which drum: Miss" or "Timing:
// Miss" beside a row of on-time marks. A dim that was right still reads Right.
test('an extras-only fail shows the extras as the reason, not a miss on a dim that was right', () => {
  const drums = step({ kind: 'rhythm', passRule: { maxMeanErrorMs: null, minPieceRate: 1, maxExtras: 0 } });
  const r = result({ pieceRate: 1, extras: { count: 2 } });
  const d = dimsFromStep(drums, r, { assess: 'midi' });
  assert.equal(d.dims.drum, 'miss', 'logged as before');
  const lines = assessmentLines(d.dims, d.unassessed, { step: { ...drums, waited: true }, extras: d.extras });
  assert.deepEqual(lines.find((l) => l.dim === 'drum'), { dim: 'drum', state: 'ok', text: 'Which drum: Right' });
  assert.deepEqual(lines.at(-1), { dim: 'extras', state: 'miss', text: 'Extra hits: Miss (2 more than this step allows)' });
  assert.ok(!lines.some((l) => l.state === 'miss' && l.dim !== 'extras'), JSON.stringify(lines));
  // Wait for me off: the timing line was the one folded; it reads Right too.
  const timed = step({ kind: 'rhythm', passRule: { maxMeanErrorMs: 60, minPieceRate: 1, maxExtras: 0 } });
  const t2 = dimsFromStep(timed, r, { assess: 'midi' });
  assert.equal(t2.dims.onset, 'miss', 'logged as before');
  const l2 = assessmentLines(t2.dims, t2.unassessed, { step: timed, extras: t2.extras });
  assert.equal(l2.find((l) => l.dim === 'onset').text, 'Timing: Right');
  assert.equal(l2.at(-1).text, 'Extra hits: Miss (2 more than this step allows)');
  // A melodic step says notes.
  const n = dimsFromStep(step({ passRule: rule({ maxExtras: 1 }) }), result({ extras: { count: 3 } }));
  const l3 = assessmentLines(n.dims, n.unassessed, { step: step(), instrument: kbd, extras: n.extras });
  assert.equal(l3.find((l) => l.dim === 'pitch').text, 'Notes: Right');
  assert.equal(l3.at(-1).text, 'Extra notes: Miss (2 more than this step allows)');
  // No extras over the limit: no extras line and nothing to pass on.
  const ok = dimsFromStep(drums, result({ pieceRate: 1, extras: { count: 0 } }), { assess: 'midi' });
  assert.equal(ok.extras, undefined);
  assert.ok(!assessmentLines(ok.dims, ok.unassessed, { step: drums }).some((l) => l.dim === 'extras'));
});
