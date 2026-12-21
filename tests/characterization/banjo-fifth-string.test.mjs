// The banjo's short 5th string (it starts at the 5th fret and is only played open) is drawn the
// same way everywhere, as the Songs fretboard already draws it (src/ui/songs/play-view.js):
// L1 Practice's fretboard starts it at the 5th fret, and never offers a fretted note on it;
// L2 How to play it gives it no cells for frets 1 to 4;
// L3 Practice's open-string dot no longer runs into the end of its string's label on a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';

const view = async (page, pred) => { await page.waitFor(`(() => { const v = window.__coach.fretView(); return v && (${pred}) })()`, 6000); return page.evaluate('JSON.parse(JSON.stringify(window.__coach.fretView()))'); };

async function startBanjo(page) {
  await page.evaluate("window.__coach.setMod('banjo-5-string'); document.getElementById('playBtn').click()");
  await page.waitFor('window.__coach.task()');
}

test('L1: Practice starts the 5th string at the 5th fret and offers no fretted note on it', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await startBanjo(page);
  const v = await view(page, 'v.short');
  assert.equal(v.short.fret, 5);
  assert.ok(Math.abs(v.short.x - (v.nutX + (v.fretEndX - v.nutX) * 5 / v.frets)) < 1e-6, 'the string begins on the 5th fret wire');
  // A4 is the 5th string at fret 2: never shown there, only where it can be played.
  await page.evaluate("(() => { const e = window.__coach.cur(); e.info = Object.assign({}, e.info, { midi: 69, string: undefined, fret: undefined }); e.reveal = true; })()");
  const d = await view(page, 'v.dots.some(d => d.kind === "target")');
  const on5 = d.dots.filter((x) => x.kind === 'target' && x.string === d.short.string && x.fret > 0);
  assert.deepEqual(on5, []);
  assert.deepEqual(page.exceptions, []);
});

test('L2: How to play it gives the 5th string no cells for frets 1 to 4', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.openPanel('fingerings')");
  await page.evaluate("(() => { const s = document.getElementById('fingInstrument'); s.value = 'banjo-5-string'; s.dispatchEvent(new Event('change')); })()");
  await page.waitFor("document.querySelectorAll('.fing-fretboard .fing-string').length === 5");
  const rows = await page.evaluate(`[...document.querySelectorAll('.fing-fretboard .fing-string')].map((r) => ({
    label: r.querySelector('.fing-string-label').textContent,
    none: [...r.querySelectorAll('.fing-fret')].map((c, f) => c.classList.contains('fing-fret-none') ? f : -1).filter((f) => f >= 0),
  }))`);
  const fifth = rows.filter((r) => r.none.length);
  assert.equal(fifth.length, 1, 'one string is short: ' + JSON.stringify(rows));
  assert.deepEqual(fifth[0].none, [1, 2, 3, 4]);
  assert.equal(fifth[0].label, 'G4');
  assert.deepEqual(page.exceptions, []);
});

test('L3: on a phone the open-string dot clears the end of its label', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport(VIEWPORTS.phone);
  await startBanjo(page);
  const v = await view(page, 'v.labelRight !== undefined');
  assert.ok(v.labelRight <= v.openLeft - 4, `label ends at ${v.labelRight}, open dot starts at ${v.openLeft}`);
  assert.ok(v.labelLeft >= 0, 'the longest label still fits on the canvas: ' + v.labelLeft);
  assert.deepEqual(page.exceptions, []);
});
