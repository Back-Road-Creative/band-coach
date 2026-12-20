// Play view for drum kit lessons (plan Part B, drums): the picture is the
// learner's own kit (layout, kit type preset, hidden pieces, left-handed mirror)
// with the same NOW drums; it is big enough on a phone; NOW and NEXT differ
// without colour; Picture / Sheet music / Both is a saved choice; the screen
// passes axe and works from the keyboard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KIT, btn, openDrumSong } from '../helpers/drum-play.mjs';
import { axeSource, scan, tabTo } from '../helpers/journey.mjs';
import { kitLayout } from '../../src/instruments/how/drum-kit.js';

const PHONE = { width: 390, height: 844, mobile: true };
const centre = (page, id) => page.evaluate(`(() => { const e = ${KIT}.querySelector('[data-piece="${id}"]'); return e.tagName === 'circle' ? +e.getAttribute('cx') : +e.getAttribute('x') + +e.getAttribute('width') / 2; })()`);
// Play it, and read the picture once the first beat is lit.
async function firstBeatLit(page) {
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.waitFor(`${KIT}.dataset.cue === '0'`, 8000);
  return page.evaluate(`[...${KIT}.querySelectorAll('[data-piece].is-now')].map(e => e.dataset.piece).sort()`);
}

for (const [name, prefs] of [
  ['left-handed', { kit: { preset: 'standard', leftHanded: true, hiddenPieces: [] } }],
  ['hidden pieces', { kit: { preset: 'standard', leftHanded: false, hiddenPieces: ['ride', 'tom-mid', 'crash'] } }],
  ['electronic 4 drums 3 cymbals', { kit: { preset: 'electronic-4-3', type: 'electronic', leftHanded: false, hiddenPieces: [] } }],
]) {
  test(`the picture is the learner's kit (${name}) and lights the same drums`, async (t) => {
    const page = await openDrumSong(t, { prefs });
    const want = kitLayout(prefs.kit, ['kick', 'snare', 'hihat-closed', 'crash']);
    const drawn = await page.evaluate(`[...${KIT}.querySelectorAll('[data-piece]:not(.play-ring)')].map(e => e.dataset.piece).sort()`);
    assert.deepEqual(drawn, want.map((p) => p.id).sort(), 'hidden pieces stay hidden unless the lesson needs them');
    for (const id of ['snare', 'kick', 'hihat-closed']) {
      const p = want.find((q) => q.id === id);
      assert.ok(Math.abs((await centre(page, id)) - p.x) < 1e-3, `${id} sits where the saved layout puts it`);
    }
    assert.deepEqual(await firstBeatLit(page), ['hihat-closed', 'kick']);
    assert.deepEqual(page.exceptions, []);
  });
}

test('phone: the picture is at least 300 px wide and every pad, and every lit mark, at least 44 px', async (t) => {
  const page = await openDrumSong(t, { viewport: PHONE });
  const r = await page.evaluate(`(() => {
    const k = ${KIT}, box = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
    return { width: k.getBoundingClientRect().width, pads: [...k.querySelectorAll('.kit-pc')].filter(e => !/fing-pedal|fing-tab/.test(e.getAttribute('class'))).map(e => [e.dataset.piece, ...box(e)]), pageWide: document.documentElement.scrollWidth };
  })()`);
  assert.ok(r.width >= 300, `picture is ${r.width} px wide`);
  for (const [id, w, h] of r.pads) assert.ok(w >= 44 && h >= 44, `${id} is ${w}x${h}`);
  assert.ok(r.pageWide <= 390, 'no sideways scroll');
  await firstBeatLit(page);
  const marks = await page.evaluate(`[...${KIT}.querySelectorAll('.play-ring.on')].map(e => { const b = e.getBoundingClientRect(); return [e.dataset.piece, Math.round(b.width), Math.round(b.height)]; })`);
  assert.ok(marks.length >= 2);
  for (const [id, w, h] of marks) assert.ok(w >= 44 && h >= 44, `${id} mark is ${w}x${h}`);
});

test('greyscale: NOW and NEXT differ in shape, not only colour', async (t) => {
  const page = await openDrumSong(t, { viewport: PHONE });
  await firstBeatLit(page);
  const s = await page.evaluate(`(() => {
    const k = ${KIT}, cs = (e) => getComputedStyle(e);
    const now = k.querySelector('.play-ring-now.on'), next = k.querySelector('.play-ring-next.on'), tag = k.querySelector('.play-next-tag.on');
    return { nowDash: cs(now).strokeDasharray, nextDash: cs(next).strokeDasharray, nowW: parseFloat(cs(now).strokeWidth), nextW: parseFloat(cs(next).strokeWidth), tag: tag && tag.textContent, nowFill: cs(k.querySelector('[data-piece].is-now')).fill };
  })()`);
  assert.equal(s.nowDash, 'none', 'NOW: a solid ring');
  assert.notEqual(s.nextDash, 'none', 'NEXT: a dashed ring');
  assert.ok(s.nowW > s.nextW, 'NOW: the thicker ring');
  assert.equal(s.tag, 'next', 'NEXT also says so in words');
  assert.notEqual(s.nowFill, 'none', 'NOW is filled');
});

test('Picture / Sheet music / Both: one tap each, saved in prefs, kept through backup and reload', async (t) => {
  const page = await openDrumSong(t);
  const shown = () => page.evaluate(`[!!${KIT}, !!document.querySelector('.panel-songs-view[data-view="kit"] canvas')]`);
  assert.deepEqual(await shown(), [true, false]);
  await page.evaluate("document.querySelector('[data-play-view=\"sheet\"]').click()");
  assert.deepEqual(await shown(), [false, true]);
  assert.equal(await page.evaluate('window.__coach.db().prefs.playView'), 'sheet');
  await page.evaluate("document.querySelector('[data-play-view=\"both\"]').click()");
  assert.deepEqual(await shown(), [true, true]);
  const backup = await page.evaluate('window.__coach.exportProgress()');
  await page.evaluate("document.querySelector('[data-play-view=\"picture\"]').click()");
  assert.equal(await page.evaluate("'playView' in window.__coach.db().prefs"), false, 'the default is not stored');
  assert.equal(await page.evaluate(`window.__coach.importProgress(${JSON.stringify(JSON.stringify(backup))}).then(r => r.ok)`), true);
  assert.equal(await page.evaluate('window.__coach.db().prefs.playView'), 'both');
  await page.evaluate("window.dispatchEvent(new Event('pagehide'))");
  await page.reload();
  await page.waitFor('window.__coach && window.__coach.db()');
  assert.equal(await page.evaluate('window.__coach.db().prefs.playView'), 'both');
  assert.deepEqual(page.exceptions, []);
});

test('the Play view passes axe at rest and while playing, and its choice works from the keyboard', async (t) => {
  const page = await openDrumSong(t, { viewport: PHONE });
  await page.evaluate(axeSource);
  await scan(page, 'drum play view at rest');
  await tabTo(page, '[data-play-view="both"]', 120);
  await page.press('Enter');
  await page.waitFor("document.querySelector('[data-play-view=\"both\"]').getAttribute('aria-pressed') === 'true'");
  assert.equal(await page.evaluate("document.activeElement.dataset.playView"), 'both', 'focus stays on the choice after it redraws');
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.waitFor(`${KIT}.dataset.cue === '1'`, 8000);
  await scan(page, 'drum play view while playing');
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-cue-line').getAttribute('aria-live')"), 'polite');
  assert.match(await page.evaluate("document.querySelector('.panel-songs-cue-line').textContent"), /^Now: /);
});
