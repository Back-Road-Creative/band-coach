// Where you are in a lesson, and the shortcut to the whole tune:
// - every step shows "Step N of M" (the demo between steps names the step it leads into);
// - one line under Learn / Rehearse / Check says what the chosen mode does;
// - "Play it through" opens the lesson's own last step (the whole piece, with the picture),
//   judged by the same pass rule as before; it is not offered on that step itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';
import { starterById } from '../../src/song/starter/index.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { byId } from '../../src/instruments/index.js';

const plan = buildLessonPlan(starterById('groove-rock'), 'kit', byId['drum-kit']);
const COUNT = "((document.querySelector('.panel-songs-step-count') || {}).textContent || '')";
const H4 = "((document.querySelector('.panel-songs-practice h4') || {}).textContent || '')";
const THROUGH = "Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === 'Play it through')";
const MODE_NOTE = "((document.querySelector('.panel-songs-mode-note') || {}).textContent || '')";

async function openRock(page) {
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate("window.__coach.setMod('drum-kit')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === 'Rock beat').click()");
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
}

test('every step says which step it is, out of how many', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openRock(page);
  const m = plan.steps.length;
  assert.equal(await page.evaluate(COUNT), `Step 1 of ${m}`);
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === 'Next').click()");
  await page.waitFor(`${H4}.startsWith('Watch and listen')`);
  assert.equal(await page.evaluate(COUNT), `Step 2 of ${m}`, 'the demo names the step it leads into');
  for (let k = 0; k < m; k++) {
    await page.evaluate(`window.__songsPlayStamps({ step: ${k} })`);
    assert.equal(await page.evaluate(COUNT), `Step ${k + 1} of ${m}`, plan.steps[k].kind);
  }
  assert.deepEqual(page.exceptions, []);
});

test('one line says what the chosen mode does, in both languages', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openRock(page);
  const notes = {};
  for (const mode of ['learn', 'rehearse', 'check']) {
    await page.evaluate(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').click()`);
    await page.waitFor(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').getAttribute('aria-pressed') === 'true'`);
    notes[mode] = await page.evaluate(MODE_NOTE);
  }
  assert.match(notes.learn, /^Learn: /);
  assert.match(notes.rehearse, /^Rehearse: /);
  assert.match(notes.check, /^Check: /);
  assert.equal(new Set(Object.values(notes)).size, 3);
  assert.equal(await page.evaluate("document.querySelectorAll('.panel-songs-mode-note').length"), 1);
  await page.evaluate("(() => { const s = document.getElementById('optLocale'); s.value = 'es'; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === 'Rock beat' || b.textContent === 'Ritmo de rock').click()");
  await page.waitFor("document.querySelector('.panel-songs-step-count')");
  assert.match(await page.evaluate(COUNT), /^Paso 1 de \d+$/);
  assert.match(await page.evaluate(MODE_NOTE), /^Aprender: /);
  assert.deepEqual(page.exceptions, []);
});

test('Play it through opens the last step, the whole piece, with the picture and the same rule', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openRock(page);
  assert.equal(await page.evaluate(`!!${THROUGH}`), true, 'offered from the first step');
  await page.evaluate(`${THROUGH}.click()`);
  await page.waitFor(`${H4}.startsWith('Play the whole piece')`);
  const m = plan.steps.length;
  assert.equal(plan.steps[m - 1].kind, 'whole');
  assert.equal(await page.evaluate(COUNT), `Step ${m} of ${m}`);
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-practice .panel-songs-kit')"), true, 'with the kit picture');
  assert.equal(await page.evaluate(`!${THROUGH}`), true, 'not offered on the last step itself');
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-practice button')).some(b => b.textContent === 'Your turn')"), true);
  assert.deepEqual(page.exceptions, []);
});
