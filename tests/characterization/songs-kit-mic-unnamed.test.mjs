// Back-Road-Creative/band-coach#638, point 2: with a MIDI kit connected, the
// kit microphone hears the room, and Songs stops counting the mic only from the
// first real MIDI hit. Before that hit (or in a try with none) a sound the mic
// could not name reached the drum judges: judgeOnsets counted it as an extra and
// judgeDrumOrder took it in arrival order. The test browser's fake microphone
// plays beeps the drum classifier hears as onsets it cannot name (piece null).
// Seen on main 3f9a0b1 with Wait for me on: "Notes heard so far" read 3 before
// any hit, and a try with one wrong drum and every other beat skipped failed on
// "Extra hits: Miss (13 more than this step allows)".
// A mic hit with no drum name, heard while a MIDI drum kit is connected, is now
// not counted at all. A connected port is a drum kit when its pads were learned
// (Hit each pad, saved per device name) or it has sent a note on MIDI channel 10;
// a MIDI keyboard beside an acoustic kit is not one, and there the mic counts as
// before, with the microphone's own screen. Named mic hits and an acoustic kit
// with nothing plugged in are unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUES, GM_NOTE, H4, KIT, btn, openDrumSong, toTurn, countedIn } from '../helpers/drum-play.mjs';
import { midiNoteOn } from '../helpers/fake-midi.mjs';

const MIC_LINE = "!!document.querySelector('.panel-songs-mic-limit')";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const heard = (page) => page.evaluate("Number(document.querySelector('.panel-songs-count').textContent.match(/(\\d+)\\s*$/)[1])");
const assessed = (page) => page.evaluate("Array.from(document.querySelectorAll('.panel-songs-assessed li')).map((li) => [li.dataset.dim, li.dataset.state, li.textContent])");
const verdict = (page) => page.evaluate("(document.querySelector('.panel-songs-verdict') || {}).textContent || ''");
// Computer-key hits: not MIDI, so the mic is still counting, as before an e-kit's first MIDI hit.
const keys = (...pieces) => `(${pieces.map((p) => `window.__coach.songsNote(${GM_NOTE[p]}, true, undefined, 'computer-key')`).join(', ')})`;
const FINAL = "!!document.querySelector('.panel-songs-marks-final')";

async function passInOrder(page) {
  await toTurn(page);
  assert.match(await page.evaluate(H4), /^Play the drums in order/);
  const title = await page.evaluate(H4);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await sleep(2500); // the fake microphone's beeps go on through this
  const before = await heard(page);
  for (const pieces of CUES) await page.evaluate(keys(...pieces));
  await page.evaluate(`${btn('Stop and check')}.click()`);
  await page.waitFor(`(${H4}) !== ${JSON.stringify(title)} || ${FINAL}`, 8000);
  return { before, passed: (await page.evaluate(H4)) !== title };
}

async function skipToEnd(page, { wrongFirst = false } = {}) {
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await page.waitFor(`${KIT}.dataset.cue === '0'`, 4000);
  await sleep(2500);
  const before = await heard(page);
  if (wrongFirst) { await page.evaluate(keys('snare')); await sleep(300); } // the wrong drum for the first beat
  for (let i = 0; i < CUES.length; i++) {
    await page.waitFor(`${KIT}.dataset.cue === '${i}' || ${FINAL}`, 4000);
    if (await page.evaluate(FINAL)) break;
    await page.evaluate(`${btn('Skip this one')}.click()`);
  }
  await page.waitFor(FINAL, 8000);
  return before;
}

const extrasLine = async (page) => (await assessed(page)).find(([dim]) => dim === 'extras') || null;

test('Wait for me with a MIDI kit: mic sounds are not heard notes, and one wrong drum with the rest skipped does not fail on extra hits', async (t) => {
  const page = await openDrumSong(t, { midi: true, prefs: { waitForMe: true } });
  assert.equal((await passInOrder(page)).before, 0, 'the in-order step: no mic sound counted before the first drum');
  await toTurn(page);
  assert.match(await page.evaluate(H4), /^Play the beat in time/);
  assert.equal(await skipToEnd(page, { wrongFirst: true }), 0, '"Notes heard so far" reads 0 before any hit');
  const extras = await extrasLine(page);
  assert.ok(!extras || extras[1] !== 'miss', `mic sounds are not extra hits: ${JSON.stringify(extras)}`);
  assert.doesNotMatch(await verdict(page), /extra/i);
  assert.deepEqual(page.exceptions, []);
});

test('Wait for me with a MIDI kit and no hit at all: mic sounds alone are not extra hits', async (t) => {
  const page = await openDrumSong(t, { midi: true, prefs: { waitForMe: true } });
  await passInOrder(page);
  await toTurn(page);
  await skipToEnd(page);
  const extras = await extrasLine(page);
  assert.ok(!extras || extras[1] !== 'miss', `mic sounds are not extra hits: ${JSON.stringify(extras)}`);
  assert.doesNotMatch(await verdict(page), /extra/i);
  assert.deepEqual(page.exceptions, []);
});

test('a learned kit (openDrumSong midi: true) before its first hit: mic sounds before the first drum do not shift the order', async (t) => {
  const page = await openDrumSong(t, { midi: true });
  const { before, passed } = await passInOrder(page);
  assert.equal(before, 0, 'no mic sound counted');
  assert.ok(passed, 'every drum right and in order: the step is passed');
  assert.deepEqual(page.exceptions, []);
});

test('an unlearned port that has sent a channel-10 note is a kit: mic sounds are not counted', async (t) => {
  const page = await openDrumSong(t, { midi: 'unknown' });
  await midiNoteOn(page, 'kit-1', GM_NOTE.kick, 100, 9); // MIDI channel 10, before any try
  const { before, passed } = await passInOrder(page);
  assert.equal(before, 0, 'no mic sound counted');
  assert.ok(passed);
  assert.deepEqual(page.exceptions, []);
});

test('a MIDI keyboard beside an acoustic kit: unnamed mic hits still count, on the microphone\'s screen', async (t) => {
  const page = await openDrumSong(t, { midi: 'unknown' }); // a port never learned and never heard on channel 10
  const { before, passed } = await passInOrder(page);
  assert.ok(before > 0, 'the microphone is the kit, so its sounds count');
  assert.equal(passed, false, 'they take their place in the order, as on an acoustic kit');
  await toTurn(page);
  assert.equal(await page.evaluate(MIC_LINE), true, 'the step says what a microphone cannot tell apart');
  assert.deepEqual(page.exceptions, []);
});

test('a learned kit gets the MIDI screen: no microphone line', async (t) => {
  const page = await openDrumSong(t, { midi: true });
  await passInOrder(page);
  await toTurn(page);
  assert.equal(await page.evaluate(MIC_LINE), false);
  assert.deepEqual(page.exceptions, []);
});

test('control: an acoustic kit (no MIDI) still hears the same mic sounds and judges them as before', async (t) => {
  const page = await openDrumSong(t);
  const { before, passed } = await passInOrder(page);
  assert.ok(before > 0, 'with no MIDI kit the microphone is the kit, so its sounds count');
  assert.equal(passed, false, 'they still take their place in the order, as before');
  assert.deepEqual(page.exceptions, []);
});
