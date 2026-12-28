// C3 (28 Dec 2026): Practice's drum kit on a phone. "High tom", "Mid tom", "Floor tom" and "Hi-hat"
// sat outside or across their circles, and every drum wore a computer-key letter (R, U, I, O, D, J,
// F, K, E, C) that means nothing on a touch screen. Names now go inside their piece, on two lines
// where one is too wide, and the key letters show only where a computer keyboard is likely: not on
// a touch-only device, and always once a key has been pressed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { SPY, frame } from '../helpers/canvas-text-spy.mjs';

const PHONE = { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 };
// a phone: the viewport, and a finger as the only pointer (the headless browser needs telling)
const phone = async (page) => { await page.setViewport(PHONE); await page.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); };
const KEY_LETTERS = ['R', 'U', 'I', 'O', 'D', 'J', 'F', 'K', 'E', 'C'];
// The open tab and the pedal are 24 px squares, too small for a word at 11 CSS px: their one small
// word stays beside them. Every other piece holds its own name.
const BESIDE = ['hihat-open', 'hihat-pedal'];
const letters = (d) => d.t.filter((e) => KEY_LETTERS.includes(e.s)).map((e) => e.s).sort();
const kit = (page) => page.evaluate('JSON.stringify({ labels: window.__coach.kitLabels(), pieces: window.__coach.kitPieces() })').then(JSON.parse);
const inside = (l, r) => r.kind === 'circle'
  ? [[l.x, l.y], [l.x + l.w, l.y], [l.x, l.y + l.h], [l.x + l.w, l.y + l.h]].every(([x, y]) => Math.hypot(x - r.cx, y - r.cy) <= r.r + 0.5)
  : l.x >= r.x - 0.5 && l.x + l.w <= r.x + r.w + 0.5 && l.y >= r.y - 0.5 && l.y + l.h <= r.y + r.h + 0.5;

for (const running of [false, true]) {
  test(`phone, ${running ? 'in a bar' : 'not started'}: each drum's name is inside its own shape and no key letter is drawn`, async (t) => {
    const page = await launchPage(HTML_PATH, { initScript: SPY });
    t.after(() => page.close());
    await phone(page);
    assert.equal(await page.evaluate("matchMedia('(pointer: coarse)').matches"), true, 'the phone viewport is a touch device');
    await page.evaluate("document.querySelector('#picker button[data-mod=\"drum-kit\"]').click()");
    if (running) { await page.evaluate('window.__coach.startWithoutMic()'); await page.waitFor('window.__coach.bar() && window.__coach.bar().staff && window.__coach.kitBox().h < 0.9 * document.getElementById("cv").height'); }
    await page.waitFor('window.__coach.kitLabels().length === 10');
    const d = await frame(page), k = await kit(page), bad = [];
    for (const l of k.labels) {
      if (BESIDE.includes(l.id)) continue;
      const own = k.pieces.find((r) => r.id === l.id);
      if (!inside(l, own)) bad.push(`${l.id}: name box ${JSON.stringify(l)} is not inside ${JSON.stringify(own)}`);
    }
    assert.deepEqual(bad, [], 'names inside their pieces');
    // the words themselves, as drawn: the high and mid tom take two lines; the floor tom takes two only where one does not fit its circle
    const words = d.t.map((e) => e.s);
    for (const w of ['High', 'Mid', 'Hi-hat', 'Snare', 'Kick', 'Crash', 'Ride']) assert.ok(words.includes(w), `"${w}" is drawn: ${words.join('|')}`);
    assert.ok(words.includes('Floor tom') ? words.filter((w) => w === 'tom').length === 2 : words.includes('Floor') && words.filter((w) => w === 'tom').length === 3, 'the floor tom is named, on one line or two: ' + words.join('|'));
    assert.deepEqual(letters(d), [], 'no computer-key letters on a touch screen');
    assert.deepEqual(page.exceptions, []);
  });
}

test('phone: the key letters appear once a key is pressed', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: SPY });
  t.after(() => page.close());
  await phone(page);
  await page.evaluate("document.querySelector('#picker button[data-mod=\"drum-kit\"]').click()");
  await page.waitFor('window.__coach.kitLabels().length === 10');
  assert.deepEqual(letters(await frame(page)), []);
  await page.press('j');
  assert.deepEqual(letters(await frame(page)), KEY_LETTERS.slice().sort(), 'a pressed key means a keyboard is attached');
});

test('desktop: the key letters are shown from the start', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: SPY });
  t.after(() => page.close());
  await page.setViewport({ width: 1440, height: 900 });
  assert.equal(await page.evaluate("matchMedia('(pointer: coarse)').matches"), false);
  await page.evaluate("document.querySelector('#picker button[data-mod=\"drum-kit\"]').click()");
  await page.waitFor('window.__coach.kitLabels().length === 10');
  assert.deepEqual(letters(await frame(page)), KEY_LETTERS.slice().sort());
});
