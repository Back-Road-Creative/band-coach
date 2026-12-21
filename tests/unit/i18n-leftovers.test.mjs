// The last learner lines that were literals (fix pass 2 open items): each goes through t(), and the
// English reads exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { t } from '../../src/core/i18n.js';

const app = readFileSync(new URL('../../src/app.js', import.meta.url), 'utf8');
const songs = readFileSync(new URL('../../src/ui/songs.js', import.meta.url), 'utf8');

test('no English literal is left for these lines', () => {
  for (const s of ["' extra tap'", "' extra hit'", "'. Trouble spot: '", "' flam'", "' with one hit, not two'", "' ms apart; keep the two snare hits within 40 ms'"]) assert.equal(app.includes(s), false, s);
  for (const s of ["'Just listen this time.'", "so there is nothing to practice here. Pick another instrument"]) assert.equal(songs.includes(s), false, s);
});

test('English wording unchanged', () => {
  assert.equal(t('bar.extraTaps', { n: 2 }), '2 extra taps');
  assert.equal(t('bar.trouble', { what: 'E' }), 'Trouble spot: E.');
  assert.equal(t('bar.flamApart', { ms: 55 }), ' 55 ms apart; keep the two snare hits within 40 ms');
  assert.equal(t('songs.unplayablePart', { name: 'Oboe' }), 'None of this part\'s notes can be played on Oboe, so there is nothing to practice here. Pick another instrument from "Play it on…".');
});
