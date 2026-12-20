// Part E: the words Practice writes on its canvas under a judged bar ("early",
// "late") come from the locale tables through the one verdict vocabulary
// (src/core/verdicts.js), so they follow the language like every other mark.
// English wording is unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchPage } from '../helpers/browser.mjs';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { en, es } from '../../src/core/i18n.js';

const SPY = `
  window.__texts = [];
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (s, ...r) { window.__texts.push(String(s)); return orig.call(this, s, ...r); };
`;
// A judged rhythm bar whose notes are marked early, late, on time and missed.
async function judgedBarWords(locale) {
  const store = locale ? `localStorage.setItem('bandcoach.v1', JSON.stringify({ prefs: { locale: '${locale}' } }));` : '';
  const page = await launchPage(HTML_PATH, { initScript: store + SPY });
  try {
    await page.evaluate("window.__coach.setMod('rhy'); document.getElementById('playBtn').click()");
    await page.waitFor('window.__coach.bar() && window.__coach.bar().judged', 30000);
    // Hold the frame loop, put fixed marks on the judged bar, and draw exactly one frame from them.
    await page.evaluate(`(() => { const raf = window.requestAnimationFrame.bind(window); let next = null; window.requestAnimationFrame = cb => { next = cb; return 1; };
      window.__drawOne = () => { const b = window.__coach.bar(), H = [-0.09, 0.08, 0, null]; b.judged = true; b.taps = []; b.onsets.forEach((o, i) => { o.hit = H[i % 4]; }); window.__texts = []; if (next) next(performance.now()); }; })()`);
    await page.waitFor('true');
    await new Promise((r) => setTimeout(r, 100));
    await page.evaluate('window.__drawOne()');
    return await page.evaluate('window.__texts');
  } finally { await page.close(); }
}

test('English: the canvas still says "early" under an early note', async () => {
  assert.equal(en['verdict.earlyMark'], 'early');
  assert.equal(en['verdict.lateMark'], 'late');
  const words = await judgedBarWords(null);
  assert.ok(words.includes('early'), 'early is written: ' + JSON.stringify(words.slice(0, 30)));
});

test('Spanish: the same mark is written in Spanish, never the English word', async () => {
  assert.ok(es['verdict.earlyMark'] && es['verdict.earlyMark'] !== 'early');
  const words = await judgedBarWords('es');
  assert.ok(words.includes(es['verdict.earlyMark']), 'the Spanish word is written: ' + JSON.stringify(words.slice(0, 30)));
  assert.ok(!words.includes('early') && !words.includes('late'));
});
