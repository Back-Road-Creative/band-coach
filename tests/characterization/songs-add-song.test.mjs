// The Songs screen's Add a song place, at phone size (390x844):
// - a short "Play a real song" guide right with the Add a song button: which files bring a real
//   song in (every extension it names really imports) and where such files come from, no website;
// - opened, it says "Add a song" once; a file comes first, as one clear button with one plain line
//   naming the kinds (not a list of extensions); the recorder second, with no "Or" and no empty
//   space before Record; the "more than one note at a time" box says it is for a recording (it only
//   changes how a recording is written down) and stays on one line, inside the screen, with its box;
// - its file picker and the backing-track picker are the app's own buttons, not the browser's
//   unstyled control, and stay reachable by keyboard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';
import { classifyAddFile } from '../../src/ui/songs/add-source.js';

async function openSongs(page) {
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
}
const shown = (sel) => `Array.from(document.querySelectorAll(${JSON.stringify(sel)})).filter((e) => e.offsetParent !== null || (e.getBoundingClientRect().height > 0))`;

test('the Play a real song guide sits with Add a song and names only files that import', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openSongs(page);
  const guide = await page.evaluate("(() => { const g = document.querySelector('.add-song-row .panel-songs-real'); return g && g.offsetParent !== null ? g.textContent : null; })()");
  assert.ok(guide, 'shown in the Add a song row');
  assert.match(guide, /^Play a real song/);
  for (const word of ['Guitar Pro', 'MusicXML', 'MIDI', 'ABC', 'Add a song', 'tab or sheet music']) assert.ok(guide.includes(word), 'names ' + word + ': ' + guide);
  const exts = guide.match(/\.[a-z0-9]+(?=[,) ])/g) || [];
  assert.ok(exts.length >= 5, 'names the extensions: ' + exts.join(' '));
  for (const ext of exts) assert.equal(classifyAddFile('song' + ext, '').kind, 'notation', ext + ' really imports');
  assert.doesNotMatch(guide, /https?:|www\.|\.com\b|\.org\b/, 'no website named');
  assert.deepEqual(page.exceptions, []);
});

test('Add a song: said once, a file first as one button, the recorder second with no gap', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openSongs(page);
  await page.evaluate("document.querySelector('.add-song-row button').click()");
  await page.waitFor("!document.querySelector('.add-song-section').hidden");
  const l = await page.evaluate(`(() => {
    const sec = document.querySelector('.add-song-section'), r = (e) => e.getBoundingClientRect();
    const said = Array.from(document.querySelectorAll('#panelHost *')).filter((e) => e.children.length === 0 && e.textContent.trim() === 'Add a song' && e.offsetParent !== null).length;
    const pick = sec.querySelector('label.file-button[for="songsFileInput"]'), input = document.getElementById('songsFileInput');
    const mic = sec.querySelector('.panel-songs-mic h4'), rec = sec.querySelector('.panel-songs-record-btn'), bpm = sec.querySelector('.panel-songs-bpm-row');
    const poly = sec.querySelector('label[for="songsPolyphonic"]'), box = document.getElementById('songsPolyphonic');
    return {
      said, pickText: pick && pick.textContent.trim(), inputInPick: !!pick && pick.contains(input), inputBox: [r(input).width, r(input).height],
      pickLooksLikeButton: !!pick && getComputedStyle(pick).borderStyle !== 'none' && r(pick).height >= 30,
      kinds: (sec.querySelector('.panel-songs-file-kinds') || {}).textContent || '',
      fileFirst: !!pick && !!mic && r(pick).top < r(mic).top, micTitle: mic && mic.textContent,
      gapBeforeRecord: Math.round(r(rec).top - r(bpm).bottom), meterShown: !!sec.querySelector('.panel-songs-meter') && sec.querySelector('.panel-songs-meter').offsetParent !== null,
      polyLines: poly.getClientRects().length, polyOneRow: Math.abs(r(poly).top - r(box).top) < 12 && r(poly).height < 34,
      polyText: poly.textContent.trim(), polyInside: r(poly).right <= innerWidth,
      firstFocus: document.activeElement && document.activeElement.id,
      rawList: /\\.wav, \\.mp3|\\.mid, \\.midi/.test(sec.textContent),
    };
  })()`);
  assert.equal(l.said, 1, '"Add a song" once (the button)');
  assert.equal(l.pickText, 'Choose a file');
  assert.ok(l.inputInPick, 'the real file input is inside its button-label');
  assert.ok(l.inputBox[0] <= 1 && l.inputBox[1] <= 1, 'the browser\'s own control is not drawn');
  assert.ok(l.pickLooksLikeButton, 'drawn as a button');
  assert.match(l.kinds, /sheet music or tab/i);
  assert.match(l.kinds, /MIDI/);
  assert.match(l.kinds, /recording/i);
  assert.equal(l.rawList, false, 'no raw list of extensions');
  assert.ok(l.fileFirst, 'a file first, the recorder after');
  assert.equal(l.micTitle, 'Sing, hum or play into the mic');
  assert.ok(l.gapBeforeRecord <= 16, 'no empty space before Record: ' + l.gapBeforeRecord);
  assert.equal(l.meterShown, false, 'no empty level bar before recording');
  assert.equal(l.polyLines, 1, 'the checkbox label is one line');
  assert.ok(l.polyOneRow, 'beside its box');
  assert.match(l.polyText, /recording/i, 'the box says it is for a recording: ' + l.polyText);
  assert.ok(l.polyInside, 'the box\'s words fit on the screen');
  assert.equal(l.firstFocus, 'songsFileInput', 'opening lands on the first choice');
  assert.deepEqual(page.exceptions, []);
});

test('the file pickers open by keyboard and show focus on their button', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openSongs(page);
  await page.evaluate("document.querySelector('.add-song-row button').click()");
  await page.waitFor("!document.querySelector('.add-song-section').hidden");
  await page.evaluate("document.getElementById('songsFileInput').focus()");
  const ring = await page.evaluate("(() => { const s = getComputedStyle(document.querySelector('label.file-button[for=\"songsFileInput\"]')); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1; })()");
  assert.ok(ring, 'the button shows the focus ring');
  // Add backing track's picker: the same kind of button.
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-song-actions button')).find(b => b.textContent === 'Add backing track').click()");
  await page.waitFor("!!document.querySelector('.panel-songs-backing-add')");
  const b = await page.evaluate(`(() => {
    const box = document.querySelector('.panel-songs-backing-add'), pick = box.querySelector('label.file-button'), input = box.querySelector('input[type=file]');
    const r = input.getBoundingClientRect();
    return { text: pick && pick.textContent.trim(), inside: !!pick && pick.contains(input), drawn: r.width > 1 || r.height > 1, named: !!input.labels.length };
  })()`);
  assert.ok(b.inside && b.named, 'the input is inside, named by, its button');
  assert.equal(b.drawn, false);
  assert.ok(b.text, 'labelled');
  assert.deepEqual(page.exceptions, []);
});
