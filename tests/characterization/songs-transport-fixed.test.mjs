// F14: on a phone the song transport (Play it / Your turn / Next) stays on
// screen while the learner scrolls the lesson, safe-area aware; on a desktop it
// sits in the flow like any other control.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

async function openSong(page, width, height, mobile) {
  await page.setViewport({ width, height, mobile });
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("document.querySelector('.panel-songs-transport')");
}
const rect = (page) => page.evaluate("(() => { const r = document.querySelector('.panel-songs-transport').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; })()");

test('phone: the song transport stays inside the viewport at the top and the bottom of the page', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openSong(page, 375, 667, true);
  assert.ok(await page.evaluate('document.documentElement.scrollHeight > innerHeight + 50'), 'the lesson page must scroll for this test to mean anything');
  for (const [where, y] of [['top', '0'], ['bottom', 'document.documentElement.scrollHeight']]) {
    await page.evaluate(`window.scrollTo(0, ${y})`);
    const r = await rect(page);
    assert.ok(r.top >= 0 && r.bottom <= r.h + 1, `transport inside the viewport at the ${where} (top ${r.top}, bottom ${r.bottom}, height ${r.h})`);
  }
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.panel-songs-transport')).position"), 'fixed');
  // At the bottom nothing is hidden under the bar: the section's last child ends above the bar's top edge.
  const gap = await page.evaluate("(() => { const s = document.querySelector('.panel-songs-practice'); return document.querySelector('.panel-songs-transport').getBoundingClientRect().top - s.lastElementChild.getBoundingClientRect().bottom; })()");
  assert.ok(gap >= 0, `last child ends above the transport (gap ${gap})`);
});

test('phone: the bar is not on screen in the song list', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport({ width: 375, height: 667, mobile: true });
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  assert.equal(await page.evaluate("(() => { const e = document.querySelector('.panel-songs-transport'); return !e || !e.getClientRects().length; })()"), true);
});

test('desktop: the song transport is not fixed', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openSong(page, 1280, 800, false);
  assert.notEqual(await page.evaluate("getComputedStyle(document.querySelector('.panel-songs-transport')).position"), 'fixed');
});

// Seen on a phone (screen fixes, PR 3b): the bar covered the file-action row (Export, Share, Save a
// copy, Print, Download sheet) and the Songs library toggle under it unless you scrolled right to the
// end, and the room kept for it was a blank band inside the lesson. Now the room is at the very end
// of the page, under everything, so at the bottom every control is clear of the bar, and the file
// actions follow the lesson with no blank band between them.
for (const [mod, title] of [['kbd', 'Hot Cross Buns'], ['drum-kit', 'Rock beat']]) {
  test(`phone 390x844, ${mod}: at the bottom of the page no control is under the bar, and no blank band before the file actions`, async (t) => {
    const page = await launchPage(HTML_PATH);
    t.after(() => page.close());
    await page.evaluate(`window.__coach.setMod('${mod}')`);
    await page.setViewport({ width: 390, height: 844, mobile: true });
    await page.evaluate("window.__coach.openPanel('songs')");
    await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
    await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === ${JSON.stringify(title)}).click()`);
    await page.waitFor("document.querySelector('.panel-songs-transport') && !document.querySelector('.panel-songs-song-more').hidden");
    await new Promise((r) => setTimeout(r, 400));
    await page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)');
    await new Promise((r) => setTimeout(r, 200));
    const seen = JSON.parse(await page.evaluate(`JSON.stringify((() => {
      const bar = document.querySelector('.panel-songs-transport'), barTop = bar.getBoundingClientRect().top, out = [];
      document.querySelectorAll('#panelHost button, #panelHost summary, #panelHost select, #panelHost input:not([type=file]), #panelHost label.file-button').forEach((e) => {
        if (bar.contains(e) || !e.checkVisibility({ visibilityProperty: true })) return; // a closed <details>'s rows are not drawn
        const r = e.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= innerHeight) return; // off screen above (or below the bottom of the page)
        if (r.top < 0) return; // cut by the top of the screen, not by the bar
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        out.push({ name: e.textContent.trim().slice(0, 30) || e.id, clear: !!hit && (hit === e || e.contains(hit)) && r.bottom <= barTop + 0.5, bottom: Math.round(r.bottom), barTop: Math.round(barTop) });
      });
      return out;
    })())`));
    const names = seen.map((s) => s.name);
    for (const w of ['Export', 'Share', 'Save a copy', 'Print', 'Download sheet (SVG)']) assert.ok(names.includes(w), `${w} is on screen at the bottom: ${names.join(', ')}`);
    assert.deepEqual(seen.filter((s) => !s.clear), [], 'every control on screen is clear of the bar');
    const gap = await page.evaluate("(() => { const s = document.querySelector('.panel-songs-practice'), more = document.querySelector('.panel-songs-song-more'); return Math.round(more.getBoundingClientRect().top - s.lastElementChild.getBoundingClientRect().bottom); })()");
    assert.ok(gap <= 40, 'no blank band between the lesson and the file actions: ' + gap + ' px');
    assert.deepEqual(page.exceptions, []);
  });
}
