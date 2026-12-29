// 28 Dec 2026, seen on a 390x844 phone:
//  C4  the title, tagline, five nav buttons and the input line took the first 290 px of every
//      screen (more with a finger's 44 px buttons), so an open song's lesson title began more than
//      halfway down. At phone widths the header is now compact: a small title, no tagline once an
//      instrument is chosen, the nav in one row. Desktop is unchanged.
//  C5  the five nav buttons and "Set up input" are at least 44 px tall at phone widths, with or
//      without a touch pointer.
//  C6  "What kind of kit?" shows on Practice only, not above Songs, Progress or Settings.
//  C2  the not-started Practice screen names the level once, not in the heading and again under it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

const PHONE = { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 };
const pick = (page, mod) => page.evaluate(`document.querySelector('#picker button[data-mod="${mod}"]').click()`);
const route = async (page, r) => { await page.evaluate(`document.querySelector('#mainNav button[data-route="${r}"]').click()`); await page.waitFor(`document.querySelector('#mainNav button[data-route="${r}"]').getAttribute('aria-current') === 'page'`); };
const box = (page, sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width, shown: r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }; })()`);
const openSong = async (page, mod, title) => {
  await pick(page, mod);
  await route(page, 'songs');
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === ${JSON.stringify(title)}).click()`);
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
  await page.evaluate('window.scrollTo(0, 0)');
};

// 29 Dec: Inter filled the nav row to the last pixel, so on a machine without it (GitHub's runner, a phone's own
// fonts) the row broke in two. The app ships no font, so the header must also hold in a wide one.
const WIDE = "document.documentElement.style.setProperty('--body', '\"DejaVu Sans\", Verdana, sans-serif')";
for (const [touch, wide] of [[false, false], [true, false], [true, true]]) {
  for (const [mod, title] of [['drum-kit', 'Rock beat'], ['gtr', 'Hot Cross Buns']]) {
    test(`phone${touch ? ', touch' : ''}${wide ? ', a wide font' : ''}: with ${title} open the header is compact and the lesson title is in the top third`, async (t) => {
      const page = await launchPage(HTML_PATH);
      t.after(() => page.close());
      await page.setViewport(PHONE);
      if (touch) await page.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      if (wide) await page.evaluate(WIDE);
      await openSong(page, mod, title);
      const io = await box(page, '.io'), heading = await box(page, '#songsPracticeHeading'), nav = await box(page, '#mainNav'), sub = await box(page, '.sub');
      assert.ok(io.bottom <= 150, `title, nav and input line end by 150 px: ${io.bottom}`);
      assert.equal(sub.shown, false, 'no tagline once an instrument is chosen');
      assert.ok(heading.top >= 0 && heading.bottom <= 844 / 3, `the lesson title sits in the top third (${(844 / 3).toFixed(0)} px): ${heading.top}..${heading.bottom}`);
      // C5: the nav in one row, every button and Set up input a finger's size
      const btns = JSON.parse(await page.evaluate(`JSON.stringify([...document.querySelectorAll('#mainNav button'), document.getElementById('setupBtn')].map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), top: r.top, height: r.height, width: r.width, clipped: b.scrollWidth > b.clientWidth }; }))`));
      assert.equal(btns.length, 6);
      for (const b of btns) assert.ok(b.height >= 44, `"${b.text}" is ${b.height} px tall`);
      for (const b of btns) assert.equal(b.clipped, false, `"${b.text}" is not cut off`);
      assert.equal(new Set(btns.slice(0, 5).map((b) => Math.round(b.top))).size, 1, 'the five nav buttons share one row: ' + JSON.stringify(btns.map((b) => [b.text, b.top])));
      assert.ok(nav.height <= 60, 'the nav is one row tall: ' + nav.height);
      assert.equal(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, 'no sideways scroll');
      assert.deepEqual(page.exceptions, []);
    });
  }
}

test('phone, first visit: the tagline is still there before an instrument is chosen', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(PHONE);
  assert.equal((await box(page, '.sub')).shown, true);
  await pick(page, 'gtr');
  assert.equal((await box(page, '.sub')).shown, false);
});

test('desktop: the header keeps its size, tagline and two-row nav', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport({ width: 1440, height: 900 });
  await pick(page, 'gtr');
  const h1 = await page.evaluate("parseFloat(getComputedStyle(document.querySelector('h1')).fontSize)"), sub = await box(page, '.sub');
  assert.equal(h1, 44, 'the title is 2.75rem');
  assert.equal(sub.shown, true, 'the tagline stays');
  const tops = JSON.parse(await page.evaluate("JSON.stringify([...document.querySelectorAll('#mainNav button')].map((b) => Math.round(b.getBoundingClientRect().top)))"));
  assert.equal(new Set(tops).size, 2, 'three over two, as before: ' + tops);
  assert.equal(tops[0], tops[2]); assert.equal(tops[3], tops[4]);
});

// C6
test('"What kind of kit?" is asked on Practice only', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(PHONE);
  await pick(page, 'drum-kit');
  const shown = () => page.evaluate("(() => { const e = document.getElementById('kitAsk'); return !e.hidden && e.getBoundingClientRect().height > 0; })()");
  assert.equal(await shown(), true, 'asked on Practice');
  for (const r of ['songs', 'progress', 'settings']) { await route(page, r); assert.equal(await shown(), false, 'not above ' + r); }
  await route(page, 'practice');
  assert.equal(await shown(), true, 'still unanswered, so back on Practice');
});

// C2
for (const [mod, name] of [['drum-kit', 'One drum at a time'], ['kbd', 'C, D and E']]) {
  test(`${mod}, not started: the level name "${name}" is on the Practice screen once`, async (t) => {
    const page = await launchPage(HTML_PATH);
    t.after(() => page.close());
    await page.setViewport(PHONE);
    await pick(page, mod);
    const text = await page.evaluate("document.getElementById('mainArea').innerText");
    assert.equal(text.split(name).length - 1, 1, `"${name}" appears once in: ${text}`);
    assert.match(await page.evaluate("document.getElementById('coach').textContent"), /^Press Start\.$/);
    assert.equal(await page.evaluate("document.getElementById('levelName').textContent"), name);
    assert.match(await page.evaluate("document.getElementById('levelCard').innerText"), /Level 1/);
  });
}
test('a returning learner is welcomed back without the level said twice', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await pick(page, 'kbd');
  await page.evaluate("(() => { window.__coach.state().judged = 3; window.__coach.setMod('kbd'); })()");
  assert.equal(await page.evaluate("document.getElementById('coach').textContent"), 'Welcome back. Press Start.');
});
