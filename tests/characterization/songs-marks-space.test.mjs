// A try's marks row ("How each note went", src/ui/songs/try-marks.js) and Wait for me's line keep
// one place on the page, reserved from the start on every step that will show them, the way the
// strip's place is (songs-strip-space.test.mjs). So pressing Your turn, the marks coming in (each
// new word in the key, the newest mark's line) and the try ending (its result line takes the newest
// mark's line) move no button below the lesson.
// Check shows no strip at all: its count-in is heard, not drawn (it used to show the count-in, then
// hide the strip, so everything below jumped down and back up).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';
import { starterById } from '../../src/song/starter/index.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { byId } from '../../src/instruments/index.js';
import { GM_NOTE } from '../helpers/drum-play.mjs';

const BTN = (label) => `Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const COUNT = "((document.querySelector('.panel-songs-count') || {}).textContent || '')";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rock = starterById('groove-rock'), buns = starterById('hot-cross-buns');
const stepOf = (song, part, inst, kind) => buildLessonPlan(song, part, byId[inst]).steps.findIndex((s) => s.kind === kind);

// Every control in the lesson that is in the page's flow (a phone's transport is fixed to the screen,
// not in the flow), by name, at its height under the step's heading. The try button itself changes its
// words (Your turn / Stop and check) and is left out.
const PLACES = `(() => {
  const s = document.querySelector('.panel-songs-practice'), top = s.querySelector('h4').getBoundingClientRect().top, out = {};
  s.querySelectorAll('button, input, select').forEach((e) => {
    if (e.dataset.handsFree === 'try' || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return;
    const bar = e.closest('.panel-songs-transport');
    if (bar && getComputedStyle(bar).position === 'fixed') return;
    out[e.dataset.mode || e.id || e.textContent.trim()] = Math.round(e.getBoundingClientRect().top - top);
  });
  return JSON.stringify(out);
})()`;
const places = async (page) => JSON.parse(await page.evaluate(PLACES));
function same(at, rest, now) {
  assert.ok(Object.keys(rest).length >= 3, 'controls to watch: ' + JSON.stringify(rest));
  for (const k of Object.keys(rest)) if (k in now) assert.equal(now[k], rest[k], `${at}: "${k}" moved (${JSON.stringify(rest)} -> ${JSON.stringify(now)})`);
}

async function open(page, mod, title, step, mode, viewport) {
  await page.setViewport(viewport);
  await page.evaluate(`window.__coach.setMod('${mod}')`);
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-list .panel-songs-row button').length > 0");
  await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === ${JSON.stringify(title)}).click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-practice h4')");
  if (mode) {
    await page.evaluate(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').click()`);
    await page.waitFor(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').getAttribute('aria-pressed') === 'true'`);
  }
  await page.evaluate(`window.__songsPlayStamps({ step: ${step} })`);
  await page.waitFor(`!!${BTN('Your turn')}`);
  await sleep(300);
}

// Your turn, a few inputs (right and wrong, so the key grows and the newest mark's line fills), then
// Stop and check; the controls are read at rest, counting in, after each input and at the end.
async function tryAndWatch(page, inputs) {
  const rest = await places(page);
  await page.evaluate(`${BTN('Your turn')}.click()`);
  await sleep(150);
  same('counting in', rest, await places(page));
  await page.waitFor(`${COUNT}.startsWith('Notes heard so far')`, 10000);
  same('listening', rest, await places(page));
  for (const input of inputs) {
    await page.evaluate(input);
    await sleep(250);
    same('after ' + input, rest, await places(page));
  }
  await page.evaluate(`${BTN('Stop and check')}.click()`);
  await page.waitFor(`!${BTN('Stop and check')}`, 5000);
  await sleep(200);
  same('after the try', rest, await places(page));
  return rest;
}

const note = (midi) => `window.__coach.songsNote(${midi}, true)`;
const drums = (...pieces) => `(${pieces.map((p) => `window.__coach.songsNote(${GM_NOTE[p]}, true)`).join(', ')})`;

for (const [name, viewport] of [['phone', VIEWPORTS.phone], ['desktop', { width: 1440, height: 900, mobile: false }]]) {
  test(`${name}: a keyboard try's marks move no button below the lesson`, async (t) => {
    const page = await launchPage(HTML_PATH);
    t.after(() => page.close());
    await open(page, 'kbd', buns.title, stepOf(buns, buns.parts[0].id, 'kbd', 'phrase-slow'), null, viewport);
    assert.ok(await page.evaluate("!!document.querySelector('.panel-songs-marks-slot')"), 'the marks row has its place before the try');
    const rest = await tryAndWatch(page, [note(64), note(61), note(62), note(70)]);
    assert.ok(await page.evaluate("!!document.querySelector('.panel-songs-marks-slot .panel-songs-marks-final')"), 'the try\'s marks stay in that place');
    // The result line sits on the marks row's top line, right above the marks and Your turn, and a
    // long one (two lines on a phone) still fits the place.
    assert.ok(await page.evaluate("!!document.querySelector('.panel-songs-marks-slot .panel-songs-marks-final .panel-songs-verdict')"), 'the result line is above the try\'s marks');
    await page.evaluate("document.querySelector('.panel-songs-verdict').textContent = 'The extra notes you played while it waited are what failed this one.'");
    same('with a two-line result', rest, await places(page));
    assert.deepEqual(page.exceptions, []);
  });
}

test('phone: a timed drum try\'s marks move no button below the lesson', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await open(page, 'drum-kit', rock.title, stepOf(rock, 'kit', 'drum-kit', 'phrase-slow'), null, VIEWPORTS.phone);
  await tryAndWatch(page, [drums('kick', 'hihat-closed'), drums('snare'), drums('tom-floor'), drums('crash')]);
  assert.deepEqual(page.exceptions, []);
});

test('phone: the drums-in-order try\'s marks move no button below the lesson', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await open(page, 'drum-kit', rock.title, stepOf(rock, 'kit', 'drum-kit', 'drum-order'), null, VIEWPORTS.phone);
  await tryAndWatch(page, [drums('kick', 'hihat-closed'), drums('snare'), drums('kick')]);
  assert.deepEqual(page.exceptions, []);
});

test('phone: with Wait for me on, its line has a place too', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.db().prefs.waitForMe = true");
  await open(page, 'drum-kit', rock.title, stepOf(rock, 'kit', 'drum-kit', 'phrase-slow'), null, VIEWPORTS.phone);
  await tryAndWatch(page, [drums('kick', 'hihat-closed'), drums('snare')]);
  assert.deepEqual(page.exceptions, []);
});

for (const [mod, song, part, kind] of [['kbd', buns, buns.parts[0].id, 'phrase-slow'], ['drum-kit', rock, 'kit', 'phrase-slow']]) {
  test(`phone: Check on ${mod} shows no strip and moves nothing when the try starts and ends`, async (t) => {
    const page = await launchPage(HTML_PATH);
    t.after(() => page.close());
    await open(page, mod, song.title, stepOf(song, part, mod, kind), 'check', VIEWPORTS.phone);
    const strips = "document.querySelectorAll('.panel-songs-beat-guide, .panel-songs-strip-rest').length";
    assert.equal(await page.evaluate(strips), 0, 'none at rest');
    const rest = await places(page);
    await page.evaluate(`${BTN('Your turn')}.click()`);
    await sleep(150);
    assert.equal(await page.evaluate(strips), 0, 'none while counting in: the count-in is heard');
    assert.equal(await page.evaluate(COUNT), 'Counting in…');
    same('counting in', rest, await places(page));
    await page.waitFor(`${COUNT}.startsWith('Notes heard so far')`, 10000);
    assert.equal(await page.evaluate(strips), 0, 'none while listening');
    same('listening', rest, await places(page));
    assert.deepEqual(page.exceptions, []);
  });
}
