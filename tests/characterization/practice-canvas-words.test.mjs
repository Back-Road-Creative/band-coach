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

// Fix pass 2, item 16: on a 390 px phone the "early"/"late" word under a judged note was about 7 CSS
// px. It is at least 12.
test('phone: the early and late words are at least 12 CSS px', async () => {
  const spy = `
    window.__fonts = [];
    const orig2 = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (s, ...r) { if (s === 'early' || s === 'late') window.__fonts.push(parseFloat(this.font.match(/([0-9.]+)px/)[1]) / (this.canvas.width / this.canvas.getBoundingClientRect().width)); return orig2.call(this, s, ...r); };
  `;
  const page = await launchPage(HTML_PATH, { initScript: spy });
  try {
    await page.setViewport({ width: 390, height: 844, mobile: true, deviceScaleFactor: 2 });
    await page.evaluate("window.__coach.setMod('rhy'); document.getElementById('playBtn').click()");
    await page.waitFor('window.__coach.bar() && window.__coach.bar().judged', 30000);
    await page.evaluate("(() => { const b = window.__coach.bar(), H = [-0.09, 0.08, 0, null]; b.onsets.forEach((o, i) => { o.hit = H[i % 4]; }); window.__fonts = []; })()");
    await page.waitFor('window.__fonts.length >= 2', 5000);
    const px = await page.evaluate('Math.min(...window.__fonts)');
    assert.ok(px >= 12, 'the word is ' + px + ' CSS px');
  } finally { await page.close(); }
});
