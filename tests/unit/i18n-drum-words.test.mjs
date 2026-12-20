// Fix pass 2, item 15: words that were English-only in Spanish. The "Play it on…" heading
// (src/ui/songs/open-request.js), the drum kit's help (src/instruments/mods.js) and the "How this one
// works:" before it, Practice's canvas
// word "flam", and the coach lines a judged drum or rhythm bar ends with ("N missed", "wanted X,
// heard Y", "Clean bar. Average N ms early/late.") now come from the locale tables. English is
// unchanged; Spanish has its own words; the English literals are gone from the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { en, es, t, setLocale } from '../../src/core/i18n.js';

const src = (p) => readFileSync(fileURLToPath(new URL('../../src/' + p, import.meta.url)), 'utf8');
const params = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

// The English each key must still read (the words the app showed before).
const ENGLISH = {
  'songs.playOn': 'Play it on…',
  'kit.flam': 'flam',
  'settings.thisOne': 'How this one works: ',
  'bar.missed': '{n} missed',
  'bar.wanted': 'wanted {want}, heard {heard}',
  'bar.wrongDrum': '{n} on the wrong drum ({list})',
  'bar.clean': 'Clean bar. Average {ms} ms early.',
  'bar.cleanLate': 'Clean bar. Average {ms} ms late.',
};

test('each key reads as before in English and has its own Spanish, with the same {params}', () => {
  for (const [k, want] of Object.entries(ENGLISH)) {
    assert.equal(en[k], want, k);
    assert.equal(typeof es[k], 'string', k + ' in es');
    assert.notEqual(es[k], en[k], k + ' is not English in Spanish');
    assert.equal(params(es[k]), params(en[k]), k + ' params');
  }
  assert.doesNotMatch((es['bar.wanted'] + es['bar.wrongDrum'] + es['bar.clean'] + es['bar.cleanLate'] + es['bar.missed']).replace(/\{\w+\}/g, ''), /\b(missed|wanted|heard|wrong|drum|Clean|Average|early|late)\b/);
});

test('the drum kit help is the same English and Spanish in Spanish', () => {
  assert.match(en['kit.help'], /^Drum kit: plug in an electronic kit over MIDI, use the keys \(F kick, J snare/);
  assert.match(en['kit.help'], /plug in MIDI or use the keys instead\.$/);
  assert.equal(typeof es['kit.help'], 'string');
  assert.doesNotMatch(es['kit.help'], /\b(plug|keys|microphone|instead|level|drum)\b/i);
  // The keys named for each drum are the same letters in both.
  const letters = (s) => s.match(/\b[FJDECUIKRO]\b/g).join('');
  assert.equal(letters(es['kit.help']), letters(en['kit.help']));
});

test('the help follows the language: MODS reads it from the table', async () => {
  const { buildMods } = await import('../../src/instruments/mods.js');
  const MODS = buildMods();
  setLocale('es');
  try { assert.equal(MODS['drum-kit'].help, es['kit.help']); } finally { setLocale('en'); }
  assert.equal(MODS['drum-kit'].help, en['kit.help']);
  assert.equal(t('songs.playOn'), 'Play it on…');
});

test('the English literals are gone from the code', () => {
  assert.ok(!src('ui/songs/open-request.js').includes("'Play it on…'"), 'open-request.js heading');
  assert.ok(!src('instruments/mods.js').includes('Drum kit: plug in'), 'mods.js help');
  const app = src('app.js');
  for (const lit of ["'How this one works: '", "fillText('flam'", "' missed'", "'wanted '", "', heard '", "'Clean bar. Average '", "' on the wrong drum ('"]) assert.ok(!app.includes(lit), 'still a literal in app.js: ' + lit);
});
