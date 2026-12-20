// The last English-only learner lines (fix pass 2 open items): each goes through t() with a Spanish
// entry, and the English reads exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { t, setLocale } from '../../src/core/i18n.js';

const app = readFileSync(new URL('../../src/app.js', import.meta.url), 'utf8');
const songs = readFileSync(new URL('../../src/ui/songs.js', import.meta.url), 'utf8');

test('no English literal is left for these lines', () => {
  for (const s of ["' extra tap'", "' extra hit'", "'. Trouble spot: '", "' flam'", "' with one hit, not two'", "' ms apart; keep the two snare hits within 40 ms'"]) assert.equal(app.includes(s), false, s);
  for (const s of ["'Just listen this time.'", "so there is nothing to practice here. Pick another instrument"]) assert.equal(songs.includes(s), false, s);
});

test('English wording unchanged; Spanish differs', () => {
  const keys = { 'bar.extraTaps': { n: 2 }, 'bar.extraHit': { n: 1 }, 'bar.trouble': { what: 'E' }, 'bar.flamApart': { ms: 55 }, 'songs.hint.listen': {}, 'songs.unplayablePart': { name: 'Oboe' } };
  setLocale('en');
  assert.equal(t('bar.extraTaps', { n: 2 }), '2 extra taps');
  assert.equal(t('bar.trouble', { what: 'E' }), 'Trouble spot: E.');
  assert.equal(t('bar.flamApart', { ms: 55 }), ' 55 ms apart; keep the two snare hits within 40 ms');
  assert.equal(t('songs.unplayablePart', { name: 'Oboe' }), 'None of this part\'s notes can be played on Oboe, so there is nothing to practice here. Pick another instrument from "Play it on…".');
  const en = Object.fromEntries(Object.entries(keys).map(([k, p]) => [k, t(k, p)]));
  setLocale('es');
  for (const [k, p] of Object.entries(keys)) assert.notEqual(t(k, p), en[k], k);
  setLocale('en');
});
