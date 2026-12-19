// UI checks for Mute a part (Gap 1), with a mock separator bridge (tests/helpers/fake-separator.mjs):
//   - reach: the Mute button shows one click from an open song (Add backing track), so pressing it
//     is the second click;
//   - wording: every button, label and heading is in tests/fixtures/wording/mute.json;
//   - no duplicate wording on the screen, in the idle, running and done states;
//   - label in name: no control's spoken name drops its visible words;
//   - keyboard only: tick a part, start, and cancel with Tab, Space and Enter;
//   - accessibility: axe (WCAG 2.1 AA) idle, while running and when done.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { chooseFile } from '../helpers/file-chooser.mjs';
import { axeSource, scan, tabTo } from '../helpers/journey.mjs';
import { FAKE_MIDI_INIT, midiAddPort } from '../helpers/fake-midi.mjs';
import { FAKE_SEPARATOR_INIT } from '../helpers/fake-separator.mjs';
import { writeBackingWav } from '../helpers/backing-wav.mjs';

const WAV = join(mkdtempSync(join(tmpdir(), 'bc-mute-ui-')), 'buns-90.wav');
writeBackingWav(WAV, { bpm: 90, beats: 48, leadSec: 1 });
const WORDING = JSON.parse(readFileSync(new URL('../fixtures/wording/mute.json', import.meta.url), 'utf8'));
// Every reviewed label; afterDrumsMuted shows only once the drums alone were muted (J-A4).
const REVIEWED = [...WORDING.controls, ...WORDING.afterDrumsMuted];
const GO = "Array.from(document.querySelectorAll('.panel-songs-mute button')).find((b) => b.textContent === 'Mute and keep as backing track')";
const status = "(document.querySelector('#songsMuteStatus') || {}).textContent || ''";
const controls = "Array.from(document.querySelectorAll('.panel-songs-mute legend, .panel-songs-mute button, .panel-songs-mute label > span, .panel-songs-mute [role=group] > span')).filter((e) => e.offsetParent !== null || e.tagName === 'LEGEND').map((e) => e.textContent.trim())";
const leaves = "Array.from(document.querySelectorAll('.panel-songs-song-actions *, .panel-songs-practice *')).filter((e) => e.children.length === 0 && e.offsetParent !== null).map((e) => e.textContent.trim()).filter(Boolean)";
const nameMismatch = "Array.from(document.querySelectorAll('.panel-songs-mute [aria-label]')).filter((e) => !e.getAttribute('aria-label').toLowerCase().includes(e.textContent.trim().toLowerCase())).map((e) => e.outerHTML)";

// The feature's own lines (its controls, help and status), counted across the whole song screen.
async function noDuplicates(page, label) {
  const mine = new Set(await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-mute *')).filter((e) => e.children.length === 0 && e.offsetParent !== null).map((e) => e.textContent.trim()).filter(Boolean)"));
  const all = await page.evaluate(leaves);
  const counts = {};
  all.filter((x) => mine.has(x)).forEach((x) => { counts[x] = (counts[x] || 0) + 1; });
  assert.deepEqual(Object.entries(counts).filter(([, n]) => n > 1), [], label + ': a line shows twice');
}

test('Mute a part: reach, reviewed wording, no duplicates, label in name, keyboard only, accessibility', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + FAKE_SEPARATOR_INIT });
  t.after(() => page.close());
  await midiAddPort(page, 'kbd-1', 'Test keyboard');
  await page.evaluate("window.__coach.setMod('kbd')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");

  // Reach: one click on the open song's own action row shows the button.
  await page.evaluate("document.querySelector('.panel-songs-song-actions .panel-songs-action-backing').click()");
  await page.waitFor(`!!${GO} && ${GO}.offsetParent !== null`);

  const shown = await page.evaluate(controls);
  assert.deepEqual(shown.filter((c) => !REVIEWED.includes(c)), [], 'labels not in tests/fixtures/wording/mute.json');
  for (const c of WORDING.controls.filter((x) => x !== 'Cancel')) assert.ok(shown.includes(c), c + ' shows');
  assert.deepEqual(await page.evaluate(nameMismatch), []);
  await noDuplicates(page, 'idle');
  await page.evaluate(axeSource);
  await scan(page, 'Mute a part, idle');

  // Keyboard only: untick Drums, tick Bass, press the button with no file -> sent to the picker.
  await tabTo(page, '.panel-songs-mute input[value=drums]', 120);
  await page.press(' ');
  await page.press('Tab');
  await page.press(' ');
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-mute input[type=checkbox]')).filter((c) => c.checked).map((c) => c.value)"), ['bass']);
  await tabTo(page, '.panel-songs-mute button', 10);
  await page.press('Enter');
  assert.equal(await page.evaluate(status), 'Pick a recording to mute first.');
  assert.equal(await page.evaluate("document.activeElement === document.querySelector('.panel-songs-mute input[type=file]')"), true, 'focus goes to the picker');

  // Start from the keyboard; focus lands on Cancel, and Enter cancels.
  await chooseFile(page, '.panel-songs-mute input[type=file]', WAV);
  await page.evaluate('window.__sepMock = { stepMs: 150, steps: 60, code: null }');
  await tabTo(page, '.panel-songs-mute button', 10);
  await page.press('Enter');
  await page.waitFor(`(${status}).startsWith('Muting the parts: ') && !(${status}).endsWith(' 0%')`, { timeoutMs: 60000 });
  assert.equal(await page.evaluate('document.activeElement.textContent'), 'Cancel');
  assert.deepEqual((await page.evaluate(controls)).filter((c) => !REVIEWED.includes(c)), []);
  await noDuplicates(page, 'running');
  await scan(page, 'Mute a part, running');
  await page.press('Enter');
  await page.waitFor(`(${status}) === 'Cancelled. Nothing was kept.'`, { timeoutMs: 10000 });
  assert.equal(await page.evaluate(`document.activeElement === ${GO}`), true, 'focus comes back to the button');

  // Done.
  await page.evaluate('window.__sepMock = { stepMs: 10, steps: 3, code: null }');
  await page.press('Enter');
  await page.waitFor(`(${status}).includes('is now this song\\'s backing track')`, { timeoutMs: 60000 });
  await page.waitFor("!!document.querySelector('.panel-songs-backing')", { timeoutMs: 60000 });
  await noDuplicates(page, 'done');
  await scan(page, 'Mute a part, done');
  assert.deepEqual(page.exceptions, []);
});

// Layout: the four "Leave out:" boxes sit in one row on a desktop and in two rows of two under the
// "Leave out:" label on a phone (390 px), instead of wrapping onto three ragged lines.
test('Mute a part: the Leave out boxes are one row on a desktop and a two-by-two grid on a phone', async (t) => {
  for (const [name, vp, rows] of [['desktop', { width: 1280, height: 900 }, 1], ['phone', { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 }, 2]]) {
    const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + FAKE_SEPARATOR_INIT });
    t.after(() => page.close());
    await page.setViewport(vp);
    await midiAddPort(page, 'kbd-1', 'Test keyboard');
    await page.evaluate("window.__coach.setMod('kbd')");
    await page.evaluate("window.__coach.openPanel('songs')");
    await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
    await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
    await page.waitFor("document.querySelector('.panel-songs-practice h4')");
    await page.evaluate("document.querySelector('.panel-songs-song-actions .panel-songs-action-backing').click()");
    await page.waitFor(`!!${GO} && ${GO}.offsetParent !== null`);
    const box = await page.evaluate(`(() => {
      const g = document.querySelector('.panel-songs-mute-parts');
      const r = (e) => e.getBoundingClientRect();
      const boxes = Array.from(g.querySelectorAll('label')).map((l) => ({ left: Math.round(r(l.querySelector('input')).left), top: Math.round(r(l.querySelector('input')).top), right: r(l).right, size: Math.round(r(l.querySelector('input')).width) }));
      const lead = r(g.querySelector(':scope > span'));
      return { boxes, leadBottom: Math.round(lead.bottom), groupRight: r(g).right };
    })()`);
    const tops = [...new Set(box.boxes.map((b) => b.top))];
    assert.equal(box.boxes.length, 4, name);
    assert.equal(tops.length, rows, name + ': rows of boxes ' + JSON.stringify(box.boxes));
    assert.equal(new Set(box.boxes.map((b) => b.size)).size, 1, name + ': every box the same size (a wrapped label must not squeeze its box) ' + JSON.stringify(box.boxes));
    assert.ok(box.boxes.every((b) => b.right <= box.groupRight + 1), name + ': no box spills past the group ' + JSON.stringify(box));
    if (rows === 2) {
      assert.deepEqual(box.boxes.map((b) => b.top), [tops[0], tops[0], tops[1], tops[1]], name + ': two to a row, in order');
      assert.equal(box.boxes[0].left, box.boxes[2].left, name + ': first column lines up');
      assert.equal(box.boxes[1].left, box.boxes[3].left, name + ': second column lines up');
      assert.ok(box.leadBottom <= Math.min(...box.boxes.map((b) => b.top)), name + ': "Leave out:" sits above the boxes');
    }
    assert.deepEqual(page.exceptions, [], name);
  }
});
