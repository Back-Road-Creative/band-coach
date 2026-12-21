// Gap 2 journeys (docs/journeys.md "Backing tracks"): a real person's clicks through the built page.
//   J-B1  add a backing recording to a song -> the lesson lines up with it, plays it under the
//         try at the step's speed, and judges on the recording's own tempo (90 bpm here, against
//         a 100 bpm chart).
//   J-B2  remove it -> back to the app's own sound.
//   J-B4  a microphone instrument cannot start a try until the mic check passes.
//   J-B5  no timing set for this output device -> asked for before the try starts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { chooseFile } from '../helpers/file-chooser.mjs';
import { skipDemo } from '../helpers/songs-demo.mjs';
import { FAKE_MIDI_INIT, midiAddPort } from '../helpers/fake-midi.mjs';
import { writeBackingWav } from '../helpers/backing-wav.mjs';
import { writePluckWav } from '../helpers/pluck-wav.mjs';

const dir = mkdtempSync(join(tmpdir(), 'bc-backing-'));
const WAV = join(dir, 'buns-90.wav');
writeBackingWav(WAV, { bpm: 90, beats: 48, leadSec: 1 });
const SILENT = join(dir, 'silent.wav');
writePluckWav(SILENT, new Float32Array(44100 * 4), 44100);

// Every AudioBufferSourceNode start, so a test can see the recording being played (and when).
const SPY = `(() => {
  window.__bufStarts = [];
  const orig = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, ...rest) {
    try { window.__bufStarts.push({ when: when || 0, dur: this.buffer ? this.buffer.duration : 0 }); } catch (e) {}
    return orig.call(this, when, ...rest);
  };
})();`;

const BTN = (label) => `Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const PRACTICE_BTN = (label) => `Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const backingText = "(document.querySelector('.panel-songs-backing') || {}).textContent || ''";
const statusText = "(document.querySelector('#status') || document.querySelector('[role=status]') || {}).textContent || ''";

async function openSong(page, mod, title) {
  await page.evaluate(`window.__coach.setMod('${mod}')`);
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === ${JSON.stringify(title)}).click()`);
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
}

async function addBacking(page, file) {
  await page.waitFor(`!!${BTN('Add backing track')}`);
  await page.evaluate(`${BTN('Add backing track')}.click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-backing-add input[type=file]')");
  await chooseFile(page, '.panel-songs-backing-add label.file-button', file);
  await page.waitFor("(document.querySelector('.panel-songs-backing-add [role=status]') || {}).textContent.includes('backing track')", { timeoutMs: 60000 });
}

// Presses Space on each of the eight calibration clicks, read off the app's own audio clock.
async function setTiming(page) {
  await page.waitFor(`!!${PRACTICE_BTN('Set timing')}`);
  await page.evaluate(`(async () => {
    ${PRACTICE_BTN('Set timing')}.click();
    const t0 = window.__coach.audioNow() + 0.4, spb = 60 / 72;
    for (let i = 0; i < 8; i++) {
      while (window.__coach.audioNow() < t0 + i * spb + 0.01) await new Promise((r) => setTimeout(r, 3));
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    }
  })()`);
  await page.waitFor(`!${PRACTICE_BTN('Set timing')} && !document.querySelector('.panel-songs-backing-tap')`, { timeoutMs: 20000 });
}

test('J-B1 + J-B5: a backing recording leads the lesson, timing is asked for first, and judging follows the recording', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + SPY });
  t.after(() => page.close());
  await midiAddPort(page, 'kbd-1', 'Test keyboard');
  await openSong(page, 'kbd', 'Hot Cross Buns');
  await addBacking(page, WAV);

  await page.waitFor(`(${backingText}).includes('Backing track: buns-90.wav')`, { timeoutMs: 60000 });
  const bar1 = await page.evaluate(`(${backingText}).match(/Bar 1 starts (\\d+):(\\d+\\.\\d+)/)`);
  assert.ok(bar1, 'the bar 1 line is shown');
  const bar1Sec = Number(bar1[1]) * 60 + Number(bar1[2]);
  assert.ok(Math.abs(bar1Sec - 1.0) < 0.05, 'bar 1 lands on the first downbeat (1.00 s), got ' + bar1Sec);

  // Listen step: "Play it" plays the recording, not the app's tones.
  const before = await page.evaluate('window.__bufStarts.length');
  await page.evaluate(`${PRACTICE_BTN('Play it')}.click()`);
  await page.waitFor(`window.__bufStarts.length > ${before}`);
  const demo = await page.evaluate('window.__bufStarts[window.__bufStarts.length - 1]');
  assert.ok(demo.dur > 2, 'a stretch of the recording played (' + demo.dur.toFixed(2) + ' s)');

  await page.evaluate(`${PRACTICE_BTN('Next')}.click()`);
  await skipDemo(page);
  await page.waitFor(`!!${PRACTICE_BTN('Your turn')}`);

  // J-B5: no timing for this output yet -> the try does not start.
  await page.evaluate(`${PRACTICE_BTN('Your turn')}.click()`);
  await page.waitFor(`!!${PRACTICE_BTN('Set timing')}`);
  assert.equal(await page.evaluate(`!!${PRACTICE_BTN('Stop and check')}`), false, 'no try started without timing');

  await setTiming(page);

  // The try: the recording starts on the phrase's downbeat, at full speed, and the notes are
  // played on the recording's 90 bpm beat (0.667 s apart), not the chart's 100 bpm.
  const startsBefore = await page.evaluate('window.__bufStarts.length');
  const result = await page.evaluate(`(async () => {
    ${PRACTICE_BTN('Your turn')}.click();
    while (!(document.querySelector('.panel-songs-count') && document.querySelector('.panel-songs-count').textContent.startsWith('Notes heard so far'))) await new Promise((r) => setTimeout(r, 4));
    const start = window.__coach.songsRecordStart();
    const offs = [0.03, 0.03 + 60 / 90, 0.03 + 120 / 90];
    const midis = [64, 62, 60];
    for (let i = 0; i < 3; i++) {
      while (window.__coach.audioNow() < start + offs[i]) await new Promise((r) => setTimeout(r, 4));
      window.__coach.songsNoteAt(midis[i], offs[i], true);
    }
    await new Promise((r) => setTimeout(r, 120));
    const heading = document.querySelector('.panel-songs-practice h4').textContent;
    ${PRACTICE_BTN('Stop and check')} && ${PRACTICE_BTN('Stop and check')}.click();
    return { start, heading };
  })()`);
  const starts = await page.evaluate(`window.__bufStarts.slice(${startsBefore}).filter((s) => s.dur > 2.2)`);
  assert.ok(starts.length >= 1, 'the recording played under the try');
  assert.ok(Math.abs(starts[0].when - result.start) < 0.02, 'it started on the phrase downbeat: ' + starts[0].when + ' vs ' + result.start);
  // phrase 1 is one 4/4 bar (plus the final half note) at 90 bpm: about 2.67 s.
  assert.ok(Math.abs(starts[0].dur - 4 * 60 / 90) < 0.15, 'one bar of the recording at full speed, got ' + starts[0].dur.toFixed(3) + ' s');

  await page.waitFor(`document.querySelector('.panel-songs-practice h4').textContent !== ${JSON.stringify(result.heading)}`, { timeoutMs: 15000 });
  assert.deepEqual(page.exceptions, []);
});

test('J-B2: removing the backing track brings back the app\'s own sound', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + SPY });
  t.after(() => page.close());
  await midiAddPort(page, 'kbd-1', 'Test keyboard');
  await openSong(page, 'kbd', 'Hot Cross Buns');
  await addBacking(page, WAV);
  await page.waitFor(`(${backingText}).includes('Backing track: buns-90.wav')`, { timeoutMs: 60000 });

  await page.evaluate(`${BTN('Remove backing track')}.click()`);
  await page.waitFor("!document.querySelector('.panel-songs-backing')");
  assert.equal(await page.evaluate(`!!${BTN('Add backing track')}`), true, 'the header offers to add one again');
  // The app's own reference tones are short buffers too; only a stretch of the recording runs past 2.2 s.
  const before = await page.evaluate('window.__bufStarts.filter((s) => s.dur > 2.2).length');
  await page.evaluate(`${PRACTICE_BTN('Play it')}.click()`);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(await page.evaluate('window.__bufStarts.filter((s) => s.dur > 2.2).length'), before, 'no recording played');
  assert.deepEqual(page.exceptions, []);
});

test('J-B4: a microphone instrument needs the microphone check before playing along', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: SPY, fakeAudioFile: SILENT });
  t.after(() => page.close());
  await openSong(page, 'gtr', 'Hot Cross Buns');
  await addBacking(page, WAV);
  await page.waitFor(`(${backingText}).includes('Backing track: buns-90.wav')`, { timeoutMs: 60000 });
  await page.evaluate(`${PRACTICE_BTN('Next')}.click()`);
  await skipDemo(page);
  await setTiming(page);

  await page.waitFor(`!!${PRACTICE_BTN('Check the microphone')}`);
  await page.waitFor(`!!${PRACTICE_BTN('Your turn')}`);
  await page.evaluate(`${PRACTICE_BTN('Your turn')}.click()`);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await page.evaluate(`!!${PRACTICE_BTN('Stop and check')}`), false, 'no try started before the microphone check');

  await page.evaluate(`${PRACTICE_BTN('Check the microphone')}.click()`);
  await page.waitFor(`!${PRACTICE_BTN('Check the microphone')} && !${PRACTICE_BTN('Listening… stay quiet')}`, { timeoutMs: 15000 });
  await page.evaluate(`${PRACTICE_BTN('Your turn')}.click()`);
  await page.waitFor(`!!${PRACTICE_BTN('Stop and check')}`, { timeoutMs: 10000 });
  assert.deepEqual(page.exceptions, []);
});

test('a recording that is not audio is refused before anything is stored', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  const txt = join(dir, 'notes.txt');
  writeFileSync(txt, 'not audio');
  await openSong(page, 'kbd', 'Hot Cross Buns');
  await page.evaluate(`${BTN('Add backing track')}.click()`);
  await chooseFile(page, '.panel-songs-backing-add label.file-button', txt);
  await page.waitFor("(document.querySelector('.panel-songs-backing-add [role=status]') || {}).textContent.includes('is not a recording')");
  assert.equal(await page.evaluate(`!!${BTN('Remove backing track')}`), false, 'nothing was kept');
  assert.equal(await page.evaluate(`!!${BTN('Add backing track')}`), true);
  assert.deepEqual(page.exceptions, []);
});

test('J-B6: the backing track is still there after a reload, also for a song opened at once', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + SPY });
  t.after(() => page.close());
  await midiAddPort(page, 'kbd-1', 'Test keyboard');
  await openSong(page, 'kbd', 'Hot Cross Buns');
  await addBacking(page, WAV);
  await page.waitFor(`(${backingText}).includes('Backing track: buns-90.wav')`, { timeoutMs: 60000 });
  await page.reload();
  await midiAddPort(page, 'kbd-1', 'Test keyboard');
  // Opened straight away, before the panel has read its list of backing tracks.
  await openSong(page, 'kbd', 'Hot Cross Buns');
  await page.waitFor(`(${backingText}).includes('Backing track: buns-90.wav')`, { timeoutMs: 60000 });
  assert.deepEqual(page.exceptions, []);
});
