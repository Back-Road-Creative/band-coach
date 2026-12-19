// P3-8: an open song shows one row of plain actions (Edit notes, Play along,
// Export, Share, Save a copy) directly above its practise section; the
// format buttons (MIDI/MusicXML/ABC) move inside Export, and challenges/band
// packs move under an "Assignments" heading. Drives the built page through
// the real file input and real clicks, per the author brief.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { readBandPack } from '../../src/song/band-pack.js';

const htmlPath = HTML_PATH;

const FAKE_BLOB_CAPTURE_INIT = `
  window.__exportedBlobs = [];
  window.__downloads = [];
  const realCreateObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (blob) => { window.__exportedBlobs.push(blob); return realCreateObjectURL(blob); };
  const realClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) window.__downloads.push(this.download);
    return realClick.call(this);
  };
`;

async function openHotCrossBuns(page) {
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate(
    "Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()"
  );
  await page.waitFor("document.querySelectorAll('.panel-songs-song-actions button').length > 0");
}

test('an open song shows one row of named actions', async (t) => {
  const page = await launchPage(htmlPath);
  t.after(() => page.close());

  await openHotCrossBuns(page);

  const actionTexts = await page.evaluate(
    "Array.from(document.querySelectorAll('.panel-songs-song-actions button')).map(b => b.textContent)"
  );
  // P3-9 adds Print; the SVG sheet download follows it. Gap 2 adds "Add backing track" after Play along.
  assert.deepEqual(actionTexts, ['Edit notes', 'Play along', 'Add backing track', 'Export', 'Share', 'Save a copy', 'Print', 'Download sheet (SVG)']);

  const practiceVisible = await page.evaluate("document.querySelector('.panel-songs-practice').hidden === false");
  assert.ok(practiceVisible, 'the practice section is visible below the action row');
});

test('format buttons appear only inside Export', async (t) => {
  const page = await launchPage(htmlPath);
  t.after(() => page.close());

  await openHotCrossBuns(page);

  const beforeCount = await page.evaluate("document.querySelectorAll('.panel-songs-export').length");
  assert.equal(beforeCount, 0, 'no export controls exist before Export is pressed');

  await page.evaluate(
    "Array.from(document.querySelectorAll('.panel-songs-song-actions button')).find(b => b.textContent === 'Export').click()"
  );
  await page.waitFor("document.querySelectorAll('.panel-songs-export button').length > 0");

  const formatTexts = await page.evaluate(
    "Array.from(document.querySelectorAll('.panel-songs-export button')).map(b => b.textContent)"
  );
  assert.deepEqual(formatTexts, ['MIDI', 'MusicXML', 'ABC']);
});

test('Save a copy adds a second song', async (t) => {
  const page = await launchPage(htmlPath);
  t.after(() => page.close());

  await openHotCrossBuns(page);

  const rowCountBefore = await page.evaluate("document.querySelectorAll('.panel-songs-row').length");

  await page.evaluate(
    "Array.from(document.querySelectorAll('.panel-songs-song-actions button')).find(b => b.textContent === 'Save a copy').click()"
  );
  await page.waitFor(
    "Array.from(document.querySelectorAll('.panel-songs-row button')).some(b => b.textContent === 'Hot Cross Buns (copy)')"
  );

  const rowCountAfter = await page.evaluate("document.querySelectorAll('.panel-songs-row').length");
  assert.equal(rowCountAfter, rowCountBefore + 1, 'the copy adds exactly one row');

  // Reopen the panel (re-runs refreshList against the persisted library)
  // rather than reloading the whole page -- the copy lives in IndexedDB,
  // which the fresh page load in a NEW browser context below would not see
  // anyway, so re-showing the panel is the real "it is still there" proof.
  await page.evaluate("window.__coach.openPanel('history')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor(
    "Array.from(document.querySelectorAll('.panel-songs-row button')).some(b => b.textContent === 'Hot Cross Buns (copy)')"
  );
});

test('Share downloads a band pack of this one song', async (t) => {
  const page = await launchPage(htmlPath, { initScript: FAKE_BLOB_CAPTURE_INIT });
  t.after(() => page.close());

  await openHotCrossBuns(page);

  await page.evaluate(
    "Array.from(document.querySelectorAll('.panel-songs-song-actions button')).find(b => b.textContent === 'Share').click()"
  );
  await page.waitFor('window.__exportedBlobs.length > 0');

  const download = await page.evaluate('window.__downloads[window.__downloads.length - 1]');
  assert.ok(download.endsWith('.bandpack'), 'the download name ends with .bandpack: ' + download);

  const dataUrl = await page.evaluate(`
    (async () => {
      const buf = await window.__exportedBlobs[window.__exportedBlobs.length - 1].arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    })()
  `);
  const bytes = new Uint8Array(Buffer.from(dataUrl, 'base64'));
  const pack = readBandPack(bytes);
  assert.equal(pack.songs.length, 1, 'the shared pack holds exactly the one song');
  assert.equal(pack.songs[0].title, 'Hot Cross Buns');
});

test('Challenges and band packs live under Assignments', async (t) => {
  const page = await launchPage(htmlPath);
  t.after(() => page.close());

  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");

  const layout = await page.evaluate(`
    (() => {
      const section = document.querySelector('.panel-songs-assignments');
      if (!section) return null;
      return {
        firstChildIsHeading: section.firstElementChild && section.firstElementChild.tagName === 'H3'
          && section.firstElementChild.textContent === 'Assignments',
        hasChallengeInput: !!section.querySelector('#challengeTitleInput'),
        hasShareButton: Array.from(section.querySelectorAll('button')).some((b) => b.textContent === 'Share with your band'),
      };
    })()
  `);
  assert.ok(layout, 'a .panel-songs-assignments section exists');
  assert.ok(layout.firstChildIsHeading, "the Assignments heading is the section's first child");
  assert.ok(layout.hasChallengeInput, '#challengeTitleInput lives under Assignments');
  assert.ok(layout.hasShareButton, 'Share with your band lives under Assignments');
});

test('the song list has no per-row format buttons', async (t) => {
  const page = await launchPage(htmlPath);
  t.after(() => page.close());

  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");

  const rowExportCount = await page.evaluate("document.querySelectorAll('.panel-songs-row .panel-songs-export').length");
  assert.equal(rowExportCount, 0, 'no row carries its own export controls any more');
});

// P3-9: Print lays out and draws the open song's notation into a hidden sheet, then calls
// window.print() the same way "Print this week's report" does (src/ui/history.js) -- headless
// Chromium has no real print pipeline, so window.print is replaced with a fake before the page's
// own script runs (same pattern as w-history-print.test.mjs).
const FAKE_SONG_PRINT_INIT = `
  window.__printed = false;
  window.print = () => {
    window.__printed = true;
    window.__printedWithClass = document.body.classList.contains('printing-song');
  };
`;

test('Print draws the song and calls print', async (t) => {
  const page = await launchPage(htmlPath, { initScript: FAKE_SONG_PRINT_INIT });
  t.after(() => page.close());

  await openHotCrossBuns(page);

  await page.evaluate(
    "Array.from(document.querySelectorAll('.panel-songs-song-actions button')).find(b => b.textContent === 'Print').click()"
  );
  await page.waitFor('window.__printed === true');

  assert.equal(await page.evaluate('window.__printed'), true);
  assert.equal(await page.evaluate('window.__printedWithClass'), true, 'body.printing-song was set while window.print() ran');

  const canvasWidth = await page.evaluate("(document.querySelector('.songs-print-sheet canvas') || {}).width");
  assert.ok(canvasWidth > 0, 'the song sheet canvas was drawn with a real width: ' + canvasWidth);

  // print mode ends when the (faked) print dialog closes, same as report mode.
  await page.evaluate("window.dispatchEvent(new Event('afterprint'))");
  assert.equal(await page.evaluate("document.body.classList.contains('printing-song')"), false, 'song print mode must end after printing');
});

test('Download sheet (SVG) saves the open song as a parseable SVG named for it', async (t) => {
  const page = await launchPage(htmlPath, { initScript: FAKE_BLOB_CAPTURE_INIT });
  t.after(() => page.close());

  await openHotCrossBuns(page);
  await page.evaluate(
    "Array.from(document.querySelectorAll('.panel-songs-song-actions button')).find(b => b.textContent === 'Download sheet (SVG)').click()"
  );
  await page.waitFor('window.__exportedBlobs.length > 0');

  const download = await page.evaluate('window.__downloads[window.__downloads.length - 1]');
  assert.equal(download, 'Hot_Cross_Buns.svg');

  const result = await page.evaluate(`
    (async () => {
      const blob = window.__exportedBlobs[window.__exportedBlobs.length - 1];
      const text = await blob.text();
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      const root = doc.documentElement;
      const groups = Array.from(root.querySelectorAll('g.row'));
      return {
        type: blob.type,
        rootName: root.localName,
        parseError: doc.querySelector('parsererror') !== null,
        title: (root.querySelector('title') || {}).textContent,
        desc: (root.querySelector('desc') || {}).textContent,
        rows: groups.length,
        rowsWithShapes: groups.filter(g => g.querySelector('path, line')).length,
      };
    })()
  `);
  assert.equal(result.type, 'image/svg+xml');
  assert.equal(result.rootName, 'svg');
  assert.equal(result.parseError, false, 'the file parses as XML');
  assert.equal(result.title, 'Hot Cross Buns');
  assert.ok(result.desc && result.desc.length > 0, 'the description names the instrument/part');
  assert.ok(result.rows > 0, 'at least one row is drawn');
  assert.equal(result.rowsWithShapes, result.rows, 'every row has at least one path or line');
});
