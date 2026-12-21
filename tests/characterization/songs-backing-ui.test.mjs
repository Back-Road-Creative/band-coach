// UI checks for the backing-track screens (Gap 2), enforced so they cannot drift:
//   - reach: adding a track is one click from an open song; every lesson control for it is on the
//     lesson screen itself, with nothing to open first;
//   - wording: every button and label is in the reviewed list (tests/fixtures/wording/backing.json);
//   - no duplicate wording: none of the feature's lines appears twice on the screen;
//   - accessibility: axe (WCAG 2.1 AA) over the screen with the backing controls showing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { chooseFile } from '../helpers/file-chooser.mjs';
import { axeSource, scan } from '../helpers/journey.mjs';
import { FAKE_MIDI_INIT, midiAddPort } from '../helpers/fake-midi.mjs';
import { writeBackingWav } from '../helpers/backing-wav.mjs';

const WAV = join(mkdtempSync(join(tmpdir(), 'bc-backing-ui-')), 'buns-90.wav');
writeBackingWav(WAV, { bpm: 90, beats: 48, leadSec: 1 });
const WORDING = JSON.parse(readFileSync(new URL('../fixtures/wording/backing.json', import.meta.url), 'utf8'));
const BTN = (label) => `Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const visibleTexts = (root) => `Array.from(document.querySelectorAll('${root} button, ${root} label > span, ${root} p')).filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()).filter(Boolean)`;

test('backing track: reach, reviewed wording, no duplicate wording, accessibility', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  await midiAddPort(page, 'kbd-1', 'Test keyboard');
  await page.evaluate("window.__coach.setMod('kbd')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");

  // Reach: the add button sits in the open song's own action row.
  assert.equal(await page.evaluate(`!!${BTN('Add backing track')} && ${BTN('Add backing track')}.parentElement.classList.contains('panel-songs-song-actions')`), true);
  await page.evaluate(`${BTN('Add backing track')}.click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-backing-add input[type=file]')");
  // Changed 21 Dec 2026 (screen fixes W6): the picker is the app's own button (a label holding the input).
  await chooseFile(page, '.panel-songs-backing-add label.file-button', WAV);
  await page.waitFor("!!document.querySelector('.panel-songs-backing')", { timeoutMs: 60000 });

  // Every lesson control is on screen with nothing opened first (the listen step shows bar 1 tools).
  const practice = await page.evaluate(visibleTexts('.panel-songs-backing'));
  for (const label of ['Track volume', 'Play the part too', 'Click', 'Play without the track', 'Hear bar 1 with clicks', 'Set timing']) {
    assert.ok(practice.includes(label), label + ' is on the lesson screen: ' + JSON.stringify(practice));
  }

  // Wording: buttons and labels are all reviewed ones (lines of running text are checked for duplicates below).
  const controls = await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-backing button, .panel-songs-backing label > span, .panel-songs-backing-add button, .panel-songs-backing-add label > span, .panel-songs-action-backing')).filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim())`);
  const reviewed = new Set([...WORDING.header, ...WORDING.practice]);
  assert.deepEqual(controls.filter((c) => !reviewed.has(c)), [], 'labels not in tests/fixtures/wording/backing.json');

  // No duplicate wording anywhere on the screen for the feature's own lines.
  const all = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-song-actions *, .panel-songs-practice *')).filter((e) => e.children.length === 0 && e.offsetParent !== null).map((e) => e.textContent.trim()).filter(Boolean)");
  const mine = new Set([...practice, ...controls]);
  const counts = {};
  all.filter((x) => mine.has(x)).forEach((x) => { counts[x] = (counts[x] || 0) + 1; });
  // The two "Backing track…" lines differ ("Backing track" is the header button, "Backing track: name" the lesson line).
  assert.deepEqual(Object.entries(counts).filter(([, n]) => n > 1), [], 'a backing-track line shows twice');

  await page.evaluate(axeSource);
  await scan(page, 'Songs lesson with a backing track');
  assert.deepEqual(page.exceptions, []);
});
