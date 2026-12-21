// The Songs kit picture at desktop size (1440x900): it uses the panel's width (with a cap, so it
// never outgrows the screen's height), and every drum's name fits inside its circle with room to
// spare at the edges (High tom, Mid tom and Floor tom ran over their rims; they now take two lines).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

const FIT = `(() => {
  const svg = document.querySelector('.panel-songs-kit'), out = [];
  for (const c of svg.querySelectorAll('circle.kit-pc')) {
    const id = c.dataset.piece, tx = svg.querySelector('text[data-label="' + id + '"]');
    if (!tx || !tx.textContent) continue;
    // A drum's name sits inside its rim (the inner ring, 0.8 of the radius); a cymbal's inside its edge.
    const r = +c.getAttribute('r') * (c.classList.contains('fing-cymbal') ? 1 : 0.8), cx = +c.getAttribute('cx'), cy = +c.getAttribute('cy'), b = tx.getBBox();
    // The widest the name may be at its own height inside the circle, less a margin of 8% of the radius.
    const dy = Math.max(Math.abs(b.y - cy), Math.abs(b.y + b.height - cy)), room = 2 * Math.sqrt(Math.max(0, r * r - dy * dy)) - 0.16 * r;
    out.push({ id, w: +b.width.toFixed(4), room: +room.toFixed(4), centred: Math.abs(b.x + b.width / 2 - cx) < 0.01 });
  }
  return out;
})()`;

test('desktop: the kit picture uses the panel width, and each drum name fits inside its circle', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport({ width: 1440, height: 900, mobile: false });
  await page.evaluate("window.__coach.setMod('drum-kit')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row > button')).find(b => b.textContent === 'Rock beat').click()");
  await page.waitFor("document.querySelector('.panel-songs-kit')");
  const size = await page.evaluate("(() => { const k = document.querySelector('.panel-songs-kit').getBoundingClientRect(), p = document.querySelector('.panel-songs-practice').getBoundingClientRect(); return { kit: Math.round(k.width), kitH: Math.round(k.height), panel: Math.round(p.width) }; })()");
  assert.ok(size.kit >= 0.65 * size.panel, `kit ${size.kit} px in a ${size.panel} px panel`);
  assert.ok(size.kitH <= 0.75 * 900, 'still fits the screen height: ' + size.kitH);
  const fit = await page.evaluate(FIT);
  assert.ok(fit.length >= 5, 'measured the round pieces');
  for (const f of fit) assert.ok(f.w <= f.room, `${f.id}: name ${f.w} wide, room ${f.room}`);
  assert.deepEqual(page.exceptions, []);
});
