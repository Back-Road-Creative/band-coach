// practiceGate (src/ui/songs/review.js, moved here from the now-retired
// src/ui/learn.js in P3-6): the pure decision behind the Add a song review
// screen's -- can "Practise this" be clicked yet, or does the song still
// carry unresolved check items from transcription (report.needsCheck) that
// "Fix it up" needs to clear first? Sending a song straight to practice
// with doubtful notes uncorrected is exactly what this gate exists to
// stop. No DOM in it, tested the same way chooseSaveTarget
// (src/ui/editor.js) is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { practiceGate } from '../../src/ui/songs/review.js';

test('practiceGate: no warnings allows practice', () => {
  assert.deepEqual(practiceGate([]), { allowed: true, reason: null });
});

test('practiceGate: missing warnings list also allows practice', () => {
  assert.deepEqual(practiceGate(undefined), { allowed: true, reason: null });
});

test('practiceGate: pending warnings block practice, with a plain-language reason naming the count', () => {
  const gate = practiceGate(['Bar 2 beat 3 note unclear', 'Bar 4 beat 1 note unclear']);
  assert.equal(gate.allowed, false);
  assert.match(gate.reason, /2/);
  assert.match(gate.reason, /fix/i);
});

test('practiceGate: a single pending warning still names the count', () => {
  const gate = practiceGate(['Bar 2 beat 3 note unclear']);
  assert.equal(gate.allowed, false);
  assert.match(gate.reason, /1/);
});

test('practiceGate: a count of things to check, when one line stands for several, is the number named', () => {
  // A drum draft: one summary line for 4 unsure hits listed on the review screen, plus one drum left out.
  const gate = practiceGate(['4 hits in this draft are marked not sure.', 'Bar 2, beat 1: a drum left out.'], 5);
  assert.deepEqual(gate, { allowed: false, reason: 'Fix up the 5 things to check first, then practice.' });
  // never fewer than the lines shown, and no count means one per line, as before
  assert.equal(practiceGate(['a', 'b'], 1).reason, 'Fix up the 2 things to check first, then practice.');
  assert.equal(practiceGate(['a', 'b']).reason, 'Fix up the 2 things to check first, then practice.');
  assert.deepEqual(practiceGate([], 0), { allowed: true, reason: null });
});
