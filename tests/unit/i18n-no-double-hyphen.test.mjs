// Text a learner reads uses a real dash, never a typed double hyphen (" -- " read as a typo on the
// Practice screen: "your first sitting here -- play what the screen asks"). Added 21 Dec 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../../src/core/i18n.js';

test('no English string has a double hyphen', () => {
  const bad = Object.entries(en).filter(([, v]) => typeof v === 'string' && /\s--\s|\w--\w/.test(v)).map(([k]) => k);
  assert.deepEqual(bad, []);
});
