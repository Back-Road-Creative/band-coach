// The practice level card (answer-time line, beats line, progress bar name)
// is routed through t(), placed before the trailing coach.* block of the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en, t } from '../../src/core/i18n.js';

const KEYS = ['level.limitSeconds', 'level.limitBeats', 'level.progressAria'];

test('level card keys exist in the table', () => {
  for (const k of KEYS) assert.equal(typeof en[k], 'string', k + ' in en');
});

test('level card lines interpolate', () => {
  assert.equal(t('level.limitSeconds', { n: 8 }), '8 seconds to answer');
});

test('the level card keys sit before the trailing coach.* block of the table', () => {
  for (const table of [en]) {
    const keys = Object.keys(table);
    const tail = keys.indexOf('coach.levelUp');
    assert.ok(tail > 0 && keys.slice(tail).every(k => k.startsWith('coach.')), 'the trailing block is all coach.*');
    for (const k of KEYS) assert.ok(keys.indexOf(k) < tail, k + ' sits before the trailing coach.* block');
  }
});
