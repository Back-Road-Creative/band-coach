// The coach/hint lines app.js builds around level moves and session start are t() calls (they were
// English literals). Checks every coach.* key exists in the table and that the literals are gone
// from src/app.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { en } from '../../src/core/i18n.js';

const app = readFileSync(fileURLToPath(new URL('../../src/app.js', import.meta.url)), 'utf8');
const KEYS = ['coach.levelUp', 'coach.levelUpNew', 'coach.fastPace', 'coach.warmPrefix', 'coach.capturedMelody', 'coach.tiredCap', 'coach.longDay', 'coach.warmUpTail', 'coach.welcomePath', 'coach.dayCap', 'coach.winGo', 'coach.endedOnWin', 'coach.exploring', 'coach.exploreEnded'];

// coach.idle / coach.idleBack predate this block (top of the table).
const PRE_EXISTING = ['coach.idle', 'coach.idleBack'];

test('every coach.* key exists in the table', () => {
  for (const k of KEYS) assert.equal(typeof en[k], 'string', k + ' in en');
  assert.deepEqual(Object.keys(en).filter(k => k.startsWith('coach.') && !PRE_EXISTING.includes(k)).sort(), [...KEYS].sort(), 'no unlisted coach.* key');
  assert.equal(Object.keys(en).at(-1).startsWith('coach.'), true, 'coach block is last in en');
});

test('the English coach literals are gone from src/app.js (they live in the i18n table)', () => {
  for (const lit of ['Level up. Next: ', "' New: '", 'speeding up the pace', "'Warm-up, does not count. '", 'Your captured melody: ', 'each ended weaker than they started', 'You already have ', 'First a short warm-up through what you know', 'Welcome back. Next on your keyboard path', 'That is 45 minutes of practice today'])
    assert.ok(!app.includes(lit), 'still a literal in app.js: ' + lit);
});
