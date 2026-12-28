// The words on the marks (src/ui/songs/try-marks.js) say what was judged. A step that is not timed
// ("Play the drums in order, any speed") and a cue held by Wait for me are judged on the right drum
// or note in the right order, not timing, so their good mark reads "Right", never "On time": in the
// row, the key under it and the line naming the newest mark. A timed step keeps "On time".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUES, GM_NOTE, H4, btn, openDrumSong, toTurn, countedIn, stampOnBeat } from '../helpers/drum-play.mjs';

const hit = (...pieces) => `(${pieces.map((p) => `window.__coach.songsNote(${GM_NOTE[p]}, true)`).join(', ')})`;
const WORDS = `(() => {
  const box = document.querySelector('.panel-songs-marks-box:not(.panel-songs-marks-final)');
  return {
    last: (box.querySelector('.panel-songs-mark-last') || {}).textContent || '',
    key: Array.from(box.querySelectorAll('.panel-songs-marks-key [data-key]')).map((k) => k.textContent),
    first: box.querySelector('.panel-songs-marks li').getAttribute('aria-label'),
  };
})()`;
const FINAL_KEY = "Array.from(document.querySelectorAll('.panel-songs-marks-final .panel-songs-marks-key [data-key]')).map((k) => k.textContent)";

test('the untimed in-order step marks a right beat "Right", live and in the result', async (t) => {
  const page = await openDrumSong(t, { mode: 'rehearse', midi: true });
  await toTurn(page);
  assert.match(await page.evaluate(H4), /^Play the drums in order/);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await page.evaluate(hit(...CUES[0]));
  await page.waitFor("(document.querySelector('.panel-songs-mark-last') || {}).textContent", 3000);
  const words = await page.evaluate(WORDS);
  assert.equal(words.last, 'Right');
  assert.deepEqual(words.key, ['Right']);
  assert.equal(words.first, 'Note 1: Right');
  await page.evaluate(hit(...CUES[2]));
  await page.evaluate(`${btn('Stop and check')}.click()`);
  await page.waitFor("document.querySelector('.panel-songs-marks-final')", 5000);
  const key = await page.evaluate(FINAL_KEY);
  assert.ok(key.includes('Right') && !key.includes('On time'), 'the result key: ' + key.join(', '));
  assert.deepEqual(page.exceptions, []);
});

test('under Wait for me a held cue played right is marked "Right"; without it, "On time"', async (t) => {
  for (const waitForMe of [true, false]) {
    const page = await openDrumSong(t, { mode: 'rehearse', midi: true, prefs: waitForMe ? { waitForMe: true } : {} });
    await toTurn(page);
    await page.evaluate(`${btn('Your turn')}.click()`);
    await countedIn(page);
    for (const pieces of CUES) await page.evaluate(hit(...pieces));
    await page.evaluate(`${btn('Stop and check')}.click()`);
    await page.waitFor(`!(${H4}).startsWith('Play the drums in order')`, 8000);
    await toTurn(page);
    await page.evaluate(`${btn('Your turn')}.click()`);
    await countedIn(page);
    // Stamped on the first beat itself, so a busy machine cannot make it late.
    await stampOnBeat(page, CUES[0], 0);
    await page.waitFor("(document.querySelector('.panel-songs-mark-last') || {}).textContent", 3000);
    const words = await page.evaluate(WORDS);
    const want = waitForMe ? 'Right' : 'On time';
    assert.equal(words.last, want, 'wait ' + waitForMe);
    assert.deepEqual(words.key, [want], 'wait ' + waitForMe);
    assert.equal(words.first, 'Note 1: ' + want, 'wait ' + waitForMe);
    assert.deepEqual(page.exceptions, []);
  }
});

// Issue 719 (the weekly run on Chrome beta, 2026-12-28: 'Extra' !== 'On time' in the test above).
// The live marks judge only the hits the audio clock has reached, as a real hit always is; a hit
// stamped ahead of the clock is no cue's hit yet, so the line naming the newest mark reads "Extra"
// until the clock gets there. The app starts listening on a timer, and the audio clock can be a few
// milliseconds behind it, so a test that stamped a hit on beat one the moment listening began could
// read that "Extra". stampOnBeat waits for the clock first. Here the hit is on the second beat, half
// a second ahead of the clock when it is asked for, so without that wait this fails every time.
test('a hit stamped on a beat is marked once the audio clock reaches that beat, never as an extra', async (t) => {
  const page = await openDrumSong(t, { mode: 'rehearse', midi: true });
  await toTurn(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  for (const pieces of CUES) await page.evaluate(hit(...pieces));
  await page.evaluate(`${btn('Stop and check')}.click()`);
  await page.waitFor(`!(${H4}).startsWith('Play the drums in order')`, 8000);
  await toTurn(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await stampOnBeat(page, CUES[1], 0.5);
  await page.waitFor("(document.querySelector('.panel-songs-mark-last') || {}).textContent", 3000);
  assert.equal((await page.evaluate(WORDS)).last, 'On time');
  assert.deepEqual(page.exceptions, []);
});
