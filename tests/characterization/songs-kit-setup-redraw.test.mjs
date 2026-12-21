// A change in the kit set-up ("Set up my kit": layout, kit type, left-handed, which pieces show)
// redraws an open Songs lesson's kit picture at once. Before, the picture kept the old kit until the
// next step was drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';

const KIT = "document.querySelector('.panel-songs-practice svg.panel-songs-kit')";
// Where each drum of the lesson's picture is, and which ones are drawn.
const DRAWN = `JSON.stringify([...${KIT}.querySelectorAll('.kit-pc')].map((e) => { const b = e.getBBox(); return [e.dataset.piece, +b.x.toFixed(3), +b.y.toFixed(3), +b.width.toFixed(3)]; }).sort())`;

async function openRock(page) {
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate("window.__coach.setMod('drum-kit')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-list .panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === 'Rock beat').click()");
  await page.waitFor(`!!${KIT}`);
  await page.evaluate("document.querySelector('.panel-songs-kit-setup').click()");
  await page.waitFor("!!document.getElementById('kitPreset')");
}
const change = (id, set) => `(() => { const e = document.getElementById('${id}'); ${set}; e.dispatchEvent(new Event('change')); })()`;

test('changing the kit layout with a lesson open redraws its kit picture at once', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openRock(page);
  const before = await page.evaluate(DRAWN);
  await page.evaluate(change('kitPreset', "e.value = 'compact'"));
  await page.waitFor(`${DRAWN} !== ${JSON.stringify(before)}`, 3000);
  const compact = await page.evaluate(DRAWN);
  await page.evaluate(change('kitLeftHanded', 'e.checked = true'));
  await page.waitFor(`${DRAWN} !== ${JSON.stringify(compact)}`, 3000);
  assert.deepEqual(page.exceptions, []);
});

test('hiding a piece the lesson does not use, and the kit type, leave the lesson where it was', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openRock(page);
  const h4 = await page.evaluate("document.querySelector('.panel-songs-practice h4').textContent");
  await page.evaluate(change('kitType', "e.value = 'electronic'"));
  await page.evaluate(change('kitShow-ride', 'e.checked = false'));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-practice h4').textContent"), h4, 'the same step');
  assert.equal(await page.evaluate(`!!${KIT}`), true);
  assert.deepEqual(page.exceptions, []);
});
