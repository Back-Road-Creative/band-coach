// Play Along -> a song's backing track (Gap 2 follow-up): a learner who already opened a recording
// in Play Along keeps it as a song's backing track without picking the file again. The list shows
// the same songs Songs does; the store goes through the same checks Songs uses
// (src/song/backing-attach.js), and the learner lands in that song's lesson with the track.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { axeSource, scan } from '../helpers/journey.mjs';
import { writeBackingWav } from '../helpers/backing-wav.mjs';

const dir = mkdtempSync(join(tmpdir(), 'bc-pa-backing-'));
const WAV = join(dir, 'buns-band.wav');
writeBackingWav(WAV, { bpm: 90, beats: 48, leadSec: 1 });
const SHORT = join(dir, 'too-short.wav');
writeBackingWav(SHORT, { bpm: 90, beats: 6, leadSec: 1 });
const BTN = (label) => `Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const USE = "Use as a song's backing track";

async function openInPlayAlong(page, file) {
  await page.evaluate("window.__coach.setMod('kbd')");
  await page.evaluate("window.__coach.openPanel('playalong')");
  await page.setFileInput('#paFileInput', file);
  await page.waitFor("document.getElementById('paResults') && !document.getElementById('paResults').hidden", { timeoutMs: 30000 });
}

test('a recording opened in Play Along becomes a song\'s backing track, and the lesson opens with it', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openInPlayAlong(page, WAV);
  await page.evaluate(`${BTN(USE)}.click()`);
  await page.waitFor(`!!${BTN('Hot Cross Buns')}`);
  // The picker lists the same built-in songs Songs shows for this instrument.
  const titles = await page.evaluate("Array.from(document.querySelectorAll('.pa-backing-list button')).map((b) => b.textContent)");
  assert.ok(titles.includes('Mary Had a Little Lamb'), JSON.stringify(titles));
  await page.evaluate(axeSource);
  await scan(page, 'Play Along with the song picker open');

  await page.evaluate(`${BTN('Hot Cross Buns')}.click()`);
  await page.waitFor("window.__coach.panelOpen() === 'songs'", { timeoutMs: 30000 });
  await page.waitFor("((document.querySelector('.panel-songs-backing') || {}).textContent || '').includes('Backing track: buns-band.wav')", { timeoutMs: 60000 });
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-practice h4') !== null"), true);
  assert.deepEqual(page.exceptions, []);
});

test('a recording that does not cover the song is refused in Play Along and nothing is kept', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openInPlayAlong(page, SHORT);
  await page.evaluate(`${BTN(USE)}.click()`);
  await page.waitFor(`!!${BTN('Hot Cross Buns')}`);
  await page.evaluate(`${BTN('Hot Cross Buns')}.click()`);
  await page.waitFor("((document.querySelector('#paBackingPick [role=status]') || {}).textContent || '').includes('ends before the chart')", { timeoutMs: 30000 });
  assert.equal(await page.evaluate("window.__coach.panelOpen()"), 'playalong', 'stays in Play Along');
  // Songs has no track for the song.
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor(`!!${BTN('Add backing track')}`);
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-backing')"), false);
  assert.deepEqual(page.exceptions, []);
});
