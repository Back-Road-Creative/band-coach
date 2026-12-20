// Part E: Practice draws the kit on a canvas (src/app.js drawKit, from
// kitRegions in pixels); the set-up sheet and the "How to play it" panel draw
// it as SVG (src/ui/kit-draw.js, from kitLayout in frame units). For every
// layout preset, both hands, every hidden piece (and that piece asked for by a
// lesson, which brings it back), the two must put every piece at the same
// centre with the same size. tests/characterization/kit-practice-agrees.test.mjs
// checks the drawn canvas itself against the drawn SVG.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitRegions, kitLayout, kitFrame } from '../../src/instruments/how/drum-kit.js';
import { KIT_PRESETS } from '../../src/instruments/how/kit-presets.js';
import { PIECES } from '../../src/instruments/drum-kit.js';

// The least of a DOM kit-draw.js needs: elements that keep their attributes.
const el = (tag) => ({ tag, attrs: {}, children: [], setAttribute(k, v) { this.attrs[k] = String(v); }, appendChild(c) { this.children.push(c); return c; }, set textContent(v) { this.text = v; } });
globalThis.document = { createElementNS: (ns, tag) => el(tag) };
const { drawKit } = await import('../../src/ui/kit-draw.js');

// Practice: the canvas regions, back in frame units. Songs/set-up: the SVG shapes kit-draw made.
function practice(box, prefs, required) {
  const f = kitFrame(box), u = f.h;
  return Object.fromEntries(kitRegions(box, prefs, required).map((r) => [r.id, r.kind === 'circle'
    ? { cx: (r.cx - f.x) / u, cy: (r.cy - f.y) / u, r: r.r / u }
    : { x: (r.x - f.x) / u, y: (r.y - f.y) / u, w: r.w / u, h: r.h / u }]));
}
function svgDrawing(prefs, required) {
  const parts = drawKit(el('svg'), kitLayout(prefs, required), { shape: {}, icon: {}, text: {} });
  return Object.fromEntries(Object.entries(parts.shape).map(([id, s]) => [id, s.tag === 'circle'
    ? { cx: +s.attrs.cx, cy: +s.attrs.cy, r: +s.attrs.r }
    : { x: +s.attrs.x, y: +s.attrs.y, w: +s.attrs.width, h: +s.attrs.height }]));
}
const close = (a, b) => Math.abs(a - b) < 1e-9;

test('Practice\'s canvas kit and the shared SVG kit put every piece in the same place at the same size', () => {
  const boxes = [{ x: 11, y: 333, w: 367, h: 524 }, { x: 0, y: 0, w: 1203, h: 640 }];
  let combos = 0;
  for (const preset of Object.keys(KIT_PRESETS)) {
    for (const leftHanded of [false, true]) {
      for (const hidden of [null, ...PIECES.map((p) => p.id)]) {
        for (const required of hidden ? [[], [hidden]] : [[]]) {
          const prefs = { preset, leftHanded, hiddenPieces: hidden ? [hidden] : [] };
          const svg = svgDrawing(prefs, required);
          const where = `${preset} ${leftHanded ? 'left' : 'right'} hidden ${hidden} required ${required}`;
          for (const box of boxes) {
            const cv = practice(box, prefs, required);
            assert.deepEqual(Object.keys(cv).sort(), Object.keys(svg).sort(), where + ': the same pieces');
            for (const id of Object.keys(svg)) {
              for (const k of Object.keys(svg[id])) assert.ok(close(cv[id][k], svg[id][k]), `${where}: ${id}.${k} canvas ${cv[id][k]} svg ${svg[id][k]}`);
            }
          }
          if (hidden) assert.equal(hidden in svg, required.includes(hidden), where + ': a hidden piece is drawn only when a lesson asks for it');
          combos++;
        }
      }
    }
  }
  assert.equal(combos, Object.keys(KIT_PRESETS).length * 2 * (1 + 2 * PIECES.length));
});
