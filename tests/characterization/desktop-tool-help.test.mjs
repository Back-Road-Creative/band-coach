// Desktop walk, 28 Dec 2026: at 1440x900 the Tuner and Capture a melody drew in the left half of the
// page and left the right half empty (the practice cards that sit there are hidden for a tool). The
// right half now holds the tool's own "how to use it" words. On a phone, where there is one column,
// nothing is added.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

const pick = (page, mod) => page.evaluate(`document.querySelector('#picker button[data-mod="${mod}"]').click()`);
const help = (page) => page.evaluate(`(() => { const e = document.getElementById('toolHelp'), r = e.getBoundingClientRect(), c = document.getElementById('cv').getBoundingClientRect(); return { shown: r.height > 0 && getComputedStyle(e).display !== 'none', text: e.textContent, left: r.left, right: r.right, top: r.top, cvRight: c.right, cvTop: c.top }; })()`);

for (const [tool, words] of [['tuner', /play one open string at a time/], ['capture', /Press Listen/]]) {
  test(`desktop: ${tool} fills the right half with how to use it`, async (t) => {
    const page = await launchPage(HTML_PATH);
    t.after(() => page.close());
    await page.setViewport({ width: 1440, height: 900 });
    await pick(page, tool);
    const h = await help(page);
    assert.equal(h.shown, true);
    assert.match(h.text, words);
    assert.ok(h.left >= h.cvRight, `beside the display, not under it: ${h.left} vs ${h.cvRight}`);
    assert.ok(h.right - h.left >= 300, 'a readable column: ' + (h.right - h.left));
    assert.doesNotMatch(h.text, /Set up input, then Connect microphone/, 'the tool has its own Connect button');
    assert.equal(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true);
    await pick(page, 'kbd');
    assert.equal((await help(page)).shown, false, 'an instrument keeps its own cards there');
    assert.deepEqual(page.exceptions, []);
  });
}

test('phone: a tool adds no help card', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport({ width: 390, height: 844, mobile: true });
  await pick(page, 'tuner');
  assert.equal((await help(page)).shown, false);
});
