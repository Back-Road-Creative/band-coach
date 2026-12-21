// "Include backing recordings (larger file)" (Gap 2 follow-up), through the real page: with the box
// clear the backup file holds no recordings (as before); ticked, the song's recording goes in, and
// restoring that file into a page without it puts the track back under the song.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { chooseFile } from '../helpers/file-chooser.mjs';
import { axeSource, scan } from '../helpers/journey.mjs';
import { writeBackingWav } from '../helpers/backing-wav.mjs';

const dir = mkdtempSync(join(tmpdir(), 'bc-backup-backings-'));
const WAV = join(dir, 'buns-band.wav');
writeBackingWav(WAV, { bpm: 90, beats: 48, leadSec: 1 });
const CAPTURE = `(() => {
  window.__downloads = []; const blobs = new Map(); const make = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (b) => { const u = make(b); blobs.set(u, b); return u; };
  HTMLAnchorElement.prototype.click = function () { const b = blobs.get(this.href); if (this.download && b) b.text().then((text) => window.__downloads.push({ name: this.download, text })); };
  window.confirm = () => true;
})();`;
const BTN = (label) => `Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const backingLine = "((document.querySelector('.panel-songs-backing') || {}).textContent || '')";

async function openBuns(page) {
  await page.evaluate("window.__coach.setMod('kbd')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor(`!!${BTN('Add backing track')} || !!${BTN('Backing track')}`);
}

async function saveBackup(page) {
  const before = await page.evaluate('window.__downloads.length');
  await page.evaluate("document.getElementById('backupSaveBtn').click()");
  await page.waitFor(`window.__downloads.length > ${before}`);
  return JSON.parse((await page.evaluate('window.__downloads'))[before].text);
}

test('a backup holds the backing recording only when asked, and restores it under its song', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: CAPTURE });
  t.after(() => page.close());
  await openBuns(page);
  await page.evaluate(`${BTN('Add backing track')}.click()`);
  await chooseFile(page, '.panel-songs-backing-add label.file-button', WAV);
  await page.waitFor(`${backingLine}.includes('Backing track: buns-band.wav')`, { timeoutMs: 60000 });

  assert.equal(await page.evaluate("document.getElementById('backupIncludeBackings').checked"), false, 'off by default');
  const plain = await saveBackup(page);
  assert.equal('backings' in plain, false, 'box clear: no recordings in the file');

  await page.evaluate("document.getElementById('backupIncludeBackings').click()");
  const full = await saveBackup(page);
  assert.equal(full.backings.length, 1);
  assert.equal(full.backings[0].songId, 'hot-cross-buns');
  assert.equal(full.backings[0].name, 'buns-band.wav');
  await page.evaluate(axeSource);
  await scan(page, 'Settings with the backup options');

  // Remove the track, then restore the file: it comes back under the song.
  await openBuns(page);
  await page.evaluate(`${BTN('Backing track')}.click()`);
  await page.waitFor(`!!${BTN('Remove backing track')}`);
  await page.evaluate(`${BTN('Remove backing track')}.click()`);
  await page.waitFor("!document.querySelector('.panel-songs-backing')");
  const file = join(dir, 'with-recordings.json');
  writeFileSync(file, JSON.stringify(full));
  await page.setFileInput('#backupRestoreInput', file);
  await page.waitFor("/Backup restored/.test(document.getElementById('coach').textContent)", { timeoutMs: 30000 });
  await openBuns(page);
  await page.waitFor(`${backingLine}.includes('Backing track: buns-band.wav')`, { timeoutMs: 60000 });
  assert.deepEqual(page.exceptions, []);
});
