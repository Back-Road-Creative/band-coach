// Practice's fretboard (drawFret in src/app.js) names each string at the nut ("1 E"). On a phone
// the canvas is drawn at twice its CSS size and the board is short, so the names came out about
// 7 CSS px tall. They are now at least 11 CSS px on every fretted and bowed instrument, either hand,
// still clear of the open-string dot, inside the canvas and clear of each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

const SPY = `
  window.__ct = [];
  (function () {
    var proto = CanvasRenderingContext2D.prototype, orig = proto.fillText, clr = proto.clearRect;
    proto.clearRect = function () { window.__ct = []; return clr.apply(this, arguments); };
    proto.fillText = function (s) { window.__ct.push({ s: String(s), px: parseFloat(this.font.match(/([0-9.]+)px/)[1]), x: arguments[1], y: arguments[2], align: this.textAlign, w: this.measureText(String(s)).width }); return orig.apply(this, arguments); };
  })();
`;
const PHONE = { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 };
const IDS = ['gtr', 'bass', 'uke', 'mandolin', 'banjo-5-string', 'ukulele-baritone', 'ukulele-low-g', 'bass-5-string', 'violin', 'viola', 'cello', 'double-bass'];

for (const leftHanded of [false, true]) {
  test(`phone, ${leftHanded ? 'left' : 'right'}-handed: every string name is at least 11 CSS px, clear of the open-string dot`, async (t) => {
    const page = await launchPage(HTML_PATH, { initScript: SPY });
    t.after(() => page.close());
    await page.setViewport(PHONE);
    for (const id of IDS) {
      await page.evaluate(`(() => { window.__coach.setMod('${id}'); const db = window.__coach.db(); db.panels = db.panels || {}; db.panels.fingerings = { byInstrument: { '${id}': { capo: 0, tuning: null, leftHanded: ${leftHanded} } } }; })()`);
      await page.evaluate("document.getElementById('playBtn').click()");
      await page.waitFor(`(() => { const v = window.__coach.fretView(); return !!window.__coach.task() && v && v.leftHanded === ${leftHanded} && v.labels.length > 0 && window.__ct.some((x) => v.labels.includes(x.s)); })()`, 6000);
      const d = JSON.parse(await page.evaluate(`JSON.stringify((() => {
        const v = window.__coach.fretView(), cv = document.getElementById('cv'), k = cv.width / cv.getBoundingClientRect().width;
        const drawn = v.labels.map((s, i) => { const e = window.__ct.find((x) => x.s === s && Math.abs(x.y - v.labelY[i]) < v.labelY[i] * 0.5 + 40); return e && { s, px: e.px, css: e.px / k, left: e.align === 'right' ? e.x - e.w : e.x, right: e.align === 'right' ? e.x : e.x + e.w }; });
        return { k, W: v.W, openLeft: v.openLeft, openRight: v.openRight, labelY: v.labelY, drawn };
      })())`));
      const at = `${id}: ${JSON.stringify(d.drawn)}`;
      assert.ok(d.drawn.every(Boolean), 'every label drawn: ' + at);
      for (const l of d.drawn) {
        assert.ok(l.css >= 11, `"${l.s}" is ${l.css.toFixed(1)} CSS px: ${at}`);
        assert.ok(l.left >= 0 && l.right <= d.W, `"${l.s}" inside the canvas: ${at}`);
        if (leftHanded) assert.ok(l.left >= d.openRight + 4, `"${l.s}" starts at ${l.left}, the open dot ends at ${d.openRight}: ${at}`);
        else assert.ok(l.right <= d.openLeft - 4, `"${l.s}" ends at ${l.right}, the open dot starts at ${d.openLeft}: ${at}`);
      }
      const ys = d.labelY.slice().sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= d.drawn[0].px * 0.9, `string names clear of each other: ${at} ${ys}`);
      await page.evaluate("document.getElementById('playBtn').click()");
    }
    assert.deepEqual(page.exceptions, []);
  });
}
