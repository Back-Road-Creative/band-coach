// Left-handed guitar family: the usual left-handed view, flipped left to right. On a
// sideways fretboard the nut and the first fret are on the RIGHT and higher frets go
// left; on a chord box the low string is on the right. String order top to bottom is
// the same as right-handed (string 1 on top, as on the tab), and text is never
// mirrored: a label moves to the other side and keeps reading left to right.
// Checked here: the one rule (src/core/strings.js), the Songs fretboard and chord
// boxes (src/ui/songs/play-view.js: every shape of the left-handed picture is the
// right-handed one reflected, for guitar, banjo with its short 5th string, and
// ukulele, with NOW and NEXT drawn) and the strip's rows (src/core/beat-cues.js).
// Practice, the How panel and the agreement between all four are checked in the
// browser (tests/characterization/left-handed-agreement.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flipX, rowFromTop, drawIndex } from '../../src/core/strings.js';
import { guideSpec } from '../../src/core/beat-cues.js';
import { byId } from '../../src/instruments/index.js';
import { fretTarget } from '../../src/core/strings.js';

// The least of an SVG/HTML DOM the pictures need.
const node = (tag) => ({
  tag, attrs: {}, children: [], dataset: {}, text: undefined,
  classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
  setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
  appendChild(c) { this.children.push(c); return c; }, append(...c) { this.children.push(...c); },
  replaceChildren(...c) { this.children = c; }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {},
  set textContent(v) { this.text = v; }, get textContent() { return this.text; },
});
globalThis.document = { createElementNS: (ns, tag) => node(tag), createElement: (tag) => node(tag) };
globalThis.window = globalThis;
globalThis.__DEBUG_HOOK__ = false;
const { fretPicture, chordBoxes } = await import('../../src/ui/songs/play-view.js');

const leaves = (n, skip, out = []) => {
  if (skip(n)) return out;
  if (!n.children.length) out.push(n);
  for (const c of n.children) leaves(c, skip, out);
  return out;
};
const num = (v) => +v;
const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} is not ${b}`);
// Every shape of `left` is `right` reflected about x = W/2, the same shape at the same height; a text
// keeps its words and its anchor swaps sides (end <-> start), so it reads left to right. Nothing is
// drawn mirrored (no transform).
function assertMirror(right, left, W, skip, where) {
  const a = leaves(right, skip), b = leaves(left, skip);
  assert.equal(b.length, a.length, where + ': the same shapes');
  a.forEach((r, i) => {
    const l = b[i], at = `${where} ${r.tag}#${i} ${r.attrs.class || ''}`;
    assert.equal(l.tag, r.tag, at);
    assert.equal(l.attrs.transform, undefined, at + ': not mirrored by a transform');
    for (const k of ['y', 'y1', 'y2', 'cy', 'r', 'width', 'height', 'class', 'data-string', 'data-fret']) assert.equal(l.attrs[k], r.attrs[k], at + ' ' + k);
    if (r.tag === 'line') { close(num(l.attrs.x1), W - num(r.attrs.x1), at + ' x1'); close(num(l.attrs.x2), W - num(r.attrs.x2), at + ' x2'); }
    if (r.tag === 'circle') close(num(l.attrs.cx), W - num(r.attrs.cx), at + ' cx');
    if (r.tag === 'rect') close(num(l.attrs.x), W - num(r.attrs.x) - num(r.attrs.width), at + ' x');
    if (r.tag === 'text') {
      close(num(l.attrs.x), W - num(r.attrs.x), at + ' x');
      assert.equal(l.text, r.text, at + ': the same words');
      const swap = { end: 'start', start: 'end', middle: 'middle' };
      assert.equal(l.attrs['text-anchor'], swap[r.attrs['text-anchor'] || 'start'], at + ' anchor');
    }
  });
}
const isTag = (n) => /play-next-tag/.test(n.attrs.class || '');

// A list as the cue list gives it: fretboard + cues of placed targets.
const listOf = (instrument, places, capo = 0) => {
  const tuning = instrument.tuning, short = instrument.shortString;
  return {
    fretboard: { tuning, capo, ...(short ? { short } : {}) },
    cues: places.map((group, n) => ({ n, symbol: 'C' + n, targets: group.map(([si, fret]) => fretTarget(tuning, si, fret, capo)) })),
  };
};

test('the one rule: flipX reflects a picture left to right; string rows never depend on the hand', () => {
  assert.equal(flipX(78, 360, false), 78);
  assert.equal(flipX(78, 360, true), 282);
  assert.equal(flipX(flipX(40, 360, true), 360, true), 40, 'flipping twice is the identity');
  for (let n = 4; n <= 6; n++) for (let i = 0; i < n; i++) assert.equal(rowFromTop(i, n), n - 1 - i, 'string 1 (the highest) on top');
  assert.equal(rowFromTop.length, 2, 'the row takes no hand');
  assert.equal(drawIndex(0, 6, false), 0, 'a chord box: low string on the left ...');
  assert.equal(drawIndex(0, 6, true), 5, '... and on the right when left-handed');
});

const CASES = [
  // guitar: open high E, a fretted note, a three-string chord (the muted-string crosses), NEXT on the same and other strings
  ['guitar', byId.gtr, [[[5, 0]], [[3, 7], [4, 5]], [[0, 3], [1, 2], [5, 0]], [[2, 2]]], 0],
  ['guitar, capo 2', byId.gtr, [[[1, 3]], [[5, 0]], [[0, 5]]], 2],
  // banjo: the short 5th string (stringIndex 0, from fret 5) played open, then fretted notes higher up
  ['banjo', byId['banjo-5-string'], [[[0, 0]], [[1, 2]], [[4, 9]], [[3, 0], [0, 0]]], 0],
  ['ukulele', byId.uke, [[[3, 0]], [[0, 2]], [[2, 3], [1, 0]]], 0],
];

for (const [name, inst, places, capo] of CASES) {
  test(`Songs fretboard, ${name}: left-handed is the right-handed picture reflected, NOW and NEXT included`, () => {
    assert.ok(inst && Array.isArray(inst.tuning), name + ' exists');
    const list = listOf(inst, places, capo);
    for (let now = 0; now < places.length; now++) {
      const R = fretPicture(list), L = fretPicture(list, { leftHanded: true });
      const state = { now, next: now + 1 < places.length ? now + 1 : null };
      R.show(state, list); L.show(state, list);
      const W = +R.svg.attrs.viewBox.split(' ')[2];
      assert.equal(L.svg.attrs.viewBox, R.svg.attrs.viewBox);
      assertMirror(R.svg, L.svg, W, isTag, `${name} cue ${now}`);
      // The NEXT tag stays inside the picture and its word is not mirrored.
      for (const g of leaves(L.svg, () => false).filter((n) => n.tag === 'text' && n.text === 'next')) assert.ok(+g.attrs.x > 0 && +g.attrs.x < W, 'tag inside');
    }
  });
}

test('Songs fretboard, left-handed guitar: the nut is on the right, higher frets go left, string 1 on top, labels on the right', () => {
  const list = listOf(byId.gtr, [[[3, 2]], [[3, 5]]]);
  const L = fretPicture(list, { leftHanded: true }), R = fretPicture(list);
  L.show({ now: 0, next: 1 }, list); R.show({ now: 0, next: 1 }, list);
  const W = +L.svg.attrs.viewBox.split(' ')[2], all = leaves(L.svg, () => false);
  const nut = all.find((n) => /fret-nut/.test(n.attrs.class || ''));
  assert.ok(+nut.attrs.x1 > W / 2, 'the nut is on the right');
  const wires = all.filter((n) => n.attrs['data-fret']).map((n) => [+n.attrs['data-fret'], +n.attrs.x1]);
  for (let i = 1; i < wires.length; i++) assert.ok(wires[i][1] < wires[i - 1][1], 'fret ' + wires[i][0] + ' is left of fret ' + wires[i - 1][0]);
  const strings = all.filter((n) => n.tag === 'line' && n.attrs.class === 'fret-string').map((n) => [n.attrs['data-string'], +n.attrs.y1]);
  assert.deepEqual(strings.sort((a, b) => a[1] - b[1]).map((s) => s[0]), ['1', '2', '3', '4', '5', '6'], 'string 1 on top, as right-handed');
  const labels = all.filter((n) => n.attrs.class === 'fret-label');
  assert.ok(labels.every((n) => +n.attrs.x > +nut.attrs.x1 && n.attrs['text-anchor'] === 'start'), 'labels sit right of the nut and read left to right');
  assert.deepEqual(labels.map((n) => n.text), leaves(R.svg, () => false).filter((n) => n.attrs.class === 'fret-label').map((n) => n.text), 'the same words');
  const now = all.find((n) => n.tag === 'circle' && /play-dot-now/.test(n.attrs.class));
  const nowNum = all.find((n) => n.tag === 'text' && n.text === '2');
  assert.ok(+now.attrs.cx < +nut.attrs.x1, 'the NOW dot is left of the nut');
  close(+nowNum.attrs.x, +now.attrs.cx, 'the fret number sits in the NOW dot');
  const wire = (f) => wires.find((w) => w[0] === f)[1];
  assert.ok(+now.attrs.cx < wire(1) && +now.attrs.cx > wire(2), 'fret 2 is between the 1st and 2nd fret wires');
  const next = all.find((n) => n.tag === 'circle' && /play-dot-next/.test(n.attrs.class));
  assert.ok(+next.attrs.cx < +now.attrs.cx, 'NEXT (fret 5) is further left than NOW (fret 2)');
});

test('Songs fretboard, left-handed banjo: the short 5th string starts at the 5th fret, left of the nut', () => {
  const list = listOf(byId['banjo-5-string'], [[[0, 0]], [[1, 7]]]);
  const L = fretPicture(list, { leftHanded: true });
  L.show({ now: 0, next: 1 }, list);
  const all = leaves(L.svg, () => false), nutX = +all.find((n) => /fret-nut/.test(n.attrs.class || '')).attrs.x1;
  const peg = all.find((n) => n.attrs.class === 'fret-peg'), wire5 = all.find((n) => n.attrs['data-fret'] === '5');
  close(+peg.attrs.cx, +wire5.attrs.x1, 'the peg sits on the 5th fret wire');
  assert.ok(+peg.attrs.cx < nutX, 'left of the nut');
  const fifth = all.find((n) => n.attrs.class === 'fret-string' && n.attrs['data-string'] === '5');
  assert.ok(Math.max(+fifth.attrs.x1, +fifth.attrs.x2) <= +peg.attrs.cx + 1e-6, 'the playing length of the 5th string runs left from its peg, never across the low frets');
  const open = all.find((n) => n.tag === 'circle' && /play-dot-now/.test(n.attrs.class));
  assert.ok(+open.attrs.cx > nutX, 'its open-string ring sits beyond the nut, on the right');
});

test('chord boxes: left-handed is the right-handed box reflected (low string on the right); the chord name still reads', () => {
  const list = listOf(byId.gtr, [[[0, 3], [1, 2], [2, 0], [3, 0], [4, 0], [5, 3]], [[0, 8], [1, 10], [2, 10], [3, 9], [4, 8], [5, 8]]]);
  list.cues[0].targets[2].open = true;
  const R = chordBoxes(list), L = chordBoxes(list, { leftHanded: true });
  assert.equal(L.el.children.length, 2);
  L.el.children.forEach((box, i) => {
    const r = R.el.children[i], W = +box.attrs.viewBox.split(' ')[2];
    const skip = (n) => isTag(n) || /chord-name/.test(n.attrs.class || '');
    assertMirror(r, box, W, skip, 'box ' + i);
    const strings = leaves(box, () => false).filter((n) => n.attrs.class === 'fret-string');
    assert.ok(+strings[0].attrs.x1 > +strings[5].attrs.x1, 'the low string (drawn first) is on the right');
    const name = leaves(box, () => false).find((n) => /chord-name/.test(n.attrs.class));
    assert.equal(name.attrs.x, leaves(r, () => false).find((n) => /chord-name/.test(n.attrs.class)).attrs.x, 'the chord name stays where it reads');
  });
  const base = leaves(L.el.children[1], () => false).find((n) => n.attrs.class === 'chord-base');
  assert.equal(base.text, '8', 'the base fret number is the same');
  assert.ok(+base.attrs.x > 55, 'and sits on the right, beside the first row');
});

test('the strip keeps string 1 on top for a left-handed player, as the fretboard does', () => {
  const song = { ticksPerQuarter: 480, metre: { num: 4, den: 4 } };
  const list = listOf(byId.gtr, [[[5, 0]], [[3, 7]]]);
  list.cues.forEach((c, i) => { Object.assign(c, { kind: 'fret', startSec: i }); c.targets.forEach((x) => Object.assign(x, { n: i, durSec: 1 })); });
  Object.assign(list, { allowed: { runway: true, names: true }, beats: [] });
  const right = guideSpec({ song, cueList: list }), left = guideSpec({ song, cueList: list, leftHanded: true });
  assert.deepEqual(left.rowText, right.rowText);
  assert.equal(left.rowText[0], '1 E');
  assert.deepEqual(left.notes.map((n) => [n.row, n.name]), right.notes.map((n) => [n.row, n.name]));
  assert.deepEqual(right.notes.map((n) => [n.row, n.name]), [[0, '1:0'], [2, '3:7']]);
});
