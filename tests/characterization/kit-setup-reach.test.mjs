// Kit set-up within one tap, and one question the first time drums are picked:
// - "Set up my kit" beside the kit picture in a Songs lesson and in Practice opens the same set-up
//   (the "Set up input" sheet's kit section), with its first choice focused;
// - the first time drums are chosen, "What kind of kit?" is asked once, beside the rest of the
//   screen (nothing is blocked); the answer is saved where the set-up keeps it (prefs.kit.type),
//   Skip saves nothing, and it is never asked again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';

const OPEN_KIT_SETUP = "!document.getElementById('setupSheet').hidden && !document.getElementById('kitSetup').hidden && document.activeElement && document.activeElement.id === 'kitType' && document.getElementById('setupBtn').getAttribute('aria-expanded') === 'true'";
const ASK = "document.getElementById('kitAsk')";
const askShown = (page) => page.evaluate(`!!${ASK} && !${ASK}.hidden && ${ASK}.getBoundingClientRect().height > 0`);

test('a Songs drum lesson has Set up my kit beside the picture; one tap opens the kit set-up', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate("window.__coach.setMod('drum-kit')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === 'Rock beat').click()");
  await page.waitFor("document.querySelector('.panel-songs-play .panel-songs-kit')");
  const btn = "Array.from(document.querySelectorAll('.panel-songs-play button')).find(b => b.textContent === 'Set up my kit')";
  assert.equal(await page.evaluate(`!!${btn}`), true, "in the picture's own box");
  await page.evaluate(`${btn}.click()`);
  await page.waitFor(OPEN_KIT_SETUP, 3000);
  assert.deepEqual(page.exceptions, []);
});

test('Practice on drums has Set up my kit; one tap opens the kit set-up', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate("window.__coach.setMod('drum-kit')");
  await page.waitFor("!!document.getElementById('kitSetupOpen')");
  assert.equal(await page.evaluate("document.getElementById('kitSetupOpen').textContent"), 'Set up my kit');
  await page.evaluate("document.getElementById('kitSetupOpen').click()");
  await page.waitFor(OPEN_KIT_SETUP, 3000);
  assert.deepEqual(page.exceptions, []);
});

test('first time drums are chosen: asked once, nothing blocked, the answer saved where the set-up keeps it', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(VIEWPORTS.phone);
  assert.equal(await askShown(page), false, 'not before drums');
  await page.evaluate("window.__coach.setMod('drum-kit')");
  assert.equal(await askShown(page), true, 'asked');
  assert.match(await page.evaluate(`${ASK}.textContent`), /What kind of kit\?/);
  assert.equal(await page.evaluate("!document.getElementById('playBtn').hidden && !document.getElementById('playBtn').disabled"), true, 'Start is still there');
  // A session moves it out of the way (the practice screen must fit a phone); it is back after.
  await page.evaluate("document.getElementById('playBtn').click()");
  await page.waitFor('window.__coach.task()');
  assert.equal(await askShown(page), false, 'not during a session');
  await page.evaluate("document.getElementById('endBtn').click()");
  await page.waitFor("document.getElementById('endBtn').hidden");
  assert.equal(await askShown(page), true, 'back once the session ends, still unanswered');
  await page.evaluate(`Array.from(${ASK}.querySelectorAll('button')).find(b => b.textContent === 'Electronic kit').click()`);
  assert.equal(await page.evaluate('window.__coach.db().prefs.kit.type'), 'electronic');
  assert.equal(await askShown(page), false, 'gone once answered');
  assert.equal(await page.evaluate("document.getElementById('kitType') && document.getElementById('kitType').value"), 'electronic', 'the set-up shows the same answer');
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate("window.__coach.setMod('drum-kit')");
  assert.equal(await askShown(page), false, 'not asked again');
  await page.reload();
  await page.evaluate("window.__coach.setMod('drum-kit')");
  assert.equal(await askShown(page), false, 'not asked again after a reload');
  assert.deepEqual(page.exceptions, []);
});

test('Skip saves no kit type and is never asked again', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('drum-kit')");
  assert.equal(await askShown(page), true);
  await page.evaluate(`Array.from(${ASK}.querySelectorAll('button')).find(b => b.textContent === 'Skip').click()`);
  assert.equal(await askShown(page), false);
  assert.equal(await page.evaluate("(window.__coach.db().prefs.kit || {}).type"), undefined);
  await page.reload();
  await page.evaluate("window.__coach.setMod('drum-kit')");
  assert.equal(await askShown(page), false);
  assert.deepEqual(page.exceptions, []);
});
