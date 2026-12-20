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
