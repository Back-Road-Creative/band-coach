import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeFigures } from '../../build/detection-figures.mjs';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

const json = JSON.parse(readFileSync(new URL('../../src/core/detection-figures.json', import.meta.url), 'utf8'));
const doc = readFileSync(new URL('../../docs/capabilities.md', import.meta.url), 'utf8');
const flat = doc.replace(/\s+/g, ' ');

test('the committed figures file equals a fresh recompute (regenerate: node build/detection-figures.mjs)', () => {
  assert.deepEqual(computeFigures(), json);
});

test('docs/capabilities.md tables and per-song line equal the figures file', () => {
  const m = json.multipitch;
  const rows = [
    `| Precision | ${m.precision.toFixed(4)} |`, `| Recall | ${m.recall.toFixed(4)} |`, `| F1 | ${m.f1.toFixed(4)} |`,
    `| Reference notes matched | ${m.matched} of ${m.ref} |`, `| Notes estimated | ${m.est} |`,
    ...json.families.map((f) => `| ${f.family} family | ${f.meanF1.toFixed(3)} |`),
  ];
  for (const r of rows) assert.ok(doc.includes(r), `missing table row: ${r}`);
  const songs = json.songs.map((s) => `${s.title} ${s.f1.toFixed(3)} (${s.matched} of ${s.ref}, ${s.est} estimated)`).join('; ');
  assert.ok(flat.includes(songs), 'per-song line does not equal the figures file');
});

// Changed 21 Dec 2026 (screen fixes C9 f): Settings no longer lists the raw per-family scores
// ("keyboard: 0.848"), which told a learner nothing; one plain sentence says what was measured.
// The figures themselves stay in docs/capabilities.md, checked above.
test('Settings > How this works says in one sentence what was measured, in English and Spanish', async (t) => {
  for (const [locale, caveat] of [['en', /real microphone/], ['es', /micrófono real/]]) {
    const initScript = `localStorage.setItem('bandcoach.v1', JSON.stringify({ prefs: { locale: '${locale}' } }));`;
    const page = await launchPage(HTML_PATH, { initScript });
    t.after(() => page.close());
    await page.evaluate("document.querySelector('#mainNav button[data-route=\"settings\"]').click()");
    const body = await page.evaluate("document.getElementById('detectionFigures').textContent");
    assert.match(body, caveat);
    assert.doesNotMatch(body, /\d\.\d{3}/, 'no raw scores');
    assert.doesNotMatch(body, /tier|accessible-unvalidated|typed-unreviewed/i);
    assert.equal(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), true);
  }
});
