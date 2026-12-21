// Small screen items from the 21 Dec 2026 audit (C9), each checked in the built page:
// (b) the Songs kit picture holds the word "next" only on the tags that are showing;
// (c) Practice on drums at phone size has no empty band above the kit;
// (d) the instrument cards and the help text no longer show "Chart not yet checked" or
//     "Not yet checked by a player";
// (f) Settings > How this works says in one plain sentence what the detection figures mean,
//     with no list of raw scores.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';

test('(b) the kit picture says "next" only where a next tag shows', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('drum-kit')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === 'Rock beat').click()");
  await page.waitFor("document.querySelector('.panel-songs-kit')");
  const r = await page.evaluate(`(() => {
    const svg = document.querySelector('.panel-songs-kit');
    const words = (svg.textContent.match(/next/g) || []).length;
    const shown = svg.querySelectorAll('.play-next-tag.on').length;
    const hiddenRead = Array.from(svg.querySelectorAll('.play-next-tag:not(.on)')).filter((g) => g.textContent.trim() && g.getAttribute('aria-hidden') !== 'true').length;
    return { words, shown, hiddenRead };
  })()`);
  assert.ok(r.shown >= 1, 'a tag shows at rest');
  assert.equal(r.words, r.shown, 'one "next" per tag on show');
  assert.equal(r.hiddenRead, 0);
  assert.deepEqual(page.exceptions, []);
});

test('(c) Practice on drums at phone size has no empty band above the kit', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate("window.__coach.setMod('drum-kit')");
  const gap = await page.evaluate("Math.round(document.getElementById('cv').getBoundingClientRect().top - document.querySelector('.stage').getBoundingClientRect().top)");
  assert.ok(gap <= 24, 'kit starts at the top of the stage: ' + gap);
  assert.deepEqual(page.exceptions, []);
});

test('(d) instrument cards and the help text do not show the not-yet-checked labels', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("document.getElementById('navInstrument').click()");
  const picker = await page.evaluate("document.getElementById('picker').textContent");
  assert.doesNotMatch(picker, /Chart not yet checked|Not yet checked by a player/);
  for (const id of ['drum-kit', 'clarinet-bb', 'gtr']) {
    await page.evaluate(`window.__coach.setMod('${id}')`);
    assert.doesNotMatch(await page.evaluate("document.getElementById('helpText').textContent"), /not yet checked/i, id);
  }
  assert.deepEqual(page.exceptions, []);
});

test('(f) How this works: one plain sentence on detection, no list of raw scores', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("document.querySelector('#mainNav button[data-route=\"settings\"]').click()");
  const body = await page.evaluate("document.getElementById('detectionFigures').textContent");
  assert.equal(await page.evaluate("document.querySelectorAll('#detectionFigures li').length"), 0);
  assert.doesNotMatch(body, /\d\.\d{2}/, 'no raw scores');
  assert.match(body, /real microphone/);
  assert.equal((body.replace(/^How accurate is note detection\?\s*/, '').match(/[.!?](\s|$)/g) || []).length, 1, 'one sentence: ' + body);
  assert.deepEqual(page.exceptions, []);
});
