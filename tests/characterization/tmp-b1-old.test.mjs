// The words on the marks (src/ui/songs/try-marks.js) say what was judged. A step that is not timed
// ("Play the drums in order, any speed") and a cue held by Wait for me are judged on the right drum
// or note in the right order, not timing, so their good mark reads "Right", never "On time": in the
// row, the key under it and the line naming the newest mark. A timed step keeps "On time".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUES, GM_NOTE, H4, btn, openDrumSong, toTurn, countedIn } from '../helpers/drum-play.mjs';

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
    await page.evaluate(`(${CUES[0].map((p) => `window.__coach.songsNoteAt(${GM_NOTE[p]}, 0, true)`).join(', ')})`);
    await page.waitFor("(document.querySelector('.panel-songs-mark-last') || {}).textContent", 3000);
    const words = await page.evaluate(WORDS);
    const want = waitForMe ? 'Right' : 'On time';
    assert.equal(words.last, want, 'wait ' + waitForMe);
    assert.deepEqual(words.key, [want], 'wait ' + waitForMe);
    assert.equal(words.first, 'Note 1: ' + want, 'wait ' + waitForMe);
    assert.deepEqual(page.exceptions, []);
  }
});
