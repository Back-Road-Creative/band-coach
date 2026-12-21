// Fix pass 2, item 15: words that were English literals. The "Play it on…" heading
// (src/ui/songs/open-request.js), the drum kit's help (src/instruments/mods.js) and the "How this one
// works:" before it, Practice's canvas
// word "flam", and the coach lines a judged drum or rhythm bar ends with ("N missed", "wanted X,
// heard Y", "Clean bar. Average N ms early/late.") now come from the string table. English is
// unchanged; the English literals are gone from the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { en, t, setLocale, registerLocale } from '../../src/core/i18n.js';

const src = (p) => readFileSync(fileURLToPath(new URL('../../src/' + p, import.meta.url)), 'utf8');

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

test('each key reads as before in English', () => {
  for (const [k, want] of Object.entries(ENGLISH)) assert.equal(en[k], want, k);
});

test('the drum kit help reads as before', () => {
  assert.match(en['kit.help'], /^Drum kit: plug in an electronic kit over MIDI, use the keys \(F kick, J snare/);
  assert.match(en['kit.help'], /plug in MIDI or use the keys instead\.$/);
});

test('the help is read from the table each time: MODS follows the active table', async () => {
  const { buildMods } = await import('../../src/instruments/mods.js');
  const MODS = buildMods();
  registerLocale('xx', { 'kit.help': 'XX kit help' });
  setLocale('xx');
  try { assert.equal(MODS['drum-kit'].help, 'XX kit help'); } finally { setLocale('en'); }
  assert.equal(MODS['drum-kit'].help, en['kit.help']);
  assert.equal(t('songs.playOn'), 'Play it on…');
});

test('the English literals are gone from the code', () => {
  assert.ok(!src('ui/songs/open-request.js').includes("'Play it on…'"), 'open-request.js heading');
  assert.ok(!src('instruments/mods.js').includes('Drum kit: plug in'), 'mods.js help');
  const app = src('app.js');
  for (const lit of ["'How this one works: '", "fillText('flam'", "' missed'", "'wanted '", "', heard '", "'Clean bar. Average '", "' on the wrong drum ('"]) assert.ok(!app.includes(lit), 'still a literal in app.js: ' + lit);
});
