// Play-view plan Part D in the browser: the set-up sheet's kit-type choice and layout list (one data
// table), the help words a drum lesson shows for an electronic kit, and the shortened "Play it on…".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchPage } from '../helpers/browser.mjs';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { describeHit } from '../../src/instruments/how/drum-kit.js';
import { KIT_PRESETS } from '../../src/instruments/how/kit-presets.js';
import { PIECES } from '../../src/instruments/drum-kit.js';
import { en } from '../../src/core/i18n.js';

const options = (page, id) => page.evaluate(`Array.from(document.getElementById('${id}').options).map(o => [o.value, o.textContent])`);
const pick = (page, id, value) => page.evaluate(`(() => { const s = document.getElementById('${id}'); s.value = '${value}'; s.dispatchEvent(new Event('change')); })()`);

test('set-up asks what kind of kit, lists every preset from the table, and keeps both through reload and backup', async t => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('drum-kit'); document.getElementById('setupBtn').click()");
  assert.deepEqual(await options(page, 'kitType'), [['acoustic', 'Acoustic kit'], ['electronic', 'Electronic kit']]);
  assert.equal(await page.evaluate("document.getElementById('kitType').value"), 'acoustic', 'existing users keep the acoustic words');
  assert.equal(await page.evaluate("Array.from(document.querySelector('label[for=kitType]').childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim()"), 'What kind of kit?');
  assert.deepEqual(await options(page, 'kitPreset'), Object.keys(KIT_PRESETS).map(id => [id, en['kit.' + id]]));
  await pick(page, 'kitType', 'electronic');
  await pick(page, 'kitPreset', 'electronic-4-3');
  const want = { preset: 'electronic-4-3', leftHanded: false, hiddenPieces: [], type: 'electronic' };
  assert.deepEqual(await page.evaluate('window.__coach.db().prefs.kit'), want);
  const backup = await page.evaluate('window.__coach.exportProgress()');
  await pick(page, 'kitType', 'acoustic');
  assert.equal(await page.evaluate("'type' in window.__coach.db().prefs.kit"), false);
  assert.equal(await page.evaluate(`window.__coach.importProgress(${JSON.stringify(JSON.stringify(backup))}).then(r => r.ok)`), true);
  assert.deepEqual(await page.evaluate('window.__coach.db().prefs.kit'), want);
  await page.evaluate("window.dispatchEvent(new Event('pagehide'))");
  await page.reload();
  await page.waitFor('window.__coach && window.__coach.db()');
  assert.deepEqual(await page.evaluate('window.__coach.db().prefs.kit'), want);
  await page.evaluate("document.getElementById('setupBtn').click()");
  assert.deepEqual(await page.evaluate("[document.getElementById('kitType').value, document.getElementById('kitPreset').value]"), ['electronic', 'electronic-4-3']);
  assert.deepEqual(page.exceptions, []);
});

// Changed 20 Dec 2026 (play-view plan Part B, item 7): a drum lesson in Songs no longer has "How to play this"; the
// Play view's kit picture replaced it. The electronic-kit words are checked where they are still shown, the
// Fingerings panel, which reads the same describeHit() the lesson panel did.
test('the drum kit\'s help words are the electronic-kit ones for an electronic kit', async t => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('drum-kit'); window.__coach.db().prefs.kit = { preset: 'electronic-4-3', type: 'electronic', hiddenPieces: [] }");
  await page.evaluate("window.__coach.openPanel('fingerings')");
  await page.waitFor("document.querySelector('.fing-drumkit') && document.getElementById('fingDesc').textContent.length > 0");
  const text = await page.evaluate("document.getElementById('fingDesc').textContent");
  const electronic = PIECES.map(p => describeHit(p.id, { type: 'electronic' }));
  assert.ok(electronic.includes(text), 'an electronic-kit sentence: ' + text);
  assert.doesNotMatch(text, /pair of cymbals|bass drum|\brim|\bbell/i);
  assert.deepEqual(page.exceptions, []);
});

test('a guitar lesson shows its own card and one button for the other instruments', async t => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("document.querySelector('.panel-songs-play-on')");
  const shown = () => page.evaluate("Array.from(document.querySelectorAll('.panel-songs-play-on .panel-songs-instrument-name')).filter(n => n.checkVisibility()).map(n => n.textContent)");
  assert.deepEqual(await shown(), ['Guitar']);
  const total = await page.evaluate("document.querySelectorAll('.panel-songs-play-on .panel-songs-instrument-card').length");
  const more = "document.querySelector('.panel-songs-play-on-more')";
  assert.equal(await page.evaluate(`${more}.textContent`), `Other instruments (${total - 1})`);
  await page.evaluate(`${more}.click()`);
  assert.equal((await shown()).length, total, 'one click shows every card');
  assert.equal(await page.evaluate(`${more}.getAttribute('aria-expanded')`), 'true');
  assert.deepEqual(page.exceptions, []);
});

// Fix pass 2, item 9: the button stays beside the card in use when the other cards open, rather than
// dropping below all of them (and the same button then hides them again).
test('"Other instruments" stays where it was pressed when the cards open, and the same button hides them', async t => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("document.querySelector('.panel-songs-play-on-more')");
  const where = () => page.evaluate("(() => { const m = document.querySelector('.panel-songs-play-on-more'), c = document.querySelector('.panel-songs-instrument-card-current .panel-songs-instrument-btn'), a = m.getBoundingClientRect(), b = c.getBoundingClientRect(); return { dx: Math.round(a.left - b.right), dy: Math.round(a.top - b.top), text: m.textContent }; })()");
  const before = await where();
  assert.ok(before.dx >= 0 && before.dx < 40 && Math.abs(before.dy) < 30, 'beside the Guitar card: ' + JSON.stringify(before));
  await page.evaluate("document.querySelector('.panel-songs-play-on-more').click()");
  const after = await where();
  assert.deepEqual([after.dx, after.dy], [before.dx, before.dy], 'still beside the Guitar card');
  assert.equal(after.text, 'Hide other instruments');
  assert.deepEqual(page.exceptions, []);
});

// Fix pass 2, item 8: a drum lesson on the drum kit has nothing else to offer, so no "Play it on…" row.
test('a drum lesson on the kit shows no "Play it on…" row', async t => {
  const { openDrumSong } = await import('../helpers/drum-play.mjs');
  const page = await openDrumSong(t);
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-practice h4')"), true);
  assert.equal(await page.evaluate("document.querySelectorAll('.panel-songs-play-on').length"), 0);
  assert.deepEqual(page.exceptions, []);
});

// Fix pass 2, item 14: one choice, not two. Picking "4 drums, 3 cymbals (electronic)" sets the kit type
// to Electronic, on screen and in prefs; going back to an acoustic layout forces nothing; both kept
// through a backup.
test('picking the electronic layout sets the kit type; an acoustic layout leaves it; a backup keeps both', async t => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('drum-kit'); document.getElementById('setupBtn').click()");
  assert.equal(await page.evaluate("document.getElementById('kitType').value"), 'acoustic');
  await pick(page, 'kitPreset', 'electronic-4-3');
  assert.equal(await page.evaluate("document.getElementById('kitType').value"), 'electronic', 'the kit type follows on screen');
  assert.deepEqual(await page.evaluate('window.__coach.db().prefs.kit'), { preset: 'electronic-4-3', leftHanded: false, hiddenPieces: [], type: 'electronic' });
  await pick(page, 'kitPreset', 'standard');
  assert.equal(await page.evaluate("document.getElementById('kitType').value"), 'electronic', 'an acoustic layout does not force acoustic');
  const want = { preset: 'standard', leftHanded: false, hiddenPieces: [], type: 'electronic' };
  assert.deepEqual(await page.evaluate('window.__coach.db().prefs.kit'), want);
  const backup = await page.evaluate('window.__coach.exportProgress()');
  await pick(page, 'kitType', 'acoustic');
  await pick(page, 'kitPreset', 'compact');
  assert.equal(await page.evaluate(`window.__coach.importProgress(${JSON.stringify(JSON.stringify(backup))}).then(r => r.ok)`), true);
  assert.deepEqual(await page.evaluate('window.__coach.db().prefs.kit'), want, 'the backup brings both back');
  assert.deepEqual(page.exceptions, []);
});
