// English is the only language that ships. Spanish was removed: it was half-done
// (many screens stayed English with Español picked), nobody had reviewed it, and
// every change had to add it. The t() / string-table seam stays, so a language
// can be added back later: registerLocale + setLocale still switch what t()
// returns, a missing string still falls back to English, and an unknown code
// (Spanish included) leaves English on.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import * as i18n from '../../src/core/i18n.js';
import { t, en, setLocale, registerLocale, LOCALES } from '../../src/core/i18n.js';

afterEach(() => setLocale('en'));

test('English is the only language listed, and no Spanish table ships', () => {
  assert.deepEqual(LOCALES, [{ code: 'en', name: 'English' }]);
  assert.equal('es' in i18n, false, 'src/core/i18n.js no longer exports a Spanish table');
});

test('setLocale("es") (a saved choice from an older version) keeps English', () => {
  setLocale('es');
  assert.equal(t('nav.practice'), en['nav.practice']);
  assert.equal(t('reset.progressCleared', { name: 'Piano' }), en['reset.progressCleared'].replace('{name}', 'Piano'));
});

test('the seam still takes a language: a registered table switches t(), falls back to English per string, and switches back', () => {
  registerLocale('xx', { 'nav.practice': 'XX practice', 'reset.progressCleared': 'XX {name}' });
  setLocale('xx');
  assert.equal(t('nav.practice'), 'XX practice');
  assert.equal(t('reset.progressCleared', { name: 'Piano' }), 'XX Piano');
  assert.equal(t('nav.songs'), en['nav.songs'], 'a string the table lacks falls back to English');
  assert.equal(t('no.such.id'), 'no.such.id', 'an id no table has comes back as itself');
  setLocale('en');
  assert.equal(t('nav.practice'), en['nav.practice']);
});

test('every English string is a non-empty string', () => {
  for (const [k, v] of Object.entries(en)) {
    assert.equal(typeof v, 'string', k);
    assert.ok(v.trim().length > 0, k + ' is empty');
  }
});

const KIT_IDS = ['kick', 'snare', 'hihat-closed', 'hihat-open', 'hihat-pedal', 'tom-high', 'tom-mid', 'tom-floor', 'crash', 'ride'];

test('every drum-kit piece has a description, name and drawn label', () => {
  const keys = [...KIT_IDS.flatMap(id => ['kit.desc.' + id, 'kit.piece.' + id]), 'kit.desc.kick-compact', 'kit.side.left', 'kit.side.right',
    'kit.draw.hihat', 'kit.draw.open', 'kit.draw.pedal', 'kit.draw.mid1', 'kit.draw.mid2', 'kit.draw.high1', 'kit.draw.high2', 'kit.notOnKit'];
  for (const k of keys) assert.equal(typeof en[k], 'string', k + ' missing in en');
});

test('describeHit and piece names come from the table; left-handed swaps the sides', async () => {
  const { describeHit } = await import('../../src/instruments/how/drum-kit.js');
  const { PIECES } = await import('../../src/instruments/drum-kit.js');
  assert.equal(describeHit('kick'), en['kit.desc.kick'].replace('{right}', en['kit.side.right']));
  assert.equal(describeHit('hihat-pedal', { leftHanded: true }), t('kit.desc.hihat-pedal', { left: en['kit.side.right'], right: en['kit.side.left'] }));
  assert.notEqual(describeHit('hihat-pedal', { leftHanded: true }), describeHit('hihat-pedal'));
  assert.equal(PIECES.find(p => p.id === 'kick').name, 'Kick');
});
