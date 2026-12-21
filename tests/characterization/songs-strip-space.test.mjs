// The strip above a step's notes (src/ui/songs/beat-guide.js), checked at phone size:
// - an untimed step ("in order, any speed") has nothing to slide toward a beat line, so a try
//   shows no strip at all (it used to leave an empty black box);
// - a step that does use the strip keeps its place from the start, so pressing Play it or
//   Your turn does not push the Learn / Rehearse / Check row down (the marks row keeps a place of its own: songs-marks-space.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';
import { skipDemo } from '../helpers/songs-demo.mjs';
import { starterById } from '../../src/song/starter/index.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { byId } from '../../src/instruments/index.js';

const rockPlan = buildLessonPlan(starterById('groove-rock'), 'kit', byId['drum-kit']);

const BTN = (label) => `Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const H4 = "((document.querySelector('.panel-songs-practice h4') || {}).textContent || '')";
// Every strip canvas on the page that takes up room.
const SHOWN_STRIPS = "Array.from(document.querySelectorAll('.panel-songs-practice canvas')).filter(c => /beat-guide|strip/.test(c.className) && c.getBoundingClientRect().height > 0).length";
const MODE_TOP = "Math.round(document.querySelector('.panel-songs-mode').getBoundingClientRect().top + scrollY)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openRock(page) {
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate("window.__coach.setMod('drum-kit')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-list .panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === 'Rock beat').click()");
  await page.waitFor(`${H4}.startsWith('Listen')`);
}

test('an untimed drum step shows no empty strip during a try', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openRock(page);
  await page.evaluate(`${BTN('Next')}.click()`);
  await skipDemo(page);
  await page.waitFor(`${H4}.startsWith('Play the drums in order')`);
  assert.equal(await page.evaluate(SHOWN_STRIPS), 0, 'none at rest');
  await page.evaluate(`${BTN('Your turn')}.click()`);
  await sleep(300);
  assert.equal(await page.evaluate(SHOWN_STRIPS), 0, 'none while counting in');
  await page.waitFor("(document.querySelector('.panel-songs-count') || {}).textContent.startsWith('Notes heard so far')", 8000);
  assert.equal(await page.evaluate(SHOWN_STRIPS), 0, 'none while listening');
  assert.deepEqual(page.exceptions, []);
});

test('an untimed chord-shape step shows no empty strip during a try', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelector('.add-song-row')");
  await page.evaluate("Array.from(document.querySelectorAll('.add-song-row button')).find(b => b.textContent.trim() === 'Add a song').click()");
  await page.waitFor("!!document.getElementById('songsChordChart')");
  await page.evaluate("document.getElementById('songsChordChart').value = 'G C G D'; document.getElementById('songsChordChartTitle').value = 'Four chords'");
  await page.evaluate("document.querySelector('.panel-songs-chart-btn').click()");
  await page.waitFor(`${H4}.startsWith('Play the chord shapes')`, 15000);
  await page.evaluate(`${BTN('Your turn')}.click()`);
  await sleep(300);
  assert.equal(await page.evaluate(SHOWN_STRIPS), 0, 'none while counting in');
  await page.waitFor("(document.querySelector('.panel-songs-count') || {}).textContent.startsWith('Strums heard so far')", 8000);
  assert.equal(await page.evaluate(SHOWN_STRIPS), 0, 'none while listening');
  assert.deepEqual(page.exceptions, []);
});

test('on the drum Listen step, Play it does not move the Learn / Rehearse / Check row', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openRock(page);
  const before = await page.evaluate(MODE_TOP);
  await page.evaluate(`${BTN('Play it')}.click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-beat-guide')");
  await sleep(200);
  assert.equal(await page.evaluate(MODE_TOP), before, 'while it plays');
  await page.waitFor("!document.querySelector('.panel-songs-beat-guide')", 30000);
  assert.equal(await page.evaluate(MODE_TOP), before, 'after it ends');
  assert.deepEqual(page.exceptions, []);
});

test('on a timed drum step, Your turn puts the strip where the still one was, the same size', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openRock(page);
  await page.evaluate(`window.__songsPlayStamps({ step: ${rockPlan.steps.findIndex((s) => s.kind === 'rhythm')} })`);
  await page.waitFor(`${H4}.startsWith('Play the beat in time')`);
  const box = (sel) => `(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.round(r.height)]; })()`;
  const before = await page.evaluate(box('.panel-songs-strip-rest'));
  await page.evaluate(`${BTN('Your turn')}.click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-beat-guide')");
  await sleep(200);
  assert.deepEqual(await page.evaluate(box('.panel-songs-beat-guide')), before, 'while counting in');
  assert.equal(await page.evaluate("document.querySelectorAll('.panel-songs-strip-rest').length"), 0, 'the still strip is gone');
  assert.deepEqual(page.exceptions, []);
});
