// micErrorMessage(err): a failed microphone start is named for what actually
// went wrong. Every failure used to say "allow it in the browser", which sends
// a learner with no microphone, or one held by a call app, to a permission
// setting that was never the problem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { micErrorMessage } from '../../src/core/mic-error.js';
import { en } from '../../src/core/i18n.js';

const named = (name) => Object.assign(new Error(name), { name });
const CAUSES = { NotAllowedError: 'blocked', NotFoundError: 'notFound', NotReadableError: 'busy', OverconstrainedError: 'constraints', SecurityError: 'insecure', NoAudioContext: 'noAudio' };

test('each failure name maps to its own sentence', () => {
  for (const [name, id] of Object.entries(CAUSES)) assert.equal(micErrorMessage(named(name)), en['mic.' + id], name);
});

test('anything else, including a non-error, is the honest generic sentence, never "blocked"', () => {
  for (const e of [new TypeError('x'), named('AbortError'), named('constructor'), undefined, null, 'boom', {}]) assert.equal(micErrorMessage(e), en['mic.unknown'], String(e));
});

test('the blocked text is the permission advice; no other cause says "blocked" or "allow"', () => {
  assert.match(micErrorMessage(named('NotAllowedError')), /^The microphone was blocked\. Allow it in the browser/);
  for (const n of ['NotFoundError', 'NotReadableError', 'OverconstrainedError', 'SecurityError', 'NoAudioContext', 'Whatever']) {
    const m = micErrorMessage(named(n));
    assert.doesNotMatch(m, /blocked|\ballow\b/i, n + ': ' + m);
  }
});

test('the causes read differently from each other and say what to do', () => {
  assert.match(micErrorMessage(named('NotFoundError')), /no microphone/i);
  assert.match(micErrorMessage(named('NotReadableError')), /another (program|app)/i);
  const all = [...Object.keys(CAUSES), 'Whatever'].map((n) => micErrorMessage(named(n)));
  assert.equal(new Set(all).size, all.length, 'seven causes, seven different sentences');
});

