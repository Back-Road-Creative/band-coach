// T6 and D5 (28 Dec 2026).
// T6: in "Hit each pad", when the first two pads send the General MIDI notes those pads would have,
//     the sheet offers "Your kit uses the standard layout. Use it?". One tap saves the whole standard
//     map; carrying on pad by pad still works; nothing is accepted without that tap. Pads on other
//     notes get no offer.
// D5: an electronic kit whose pads were never learned is treated as a microphone kit until its first
//     hit. When drums are chosen and such a MIDI device appears, one line says so with a button that
//     starts Hit each pad. Once per device name; never for a device with learned pads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchPage } from '../helpers/browser.mjs';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { FAKE_MIDI_INIT, midiNoteOn, midiNoteOff, midiAddPort, midiSend } from '../helpers/fake-midi.mjs';
import { connectFakeMidi } from './kbd-journey-shared.mjs';

const pause = () => new Promise((r) => setTimeout(r, 300)); // longer than the walk-through's 250 ms quiet gap
const hit = async (page, note) => { await pause(); await midiNoteOn(page, 'p1', note); await midiNoteOff(page, 'p1', note); };
const status = (page) => page.evaluate("document.getElementById('kitLearnStatus').textContent");
const offer = (page) => page.evaluate("(() => { const e = document.getElementById('kitStdOffer'); return e && !e.hidden ? e.textContent : ''; })()");
const kitPrefs = (page) => page.evaluate('JSON.stringify(window.__coach.db().prefs.kit)').then(JSON.parse);
const pickDrums = (page) => page.evaluate("document.querySelector('#picker button[data-mod=\"drum-kit\"]').click()");
async function startLearn(page) {
  await pickDrums(page);
  await connectFakeMidi(page, 'p1', 'XKORCE Kit');
  await page.evaluate("if (document.getElementById('setupSheet').hidden) document.getElementById('setupBtn').click()");
  await page.evaluate("document.getElementById('kitLearn').click()");
  assert.match(await status(page), /Kick/);
}

test('standard notes on the first two pads: the offer appears, and one tap saves the whole standard map', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  await startLearn(page);
  await hit(page, 36);
  assert.equal(await offer(page), '', 'one pad is not enough to tell');
  await hit(page, 38);
  assert.match(await offer(page), /^Your kit uses the standard layout\. Use it\?/);
  assert.match(await status(page), /Hi-hat closed/, 'the walk-through carries on underneath: nothing was accepted');
  assert.deepEqual((await kitPrefs(page)).midiMaps['XKORCE Kit'], { 36: 'kick', 38: 'snare' }, 'only the two pads hit are saved so far');
  await page.evaluate("document.getElementById('kitStdUse').click()");
  const kit = await kitPrefs(page), map = kit.midiMaps['XKORCE Kit'];
  for (const [note, piece] of [[36, 'kick'], [35, 'kick'], [38, 'snare'], [40, 'snare'], [42, 'hihat-closed'], [44, 'hihat-pedal'], [46, 'hihat-open'], [41, 'tom-floor'], [45, 'tom-mid'], [48, 'tom-high'], [49, 'crash'], [51, 'ride']]) assert.equal(map[note], piece, `note ${note} is the ${piece}`);
  assert.equal(new Set(Object.values(map)).size, 10, 'all ten pieces');
  assert.equal(await offer(page), '', 'the offer is gone');
  assert.match(await status(page), /standard layout.*XKORCE Kit/i);
  assert.equal(await page.evaluate("document.getElementById('kitLearn').hidden"), false, 'the walk-through has ended');
  assert.equal(await page.evaluate("document.getElementById('kitLearnStop').hidden"), true);
  // the device now counts as a learned kit: no "new device" line, and a pad plays its piece
  assert.equal(await page.evaluate("document.getElementById('kitNew').hidden"), true);
  await midiNoteOn(page, 'p1', 48);
  assert.match(await page.evaluate("document.getElementById('coach').textContent"), /High tom heard/);
  assert.deepEqual(page.exceptions, []);
});

test('the offer is never taken for the learner: carrying on pad by pad saves exactly what was hit', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  await startLearn(page);
  await hit(page, 36); await hit(page, 38);
  assert.match(await offer(page), /standard layout/);
  await hit(page, 42);
  assert.match(await offer(page), /standard layout/, 'still on offer after a third standard pad');
  await hit(page, 70); // the hi-hat pedal on a note of this kit's own
  assert.equal(await offer(page), '', 'a pad off the standard withdraws the offer');
  assert.equal(await page.evaluate("document.getElementById('kitLearnStop').hidden"), false, 'still walking through');
  assert.deepEqual((await kitPrefs(page)).midiMaps['XKORCE Kit'], { 36: 'kick', 38: 'snare', 42: 'hihat-closed', 70: 'hihat-pedal' });
});

test('accepting after a pedal that sends only CC4 keeps what the walk-through learned about that pedal', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  await startLearn(page);
  await hit(page, 36); await hit(page, 38); await hit(page, 42);
  assert.match(await status(page), /pedal/i);
  await pause();
  await midiSend(page, 'p1', [0xB0, 4, 100]);
  await page.waitFor("(window.__coach.db().prefs.kit.cc4Only || {})['XKORCE Kit'] === true");
  assert.match(await offer(page), /standard layout/);
  await page.evaluate("document.getElementById('kitStdUse').click()");
  assert.equal((await kitPrefs(page)).cc4Only['XKORCE Kit'], true);
});

for (const [name, a, b] of [['neither pad standard', 60, 61], ['the second pad not standard', 36, 61], ['the standard notes on the wrong pads', 38, 36]]) {
  test(`no offer: ${name}`, async (t) => {
    const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
    t.after(() => page.close());
    await startLearn(page);
    await hit(page, a); await hit(page, b);
    assert.match(await status(page), /Hi-hat closed/, 'two pads were taught');
    assert.equal(await offer(page), '');
    assert.equal(await page.evaluate("!!document.getElementById('kitStdUse') && !document.getElementById('kitStdOffer').hidden"), false);
  });
}

// ---- D5 ----
const newLine = (page) => page.evaluate("(() => { const e = document.getElementById('kitNew'); return !e.hidden && e.getBoundingClientRect().height > 0 ? document.getElementById('kitNewText').textContent : ''; })()");

test('drums chosen, an unknown MIDI device appears: one line names it, and its button starts Hit each pad', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  await pickDrums(page);
  assert.equal(await newLine(page), '', 'nothing before a device appears');
  await connectFakeMidi(page, 'p1', 'Mystery Pads');
  await page.waitFor("!document.getElementById('kitNew').hidden");
  assert.match(await newLine(page), /Mystery Pads/);
  assert.equal(await page.evaluate("document.getElementById('kitNewLearn').textContent"), 'Hit each pad');
  await page.evaluate("document.getElementById('kitNewLearn').click()");
  assert.equal(await page.evaluate("!document.getElementById('setupSheet').hidden && !document.getElementById('kitSetup').hidden"), true, 'the kit set-up is open');
  assert.match(await status(page), /Kick/, 'Hit each pad is running, on its first pad');
  assert.equal(await newLine(page), '', 'the line is gone');
  assert.deepEqual(await page.evaluate('window.__coach.db().prefs.kitDevicesSeen'), ['Mystery Pads']);
  // not again for this device, after a reload and a reconnect
  await page.reload();
  await pickDrums(page);
  await connectFakeMidi(page, 'p1', 'Mystery Pads');
  await page.evaluate('new Promise((r) => setTimeout(r, 300))');
  assert.equal(await newLine(page), '', 'shown once per device name');
  assert.deepEqual(page.exceptions, []);
});

test('"Not now" is remembered for that device only', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  await pickDrums(page);
  await connectFakeMidi(page, 'p1', 'Mystery Pads');
  await page.waitFor("!document.getElementById('kitNew').hidden");
  await page.evaluate("document.getElementById('kitNewLater').click()");
  assert.equal(await newLine(page), '');
  assert.equal(await page.evaluate("document.getElementById('setupSheet').hidden || document.getElementById('kitLearnStop').hidden"), true, 'nothing was started');
  await midiAddPort(page, 'p2', 'Second Kit');
  await page.waitFor("!document.getElementById('kitNew').hidden");
  assert.match(await newLine(page), /Second Kit/);
  assert.doesNotMatch(await newLine(page), /Mystery Pads/);
});

test('no line for a device whose pads are learned, nor on an instrument that is not drums', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  await page.evaluate("window.__coach.db().prefs.kit = { midiMaps: { 'XKORCE Kit': { 36: 'kick' } }, learnVersion: 2 }");
  await pickDrums(page);
  await connectFakeMidi(page, 'p1', 'XKORCE Kit');
  await page.evaluate('new Promise((r) => setTimeout(r, 300))');
  assert.equal(await newLine(page), '', 'learned pads: nothing to ask');
  await midiAddPort(page, 'p2', 'Stage Piano');
  await page.waitFor("!document.getElementById('kitNew').hidden");
  await page.evaluate("document.querySelector('#picker button[data-mod=\"kbd\"]').click()");
  assert.equal(await newLine(page), '', 'not on the keyboard');
});

test('the new-device line and "What kind of kit?" are asked one at a time, the device first', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  const ask = () => page.evaluate("!document.getElementById('kitAsk').hidden");
  await pickDrums(page);
  assert.equal(await ask(), true);
  await connectFakeMidi(page, 'p1', 'Mystery Pads');
  await page.waitFor("!document.getElementById('kitNew').hidden");
  assert.equal(await ask(), false, 'one question on the screen');
  await page.evaluate("document.getElementById('kitNewLater').click()");
  assert.equal(await ask(), true, 'then the other, still unanswered');
});
