// The trainer's canvas fretboard (drawFret) used to ignore the capo and
// left-handed choices the "How to play it" panel honours. It now reads the
// same saved setup (instrumentSetup) so the two agree. window.__coach.fretView()
// is a dev-hook record of the last drawn board: {leftHanded, capo, nutX, W,
// labels, labelX, labelAlign, dots:[{string, fret, x, y, kind}]} -- kind 'hint' (heard pitch) or 'target'.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

const setup = (page, entry, id = 'gtr') => page.evaluate(`(() => {
  const c = window.__coach; c.setMod(${JSON.stringify(id)});
  c.db().panels = Object.assign(c.db().panels || {}, { fingerings: { byInstrument: { ${JSON.stringify(id)}: ${JSON.stringify(entry)} } } });
  document.getElementById('playBtn').click();
})()`);
// Reveal a target: string 2 (B), fret 3 = D4 (62), string 1 = high E.
const target = (page, info) => page.evaluate(`(() => { const e = window.__coach.cur(); e.info = Object.assign({}, e.info, ${JSON.stringify(info)}); e.reveal = true; })()`);
const view = async (page, pred) => { await page.waitFor(`(() => { const v = window.__coach.fretView(); return v && (${pred}) })()`, 4000); return page.evaluate('JSON.parse(JSON.stringify(window.__coach.fretView()))'); };
const tgt = v => v.dots.filter(d => d.kind === 'target');

test('default setup: right-handed, no capo, target at its own string/fret, nut on the left', async (t) => {
  const page = await launchPage(HTML_PATH); t.after(() => page.close());
  await setup(page, { capo: 0, leftHanded: false });
  await page.waitFor('window.__coach.task()');
  await target(page, { midi: 62, string: 2, fret: 3 });
  const v = await view(page, 'v.dots.some(d => d.kind === "target" && d.string === 2)');
  assert.equal(v.leftHanded, false); assert.equal(v.capo, 0);
  assert.ok(v.nutX < v.W / 2, 'nut on the left');
  assert.deepEqual(tgt(v).map(d => [d.string, d.fret]), [[2, 3]]);
  assert.ok(tgt(v)[0].x > v.nutX, 'fret 3 is to the right of the nut');
  // the pre-existing geometry, unchanged: nut at 15% of the width, open-string dots 3.5% left of it
  assert.ok(Math.abs(v.nutX - v.W * 0.15) < 1e-6);
  await target(page, { midi: 64, string: 1, fret: 0 });
  const o = await view(page, 'v.dots.some(d => d.kind === "target" && d.string === 1)');
  assert.ok(Math.abs(tgt(o)[0].x - v.W * 0.115) < 1e-6);
});

// Changed (owner's decision): left-handed is the usual left-handed view, the board flipped left to
// right: the nut on the right, higher frets to the left, string 1 still on top. The labels move to
// the right of the nut and read left to right (never mirrored glyphs).
test('left-handed: the board is flipped left to right, nut on the right, string order and labels unchanged', async (t) => {
  const page = await launchPage(HTML_PATH); t.after(() => page.close());
  await setup(page, { capo: 0, leftHanded: false });
  await page.waitFor('window.__coach.task()');
  await target(page, { midi: 62, string: 2, fret: 3 });
  const r = await view(page, 'v.dots.some(d => d.kind === "target" && d.string === 2)');
  await target(page, { midi: 64, string: 1, fret: 0 });
  const ro = await view(page, 'v.dots.some(d => d.kind === "target" && d.string === 1)');
  await setup(page, { capo: 0, leftHanded: true });
  await page.waitFor('window.__coach.task()');
  await target(page, { midi: 62, string: 2, fret: 3 });
  const l = await view(page, 'v.leftHanded && v.dots.some(d => d.kind === "target" && d.string === 2)');
  assert.equal(r.labelAlign, 'right', 'right-handed labels end at the nut side');
  assert.ok(l.nutX > l.W / 2, 'nut on the right');
  assert.ok(Math.abs(l.nutX - (l.W - r.nutX)) < 1e-6, 'the nut is where the right-handed one is, reflected');
  assert.deepEqual(tgt(l).map(d => [d.string, d.fret]), [[2, 3]], 'same string and fret');
  assert.ok(Math.abs(tgt(l)[0].x - (l.W - tgt(r)[0].x)) < 1e-6, 'fret 3 is reflected: left of the nut');
  assert.ok(tgt(l)[0].x < l.nutX);
  assert.equal(tgt(l)[0].y, tgt(r)[0].y, 'string 2 stays in its row');
  assert.deepEqual(l.labels, r.labels, 'the same labels, string 1 first (on top)');
  assert.ok(l.labelX > l.nutX && l.labelAlign === 'left', 'labels sit right of the nut and read left to right');
  await target(page, { midi: 64, string: 1, fret: 0 });
  const lo = await view(page, 'v.leftHanded && v.dots.some(d => d.kind === "target" && d.string === 1)');
  assert.ok(Math.abs(tgt(lo)[0].x - (lo.W - tgt(ro)[0].x)) < 1e-6, 'an open string sits beyond the nut, on the right');
  assert.ok(tgt(lo)[0].x > lo.nutX);
});

// Changed in Part E (recorded reason): a string item's fret now counts from the
// capo, as the tab, the cue list and the How panel count it (src/core/strings.js
// stringItemTarget). Before, "string 1, open" under capo 2 asked for E4, which the
// capo'd string cannot play, and lit every place with the letter E at any octave;
// now it is F#4, the string at the capo, shown once. `fret` in fretView().dots is
// where the dot sits on the drawn board, counted from the nut.
test('capo 2: a string item counts frets from the capo and is drawn once, at capo + fret', async (t) => {
  const page = await launchPage(HTML_PATH); t.after(() => page.close());
  await setup(page, { capo: 2, leftHanded: false });
  await page.waitFor('window.__coach.task()');
  const real = id => page.evaluate(`(() => { const e = window.__coach.cur(); e.info = window.__coach.inf(${JSON.stringify(id)}); e.reveal = true; return JSON.parse(JSON.stringify(e.info)); })()`);
  const open = await real('s1f0');
  assert.deepEqual([open.midi, open.string, open.fret], [66, 1, 0], 'string 1 open under capo 2 sounds F#4');
  assert.match(open.label, /string 1, open/);
  const v = await view(page, 'v.capo === 2 && v.dots.some(d => d.kind === "target" && d.string === 1)');
  assert.deepEqual(tgt(v).map(d => [d.string, d.fret]), [[1, 2]], 'one dot, on the capo');
  const fretted = await real('s1f2');
  assert.deepEqual([fretted.midi, fretted.fret], [68, 2]);
  const w = await view(page, 'v.dots.some(d => d.kind === "target" && d.string === 1 && d.fret === 4)');
  assert.deepEqual(tgt(w).map(d => [d.string, d.fret]), [[1, 4]], 'fret 2 from the capo is the 4th fret on the board');
  assert.ok(tgt(w).every(d => d.fret >= 2), 'no target behind the capo');
});

test('an alternate tuning: a string item names and judges the tuned string (drop D: string 6 open is D2)', async (t) => {
  const page = await launchPage(HTML_PATH); t.after(() => page.close());
  await setup(page, { capo: 0, leftHanded: false, tuning: 'drop-d' });
  await page.waitFor('window.__coach.task()');
  const i = await page.evaluate("JSON.parse(JSON.stringify(window.__coach.inf('s6f0')))");
  assert.deepEqual([i.midi, i.string, i.fret], [38, 6, 0]);
  assert.match(i.label, /^Low D: string 6, open$/);
  assert.equal((await page.evaluate("window.__coach.inf('s5f0')")).midi, 45, 'the other strings are unchanged');
});

for (const [capo, label] of [[0, 'control: no capo'], [2, 'capo 2']]) {
  test(`${label}: hint dots for a heard E4 ${capo ? 'skip frets behind the capo' : 'include the open string'}`, async (t) => {
    const page = await launchPage(HTML_PATH); t.after(() => page.close());
    await setup(page, { capo, leftHanded: false });
    await page.waitFor('window.__coach.task()');
    // E4 (64.0): open high E (string 1, fret 0), string 2 fret 5, string 3 fret 9 ...
    await page.evaluate('window.__coach.testPluck(329.63, [0])');
    const v = await view(page, 'v.dots.some(d => d.kind === "hint")');
    const hints = v.dots.filter(d => d.kind === 'hint');
    assert.ok(hints.some(d => d.string === 2 && d.fret === 5));
    assert.equal(hints.some(d => d.fret < capo), false, 'nothing behind the capo');
    assert.equal(hints.some(d => d.string === 1 && d.fret === 0), capo === 0);
  });
}
