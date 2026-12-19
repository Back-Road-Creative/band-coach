// Play Along in Español: its older labels, facts and messages were English literals. Opens the
// panel with the Spanish locale, analyses a recording, refuses a backwards loop point, and checks
// that no English playalong.* string is on screen (text or aria-label), so a label left out of
// t() fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { writePluckWav } from '../helpers/pluck-wav.mjs';
import { synthesizeProgression } from '../unit/audio-analysis-fixtures.mjs';
import { en, es } from '../../src/core/i18n.js';

const initEs = "localStorage.setItem('bandcoach.v1', JSON.stringify({ prefs: { mod: 'gtr', locale: 'es' } }));";

// Everything a learner can read or hear from the panel: visible text plus accessible names.
const SHOWN = `(function () {
  const root = document.querySelector('.panel-playalong');
  const names = Array.from(root.querySelectorAll('[aria-label],[title],[placeholder]'))
    .map((n) => [n.getAttribute('aria-label'), n.getAttribute('title'), n.getAttribute('placeholder')].join(' '));
  return root.innerText + '\\n' + root.textContent + '\\n' + names.join('\\n');
})()`;

// The fixed (param-free) part of each English playalong.* string (the unit test keeps es from equalling en).
function englishFragments() {
  const out = [];
  for (const [k, v] of Object.entries(en)) {
    if (!k.startsWith('playalong.')) continue;
    for (const part of v.split(/\{\w+\}/)) if (part.replace(/[^A-Za-z]/g, '').length >= 6) out.push({ k, part: part.trim() });
  }
  return out;
}

test('Play Along in Spanish shows no English labels, facts or messages', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'band-coach-playalong-es-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const song = synthesizeProgression({ bpm: 100, bars: 8, tonicPc: 0, mode: 'major', sr: 22050 });
  const wavPath = join(dir, 'tune.wav');
  writePluckWav(wavPath, song.pcm, song.sr);

  const page = await launchPage(HTML_PATH, { initScript: initEs });
  t.after(() => page.close());
  await page.evaluate("window.__coach.openPanel('playalong')");
  await page.waitFor("!!document.querySelector('.panel-playalong')");
  assert.equal(await page.evaluate("document.getElementById('paRecordBtn').textContent"), es['playalong.record']);

  await page.setFileInput('#paFileInput', wavPath);
  await page.waitFor("document.getElementById('paResults') && !document.getElementById('paResults').hidden", 20000);
  // A backwards loop point: the refusal message is shown too.
  await page.evaluate(`(function () {
    const ph = document.getElementById('paPlayhead');
    ph.value = '400'; ph.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('paSetEnd').click();
    ph.value = '800'; ph.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('paSetStart').click();
  })()`);
  assert.equal(await page.evaluate("document.getElementById('paError').textContent"), es['playalong.startAfterEnd']);

  const facts = await page.evaluate("Array.from(document.querySelectorAll('#paFacts .stat')).map(e => e.textContent).join('|')");
  assert.match(facts, /pulsos por minuto/);
  assert.match(facts, /Tonalidad: /);
  assert.match(facts, /Afinación: /);
  assert.match(await page.evaluate("document.getElementById('paLoopRange').textContent"), /^Bucle: /);

  const shown = await page.evaluate(SHOWN);
  const fragments = englishFragments();
  assert.ok(fragments.length >= 25, 'English fragments to look for: ' + fragments.length);
  // Whole words only: "Cancel" is inside "Cancelar".
  const said = (part) => new RegExp('(?<!\\p{L})' + part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\p{L})', 'u').test(shown);
  const leaks = fragments.filter(({ part }) => said(part)).map(({ k, part }) => `${k}: "${part}"`);
  assert.deepEqual(leaks, [], 'English Play Along text shown in Spanish');
  // Words from the old literals that are not table strings yet would be caught here too.
  for (const word of ['Playhead', 'Count-in', 'Back to songs', 'Open a recording', 'beats a minute', 'Tuning', 'Loop:']) {
    assert.ok(!said(word), 'English "' + word + '" shown in Spanish');
  }
  assert.deepEqual(page.exceptions, []);
});
