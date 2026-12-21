// A try's result is shown once, in the lesson beside Your turn. #panelSay (the status line above the
// panel) still carries it for screen readers, but must not show it a second time on screen, and its
// arrival must not push the page down. Added 21 Dec 2026 (audit PR 3: "the same text twice").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';
import { starterById } from '../../src/song/starter/index.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { byId } from '../../src/instruments/index.js';

const BTN = (label) => `Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const COUNT = "((document.querySelector('.panel-songs-count') || {}).textContent || '')";
const buns = starterById('hot-cross-buns');
const phrase = buildLessonPlan(buns, buns.parts[0].id, byId.kbd).steps.findIndex((s) => s.kind === 'phrase-slow');

test('a try\'s result is on screen once; the status line above the panel keeps it for screen readers only', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(VIEWPORTS.phone || { width: 390, height: 844, mobile: true });
  await page.evaluate("window.__coach.setMod('kbd')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-list .panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("!!document.querySelector('.panel-songs-practice h4')");
  for (let i = 0; i < phrase && !(await page.evaluate(`!!${BTN('Your turn')}`)); i++) { await page.evaluate(`${BTN('Next')}.click()`); await new Promise((r) => setTimeout(r, 200)); }
  await page.waitFor(`!!${BTN('Your turn')}`);
  await page.evaluate(`${BTN('Your turn')}.click()`);
  await page.waitFor(`${COUNT}.startsWith('Notes heard so far')`, 10000);
  await page.evaluate('window.__coach.songsNote(64, true)');
  const before = await page.evaluate("document.querySelector('.panel-songs-practice').getBoundingClientRect().top + scrollY");
  await page.evaluate(`${BTN('Stop and check')}.click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-verdict')", 8000);
  const r = await page.evaluate(`(() => {
    const v = document.querySelector('.panel-songs-verdict').textContent, s = document.getElementById('panelSay');
    const rect = s.getBoundingClientRect();
    const shown = Array.from(document.querySelectorAll('body *')).filter((e) => e.children.length === 0 && e.textContent === v && (() => { const q = e.getBoundingClientRect(); return q.width > 1 && q.height > 1; })()).length;
    return { v, say: s.textContent, live: s.getAttribute('role'), sayH: rect.height, shown, top: document.querySelector('.panel-songs-practice').getBoundingClientRect().top + scrollY };
  })()`);
  assert.ok(r.v.length > 0, 'a result line is shown');
  assert.equal(r.say, r.v, 'the status line still carries it for screen readers');
  assert.equal(r.live, 'status');
  assert.equal(r.shown, 1, `the result is on screen once, not ${r.shown} times`);
  assert.ok(r.sayH <= 1, `the status line takes no room (${r.sayH}px)`);
  assert.equal(Math.round(r.top), Math.round(before), 'the lesson did not move down');
  assert.deepEqual(page.exceptions, []);
});
