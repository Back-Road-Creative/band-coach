// "Wait for me" with a backing recording (plan Part C): the recording follows
// the held clock. It plays from each held note to the next one, and only once
// that note is played; a wrong note does not start it. Keyboard over MIDI, so
// the notes are named exactly; keyboard marks are drawn neutral until settled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { chooseFile } from '../helpers/file-chooser.mjs';
import { skipDemo } from '../helpers/songs-demo.mjs';
import { FAKE_MIDI_INIT, midiAddPort } from '../helpers/fake-midi.mjs';
import { writeBackingWav } from '../helpers/backing-wav.mjs';

const dir = mkdtempSync(join(tmpdir(), 'bc-wait-backing-'));
const WAV = join(dir, 'buns-90.wav');
writeBackingWav(WAV, { bpm: 90, beats: 48, leadSec: 1 });

const SPY = `(() => {
  window.__bufStarts = [];
  const orig = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, ...rest) {
    try { window.__bufStarts.push({ when: when || 0, dur: this.buffer ? this.buffer.duration : 0, at: performance.now() }); } catch (e) {}
    return orig.call(this, when, ...rest);
  };
})();`;
const BTN = (label) => `Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const P = (label) => `Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Stretches of the recording (the app's own tones and clicks are much shorter).
const runs = (page) => page.evaluate('window.__bufStarts.filter((s) => s.dur > 0.4)');

test('the backing recording waits with the clock: one stretch per held note, each only once the note is played', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + SPY + "localStorage.setItem('bandcoach.v1', JSON.stringify({ prefs: { mod: 'kbd', waitForMe: true } }));" });
  t.after(() => page.close());
  await midiAddPort(page, 'kbd-1', 'Test keyboard');
  await page.evaluate("window.__coach.setMod('kbd')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()`);
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
  await page.waitFor(`!!${BTN('Add backing track')}`);
  await page.evaluate(`${BTN('Add backing track')}.click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-backing-add input[type=file]')");
  await chooseFile(page, '.panel-songs-backing-add label.file-button', WAV);
  await page.waitFor("((document.querySelector('.panel-songs-backing') || {}).textContent || '').includes('Backing track: buns-90.wav')", { timeoutMs: 60000 });
  await page.evaluate(`${P('Next')}.click()`);
  await skipDemo(page);
  await page.waitFor(`!!${P('Set timing')}`);
  await page.evaluate(`(async () => {
    ${P('Set timing')}.click();
    const t0 = window.__coach.audioNow() + 0.4, spb = 60 / 72;
    for (let i = 0; i < 8; i++) {
      while (window.__coach.audioNow() < t0 + i * spb + 0.01) await new Promise((r) => setTimeout(r, 3));
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    }
  })()`);
  await page.waitFor(`!${P('Set timing')} && !document.querySelector('.panel-songs-backing-tap')`, { timeoutMs: 20000 });
  // Clap the rhythm (no switch: any sound is right there), then the notes in order, to reach the first timed note step.
  assert.equal(await page.evaluate("!!document.getElementById('songsWaitForMe')"), false, 'not offered on "clap the rhythm"');
  const heading = await page.evaluate(`(async () => {
    ${P('Your turn')}.click();
    while (!(document.querySelector('.panel-songs-count') && document.querySelector('.panel-songs-count').textContent.startsWith('Notes heard so far'))) await new Promise((r) => setTimeout(r, 4));
    const start = window.__coach.songsRecordStart(), offs = [0.03, 0.03 + 60 / 90, 0.03 + 120 / 90], midis = [64, 62, 60];
    for (let i = 0; i < 3; i++) {
      while (window.__coach.audioNow() < start + offs[i]) await new Promise((r) => setTimeout(r, 4));
      window.__coach.songsNoteAt(midis[i], offs[i], true);
    }
    await new Promise((r) => setTimeout(r, 120));
    const h = document.querySelector('.panel-songs-practice h4').textContent;
    ${P('Stop and check')} && ${P('Stop and check')}.click();
    return h;
  })()`);
  await page.waitFor(`document.querySelector('.panel-songs-practice h4').textContent !== ${JSON.stringify(heading)}`, { timeoutMs: 15000 });
  await skipDemo(page);
  await page.evaluate(`${P('Your turn')}.click()`);
  await page.waitFor("document.querySelector('.panel-songs-count') && document.querySelector('.panel-songs-count').textContent.startsWith('Notes heard so far')", 10000);
  const pitches = await page.evaluate("document.querySelector('.panel-songs-practice h4').textContent");
  await page.evaluate('[64, 62, 60].forEach((m) => window.__coach.songsNote(m, true))');
  await page.waitFor(`document.querySelector('.panel-songs-practice h4').textContent !== ${JSON.stringify(pitches)}`, { timeoutMs: 15000 });
  await skipDemo(page);
  await page.waitFor(`!!${P('Your turn')}`);
  assert.equal(await page.evaluate("document.getElementById('songsWaitForMe').checked"), true, 'the saved choice, on the timed note step');

  const before = (await runs(page)).length;
  await page.evaluate(`${P('Your turn')}.click()`);
  await page.waitFor("document.querySelector('.panel-songs-count') && document.querySelector('.panel-songs-count').textContent.startsWith('Notes heard so far')", 10000);
  await page.evaluate('(async () => { const s = window.__coach.songsRecordStart(); while (window.__coach.audioNow() < s + 1.2) await new Promise((r) => setTimeout(r, 5)); })()');
  assert.equal((await runs(page)).length, before, 'held on the first note: the recording has not started');
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-waiting').textContent"), 'Waiting for: E4');
  await page.evaluate('window.__coach.songsNote(65, true)'); // F: wrong
  await sleep(500);
  assert.equal((await runs(page)).length, before, 'a wrong note does not start it');
  await page.evaluate('window.__coach.songsNote(64, true)'); // E
  await page.waitFor(`window.__bufStarts.filter((s) => s.dur > 0.4).length > ${before}`, 3000);
  const first = (await runs(page)).slice(before);
  assert.equal(first.length, 1, 'one stretch');
  assert.ok(first[0].dur > 0.6 && first[0].dur < 1.4, 'from the E to the D: one beat of the recording at this step\'s speed, got ' + first[0].dur.toFixed(3));
  await sleep(1500);
  assert.equal((await runs(page)).length - before, 1, 'held again on the D');
  const li = await page.evaluate("document.querySelector('.panel-songs-marks li').dataset.verdict");
  assert.equal(li, 'heard', 'a keyboard mark is neutral until it can no longer change');
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-marks-key [data-key]')).map((e) => [e.dataset.key, e.textContent])"), [['heard', 'Heard']], 'the neutral ring has its word in the key');
  await page.evaluate('window.__coach.songsNote(62, true)'); // D
  await page.waitFor(`window.__bufStarts.filter((s) => s.dur > 0.4).length > ${before + 1}`, 3000);
  const second = (await runs(page)).slice(before);
  assert.ok(Math.abs(second[1].dur - second[0].dur) < 0.05, 'the D to the C: the same one beat');
  await page.evaluate(`${P('Stop and check')}.click()`);
  await page.waitFor("document.querySelector('.panel-songs-marks-final')", 5000);
  const final = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-marks-final li')).map((li) => li.dataset.verdict)");
  assert.deepEqual(final.slice(0, 2), ['on-time', 'on-time'], 'held notes are marked on the note played, not its timing');
  assert.equal(final[2], 'missed');
  assert.match(await page.evaluate("document.querySelector('.panel-songs-assessed').textContent"), /Wait for me was on/, 'timing is "not assessed" on a waiting try, and says why');
  assert.deepEqual(page.exceptions, []);
});
