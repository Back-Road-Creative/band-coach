// The drum Play view's "next" tag (src/ui/songs/play-view.js kitPicture) sits
// beside its piece's ring. It must never cover the name of a piece the step
// plays, nor the hi-hat's small "open" and "pedal" words (they say which part of
// the hi-hat to play): for every kit preset, both hands, and every starter
// groove's drums. Before, it went to the first spot that covered no step
// piece's SHAPE, so above the closed hi-hat it sat on the "open" tab's word.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitLayout } from '../../src/instruments/how/drum-kit.js';
import { KIT_PRESETS } from '../../src/instruments/how/kit-presets.js';
import { starterGrooves } from '../../src/song/starter/index.js';

// The least of a DOM kitPicture needs: elements that keep their attributes and children.
const el = (tag) => ({ tag, attrs: {}, children: [], dataset: {}, classList: { toggle() {} }, setAttribute(k, v) { this.attrs[k] = String(v); }, appendChild(c) { this.children.push(c); return c; }, append(...c) { this.children.push(...c); }, querySelectorAll: () => [], set textContent(v) { this.text = v; }, get textContent() { return this.text; } });
globalThis.document = { createElementNS: (ns, tag) => el(tag) };
const { kitPicture } = await import('../../src/ui/songs/play-view.js');

// A label's box from the drawn text: centred on x, sitting on y; a bold sans letter is about 0.55 of its size wide.
const labelBox = (tx) => { const f = +tx.attrs['font-size'], w = tx.text.length * f * 0.55; return { x0: +tx.attrs.x - w / 2, x1: +tx.attrs.x + w / 2, y0: +tx.attrs.y - f * 0.75, y1: +tx.attrs.y + f * 0.2 }; };
const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

test('a "next" tag never covers a step piece\'s name or the hi-hat\'s "open" and "pedal" words', () => {
  const sets = [...new Set(starterGrooves.map((g) => [...new Set(g.parts.flatMap((p) => p.notes.map((n) => n.piece)).filter(Boolean))].sort().join(' ')))].map((s) => s.split(' '));
  sets.push(['crash', 'hihat-closed', 'kick', 'snare']);
  const bad = [];
  let checked = 0;
  for (const preset of Object.keys(KIT_PRESETS)) for (const leftHanded of [false, true]) for (const pieces of sets) {
    const { svg } = kitPicture(kitLayout({ preset, leftHanded, hiddenPieces: [] }, pieces), pieces);
    const labels = svg.children.filter((c) => c.tag === 'text' && c.attrs['data-label']).filter((tx) => pieces.includes(tx.attrs['data-label']) || ['hihat-open', 'hihat-pedal'].includes(tx.attrs['data-label']));
    for (const tag of svg.children.filter((c) => c.tag === 'g' && c.attrs.class === 'play-next-tag')) {
      if (!pieces.includes(tag.attrs['data-for'])) continue;
      const r = tag.children[0].attrs, box = { x0: +r.x, x1: +r.x + +r.width, y0: +r.y, y1: +r.y + +r.height };
      checked++;
      for (const tx of labels) if (overlap(box, labelBox(tx))) bad.push(`${preset}${leftHanded ? ' left-handed' : ''} [${pieces}]: the tag for ${tag.attrs['data-for']} covers "${tx.text}" (${tx.attrs['data-label']})`);
    }
  }
  assert.ok(checked > 50, `${checked} tags checked`);
  assert.deepEqual(bad, []);
});

// Fix pass 2, item 12: a ring (NOW or NEXT, dashed or solid) never runs through the hi-hat's "open"
// or "pedal" word. Above the closed hi-hat the NEXT ring crossed the open tab's word; a ring that
// would cross a word has a gap cut round it (an SVG mask), for every preset and both hands.
test('no ring runs through the hi-hat\'s "open" or "pedal" word', () => {
  const pieces = ['crash', 'hihat-closed', 'hihat-open', 'hihat-pedal', 'kick', 'ride', 'snare', 'tom-floor', 'tom-high', 'tom-mid'];
  const crosses = (ring, b) => {
    const a = ring.attrs, sw = 0.01;
    if (ring.tag === 'circle') {
      const cx = +a.cx, cy = +a.cy, r = +a.r, nx = Math.max(b.x0, Math.min(cx, b.x1)) - cx, ny = Math.max(b.y0, Math.min(cy, b.y1)) - cy;
      const far = Math.max(...[[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
      return Math.hypot(nx, ny) < r + sw && far > r - sw;
    }
    const x0 = +a.x - sw, y0 = +a.y - sw, x1 = +a.x + +a.width + sw, y1 = +a.y + +a.height + sw;
    const inside = b.x0 > x0 + 2 * sw && b.x1 < x1 - 2 * sw && b.y0 > y0 + 2 * sw && b.y1 < y1 - 2 * sw;
    return overlap(b, { x0, x1, y0, y1 }) && !inside;
  };
  const covers = (r, b) => +r.attrs.x <= b.x0 && +r.attrs.x + +r.attrs.width >= b.x1 && +r.attrs.y <= b.y0 && +r.attrs.y + +r.attrs.height >= b.y1;
  const bad = [];
  let crossing = 0;
  for (const preset of Object.keys(KIT_PRESETS)) for (const leftHanded of [false, true]) {
    const { svg } = kitPicture(kitLayout({ preset, leftHanded, hiddenPieces: [] }, pieces), pieces);
    const words = svg.children.filter((c) => c.tag === 'text' && ['hihat-open', 'hihat-pedal'].includes(c.attrs['data-label']));
    const masks = {};
    for (const c of svg.children) if (c.tag === 'defs') for (const m of c.children) masks[m.attrs.id] = m;
    for (const ring of svg.children.filter((c) => /play-ring/.test(c.attrs.class || ''))) for (const w of words) {
      if (ring.dataset.piece === w.attrs['data-label'] || !crosses(ring, labelBox(w))) continue;
      crossing++;
      const id = (ring.attrs.mask || '').replace(/^url\(#(.*)\)$/, '$1'), m = masks[id];
      if (!m || !m.children.some((r) => r.attrs.fill === '#000' && covers(r, labelBox(w)))) bad.push(`${preset}${leftHanded ? ' left-handed' : ''}: the ${/now/.test(ring.attrs.class) ? 'NOW' : 'NEXT'} ring of ${ring.dataset.piece} runs through "${w.text}"`);
    }
  }
  assert.ok(crossing >= 4, `${crossing} crossings found (the closed hi-hat's NEXT ring on every preset and hand)`);
  assert.deepEqual(bad, []);
});

// Found in fix pass 2's screenshots: the drum picture's "next" tag kept its English width, so a longer
// word ran out of the tag (white letters on the light page). The tag fits its word; English is unchanged.
test('the "next" tag is as wide as its word', async () => {
  const { setLocale, registerLocale, t } = await import('../../src/core/i18n.js');
  const width = () => {
    const pieces = ['hihat-closed', 'kick', 'snare'];
    const { svg } = kitPicture(kitLayout({ preset: 'standard', leftHanded: false, hiddenPieces: [] }, pieces), pieces);
    const tag = svg.children.find((c) => c.tag === 'g' && c.attrs.class === 'play-next-tag');
    // Changed 21 Dec 2026 (screen fixes C9 b): the word is written into a tag only while it shows, so
    // its width is checked against the word itself.
    return { rect: +tag.children[0].attrs.width, text: t('play.nextTag').length * +tag.children[1].attrs['font-size'] * 0.55 };
  };
  const en = width();
  assert.equal(en.rect, 0.12, 'English keeps its tag');
  registerLocale('xx', { 'play.nextTag': 'afterwards' });
  setLocale('xx');
  try {
    assert.equal(t('play.nextTag'), 'afterwards');
    const long = width();
    assert.ok(long.rect >= long.text, `the tag (${long.rect}) holds a longer word (${long.text.toFixed(3)})`);
  } finally { setLocale('en'); }
});
