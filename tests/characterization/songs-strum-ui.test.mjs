// UI checks for strum-along (Gap 3), enforced: the chart form is one click from Songs' own "Add a
// song"; labels are reviewed (tests/fixtures/wording/strum.json); the chord shapes read in words,
// one chord a line; no line shows twice; axe (WCAG 2.1 AA) passes on the form and the lesson.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { axeSource, scan } from '../helpers/journey.mjs';

const WORDING = JSON.parse(readFileSync(new URL('../fixtures/wording/strum.json', import.meta.url), 'utf8'));

test('strum-along: reach, reviewed wording, shapes in words, no duplicate lines, accessibility', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelector('.add-song-row')");
  await page.evaluate("Array.from(document.querySelectorAll('.add-song-row button')).find(b => b.textContent.trim() === 'Add a song').click()");
  await page.waitFor("!!document.getElementById('songsChordChart')");

  const form = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-chart label, .panel-songs-chart button')).filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim())");
  assert.deepEqual(form.filter((x) => !WORDING.add.includes(x)), [], 'chart form labels not in tests/fixtures/wording/strum.json');
  await page.evaluate(axeSource);
  await scan(page, 'Add a song with the chord chart form');

  await page.evaluate("document.getElementById('songsChordChart').value = 'G C G D'; document.getElementById('songsChordChartTitle').value = 'Four chords'");
  await page.evaluate("document.querySelector('.panel-songs-chart-btn').click()");
  await page.waitFor("((document.querySelector('.panel-songs-practice h4') || {}).textContent || '').startsWith('Play the chord shapes')", { timeoutMs: 15000 });

  const shapes = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-strum-shapes li')).map((li) => li.textContent)");
  assert.deepEqual(shapes, [
    'G: low E fret 3 · A fret 2 · D open · G open · B open · high E fret 3',
    'C: low E not played · A fret 3 · D fret 2 · G open · B fret 1 · high E open',
    'D: low E not played · A not played · D open · G fret 2 · B fret 3 · high E fret 2',
  ]);
  const buttons = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-transport button')).filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim())");
  assert.deepEqual(buttons.filter((x) => !WORDING.lesson.includes(x)), [], 'lesson buttons not in the reviewed list');

  // The chord row repeats chords on purpose (G C G D); every other line must be said once.
  const lines = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-strum p, .panel-songs-strum-shapes li')).filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()).filter(Boolean)");
  const seen = {};
  lines.forEach((l) => { seen[l] = (seen[l] || 0) + 1; });
  assert.deepEqual(Object.entries(seen).filter(([, n]) => n > 1), [], 'a strum line shows twice');

  await scan(page, 'Strum-along lesson');
  assert.deepEqual(page.exceptions, []);
});
