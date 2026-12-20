// The drum picture's mark of the newest hit (src/ui/songs/try-marks.js padMark). Fix pass 2, item 11:
// a microphone hit the judge pairs with nothing (detection noise it forgives) has no mark of its own,
// and must not wipe the mark the last real hit left on its pad.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const el = (tag) => ({ tag, attrs: {}, children: [], dataset: {}, setAttribute(k, v) { this.attrs[k] = String(v); }, appendChild(c) { c.parent = this; this.children.push(c); return c; }, remove() { const p = this.parent; p.children.splice(p.children.indexOf(this), 1); }, get firstChild() { return this.children[0]; } });
globalThis.document = { createElementNS: (ns, tag) => el(tag) };
const { padMark } = await import('../../src/ui/songs/try-marks.js');

function kit() {
  const svg = el('svg'), pads = {};
  for (const id of ['kick', 'snare']) pads[id] = { getBBox: () => ({ x: 0.5, y: 0.5, width: 0.2, height: 0.2 }) };
  svg.querySelector = (sel) => {
    if (sel === '.play-mark') return svg.children.find((c) => c.attrs.class === 'play-mark') || null;
    const m = sel.match(/data-piece="([^"]+)"/);
    return m ? pads[m[1]] || null : null;
  };
  return svg;
}

test('a hit with no mark leaves the last mark on its pad', () => {
  const svg = kit();
  padMark(svg, 'snare', 'on-time');
  assert.equal(svg.dataset.mark, 'snare on-time');
  padMark(svg, 'kick', null);
  assert.equal(svg.dataset.mark, 'snare on-time', 'still the snare\'s mark');
  assert.equal(svg.children.filter((c) => c.attrs.class === 'play-mark').length, 1);
  padMark(svg, null, null);
  assert.equal(svg.dataset.mark, 'snare on-time', 'nor does a hit with no drum');
});

test('a new marked hit replaces the mark, and one on no pad clears it', () => {
  const svg = kit();
  padMark(svg, 'snare', 'on-time');
  padMark(svg, 'kick', 'late');
  assert.equal(svg.dataset.mark, 'kick late');
  assert.equal(svg.children.filter((c) => c.attrs.class === 'play-mark').length, 1);
  padMark(svg, 'tom-high', 'extra');
  assert.equal(svg.dataset.mark, undefined, 'a drum not drawn here takes the old mark away');
  assert.equal(svg.children.length, 0);
});
