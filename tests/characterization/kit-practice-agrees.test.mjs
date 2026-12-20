// Part E: the kit Practice draws on its canvas and the kit the set-up sheet
// draws as SVG (src/ui/kit-draw.js) are the same picture: every piece Practice
// shows is at the same centre and size as on the sheet, for the same saved
// layout (preset, left-handed, a hidden piece, a dragged piece). The pure
// version over every combination is tests/unit/kit-draw-agreement.test.mjs;
// this one reads what each screen really drew. window.__coach.kitPieces() is
// the list of regions the last canvas frame drew, in pixels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchPage } from '../helpers/browser.mjs';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { kitFrame } from '../../src/instruments/how/drum-kit.js';

const SHEET = `Object.fromEntries([...document.querySelectorAll('#kitPreview [data-piece]')].map(el => [el.dataset.piece, {
  hidden: el.classList.contains('kit-hidden'),
  geo: el.tagName === 'circle' ? { cx: +el.getAttribute('cx'), cy: +el.getAttribute('cy'), r: +el.getAttribute('r') } : { x: +el.getAttribute('x'), y: +el.getAttribute('y'), w: +el.getAttribute('width'), h: +el.getAttribute('height') } }]))`;

const LAYOUTS = [
  ['standard', {}],
  ['electronic 4-3, left-handed, mid tom hidden', { preset: 'electronic-4-3', type: 'electronic', leftHanded: true, hiddenPieces: ['tom-mid'] }],
  ['compact, ride hidden, snare dragged and enlarged', { preset: 'compact', hiddenPieces: ['ride'], placements: { snare: { x: 0.6, y: 0.5, scale: 1.2 } } }],
];

for (const [name, prefs] of LAYOUTS) {
  test(`Practice's canvas kit matches the set-up sheet's drawing (${name})`, async (t) => {
    const page = await launchPage(HTML_PATH);
    t.after(() => page.close());
    await page.evaluate(`window.__coach.db().prefs.kit = ${JSON.stringify(prefs)}; window.__coach.setMod('drum-kit')`);
    const drawn = [];
    for (const [w, h, mobile] of [[390, 844, true], [1280, 900, false]]) {
      await page.setViewport({ width: w, height: h, mobile });
      await new Promise((r) => setTimeout(r, 300));
      await page.waitFor('window.__coach.kitPieces() && window.__coach.kitPieces().length > 0');
      drawn.push([w, await page.evaluate('JSON.parse(JSON.stringify({ box: window.__coach.kitBox(), pieces: window.__coach.kitPieces() }))')]);
    }
    await page.evaluate("document.getElementById('setupBtn').click()");
    await page.waitFor("!!document.querySelector('#kitPreview [data-piece=snare]')");
    const sheet = await page.evaluate(SHEET);
    const shown = Object.keys(sheet).filter((id) => !sheet[id].hidden).sort();
    for (const [w, { box, pieces }] of drawn) {
      const f = kitFrame(box), u = f.h;
      assert.deepEqual(pieces.map((p) => p.id).sort(), shown, w + 'px: Practice draws exactly the pieces the sheet shows as not hidden');
      for (const p of pieces) {
        const g = sheet[p.id].geo;
        const mine = p.kind === 'circle' ? { cx: (p.cx - f.x) / u, cy: (p.cy - f.y) / u, r: p.r / u } : { x: (p.x - f.x) / u, y: (p.y - f.y) / u, w: p.w / u, h: p.h / u };
        for (const k of Object.keys(g)) assert.ok(Math.abs(mine[k] - g[k]) < 1e-6, `${w}px ${p.id}.${k}: canvas ${mine[k]} sheet ${g[k]}`);
      }
    }
  });
}
