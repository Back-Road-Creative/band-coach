// Play view for the guitar family and keyboard (plan Part B): the learner's
// setup (left-handed, capo, tuning) changes every view together; a chord box is
// exactly its cue's chord shape, open and unplayed strings included; NOW and NEXT
// differ without colour; everything is big enough on a phone and never cut off;
// the screen passes axe and works from the keyboard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRET, KEYS, TAB, BOXES, GUIDE, btn, openSong, openChart } from '../helpers/strings-play.mjs';
import { axeSource, scan, tabTo } from '../helpers/journey.mjs';

const PHONE = { width: 390, height: 844, mobile: true };
const stamps = async (page) => JSON.parse(await page.evaluate('JSON.stringify(window.__songsPlayStamps())')).cues;
// Light every cue (test hook) and read where each NOW dot sits: over the fret number it shows, or beyond the nut for 0
// (left of it; right of it when left-handed, the picture flipped left to right).
const PLACED = (left = false) => `(() => {
  const f = document.querySelector('.panel-songs-fret'), list = window.__songsCueList(), bad = [], left = ${left};
  list.cues.forEach((c, i) => {
    window.__songsShowCue(i);
    const nut = +f.querySelector('.fret-nut, .fret-gap').getAttribute('x1');
    for (const g of f.querySelectorAll('.play-dot.is-now')) {
      const dot = g.querySelector('circle'), fret = +g.dataset.name.split(':')[1], x = +dot.getAttribute('cx');
      const under = [...f.querySelectorAll('.fret-num')].find((e) => Math.abs(+e.getAttribute('x') - x) < 0.5);
      if (fret === 0 ? (left ? x <= nut : x >= nut) : !under || under.textContent !== String(fret)) bad.push([i, g.dataset.name, under && under.textContent]);
    }
  });
  return bad;
})()`;
function assertAgree(cues, at) {
  assert.ok(cues.length > 0, at);
  cues.forEach(({ want, views, strip }, i) => {
    for (const v of views) assert.deepEqual([v.cue, v.now, v.next], [String(i), want.now, want.next], `${at}, cue ${i}`);
    if (strip) assert.equal(strip.now, want.now, `${at}, cue ${i}: the strip`);
  });
}

test('left-handed, capo 2 and drop D change every view together: same strings and frets everywhere, the picture flipped left to right', async (t) => {
  const setup = { capo: 2, tuning: 'drop-d', leftHanded: true };
  const page = await openSong(t, { setup, prefs: { playView: 'both' } });
  const list = await page.evaluate('JSON.stringify(window.__songsCueList())').then(JSON.parse);
  assert.deepEqual(list.fretboard, { tuning: [38, 45, 50, 55, 59, 64], capo: 2 }, 'the cue list counts from the tuned strings and the capo');
  for (const c of list.cues) for (const x of c.targets) if (x.fret != null) assert.equal(list.fretboard.tuning[x.stringIndex] + 2 + x.fret, x.midi, 'every fret shown sounds the note');
  assertAgree(await stamps(page), 'left-handed, capo 2, drop D');
  assert.deepEqual(await page.evaluate(PLACED(true)), [], 'every dot sits over its own fret number (counted from the capo), an open string right of the nut');
  const f = await page.evaluate(`(() => { const f = ${FRET}, labels = [...f.querySelectorAll('.fret-label')].sort((a, b) => a.getAttribute('y') - b.getAttribute('y')).map((e) => e.textContent); return { labels, capo: !!f.querySelector('.fret-capo'), dim: !!f.querySelector('.fret-capo-dim'), nums: [...f.querySelectorAll('.fret-num')].map((e) => e.textContent) }; })()`);
  // Changed in fix pass 2 (recorded reason): strings are named by the note they sound with the capo
  // on, as Practice names them (src/core/strings.js stringLabel); before, Songs named the open string.
  // Changed (owner's decision): left-handed flips the picture left to right; the string order stays.
  assert.deepEqual(f.labels, ['1 F♯', '2 C♯', '3 A', '4 E', '5 B', '6 E'], 'left-handed: string 1 still on top; drop D with capo 2 sounds E');
  assert.equal(f.capo && f.dim, true, 'the capo is drawn and the frets behind it dimmed');
  assert.equal(f.nums[0], '1', 'fret numbers count from the capo, as the tab does');
  const tab = await page.evaluate(`[document.querySelector('.panel-songs-view[data-view="tab"]').dataset.capo, ${TAB}.getAttribute('aria-label'), [...${TAB}.querySelectorAll('.tab-string')].slice(0, 6).map((e) => e.textContent)]`);
  assert.equal(tab[0], '2');
  assert.match(tab[1], /^Tab, capo 2:/);
  assert.deepEqual(tab[2], ['F♯', 'C♯', 'A', 'E', 'B', 'E'], 'the tab is never mirrored: string 1 on top (named as the fretboard names them)');
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.waitFor(`${GUIDE} && ${GUIDE}.dataset.rows`, 8000);
  assert.equal(await page.evaluate(`${GUIDE}.dataset.rows`), '1 F♯|2 C♯|3 A|4 E|5 B|6 E', 'the strip\'s string rows follow the picture: string 1 on top');
  assert.deepEqual(page.exceptions, []);
});

test('ukulele and bass: their own strings, named, string 1 on top, and the views agree', async (t) => {
  for (const [instrument, labels] of [['uke', ['1 A', '2 E', '3 C', '4 G']], ['bass', ['1 G', '2 D', '3 A', '4 E']]]) {
    const page = await openSong(t, { instrument, prefs: { playView: 'both' } });
    assert.deepEqual(await page.evaluate(`[...${FRET}.querySelectorAll('.fret-label')].sort((a, b) => a.getAttribute('y') - b.getAttribute('y')).map((e) => e.textContent)`), labels, instrument);
    assertAgree(await stamps(page), instrument);
    assert.deepEqual(await page.evaluate(PLACED()), [], `${instrument}: every dot sits over its own fret number`);
    assert.deepEqual(page.exceptions, []);
  }
});

// The box drawn for each chord: its marks and dots read back as frets (null: not played).
const drawnShapes = (page) => page.evaluate(`Object.fromEntries([...${BOXES}.querySelectorAll('svg')].map((s) => {
  const base = +(s.querySelector('[data-base]') || { dataset: { base: 1 } }).dataset.base, frets = {};
  for (const m of s.querySelectorAll('[data-mark]')) frets[m.dataset.string] = m.dataset.mark === 'o' ? 0 : null;
  for (const d of s.querySelectorAll('[data-row]')) frets[d.dataset.string] = base + +d.dataset.row - 1;
  return [s.dataset.symbol, Object.keys(frets).sort((a, b) => a - b).map((k) => frets[k])];
}))`);

test('chord boxes: each is exactly its cue\'s shape, open (O) and unplayed (X) strings included, for both chord charts on guitar and ukulele', async (t) => {
  for (const instrument of ['gtr', 'uke']) {
    for (const song of ['Red River Valley (chords)', 'Oh! Susanna (chords)']) {
      const page = await openSong(t, { instrument, song });
      await page.waitFor(`!!${BOXES}`, 8000);
      const list = await page.evaluate('JSON.stringify(window.__songsCueList())').then(JSON.parse);
      const want = {};
      for (const c of list.cues) want[c.symbol] = c.targets.map((x) => (x.muted ? null : x.fret));
      assert.deepEqual(await drawnShapes(page), want, `${song} on ${instrument}`);
      assert.deepEqual(page.exceptions, []);
    }
  }
  const page = await openChart(t);
  const shapes = await drawnShapes(page);
  assert.deepEqual(shapes.C, [null, 3, 2, 0, 1, 0], 'C: low E not played, then 3 2 0 1 0');
  assert.deepEqual(shapes.D, [null, null, 0, 2, 3, 2], 'D: two strings not played');
});

test('left-handed chord boxes are flipped left to right: the low string on the right', async (t) => {
  const page = await openChart(t, { setup: { capo: 0, tuning: null, leftHanded: true } });
  const xs = await page.evaluate(`(() => { const s = ${BOXES}.querySelector('[data-symbol="C"]'), at = (i) => +(s.querySelector('[data-string="' + i + '"]').getAttribute('x') || s.querySelector('[data-string="' + i + '"]').getAttribute('cx')); return [at(0), at(5)]; })()`);
  assert.ok(xs[0] > xs[1], `the low E (${xs[0]}) is right of the high E (${xs[1]})`);
});

test('greyscale: NOW and NEXT differ in shape and words, not only colour, on the fretboard, the keyboard and the chord boxes', async (t) => {
  const page = await openSong(t, { viewport: PHONE });
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.waitFor(`${FRET}.dataset.cue === '1'`, 8000);
  const f = await page.evaluate(`(() => { const f = ${FRET}, cs = (e) => getComputedStyle(e); const now = f.querySelector('.play-dot-now'), next = f.querySelector('.play-dot-next'); return { nowDash: cs(now).strokeDasharray, nextDash: cs(next).strokeDasharray, nowW: parseFloat(cs(now).strokeWidth), nextW: parseFloat(cs(next).strokeWidth), nowFill: cs(now).fill, tag: f.querySelector('.play-next-tag.on').textContent }; })()`);
  assert.equal(f.nowDash, 'none', 'NOW: a solid ring');
  assert.notEqual(f.nextDash, 'none', 'NEXT: a dashed ring');
  assert.ok(f.nowW > f.nextW, 'NOW: the thicker ring');
  assert.notEqual(f.nowFill, 'none', 'NOW is filled');
  assert.equal(f.tag, 'next', 'NEXT also says so in words');
  const keys = await openSong(t, { instrument: 'kbd', viewport: PHONE });
  await keys.evaluate(`${btn('Play it')}.click()`);
  await keys.waitFor(`${KEYS}.dataset.cue === '1'`, 8000);
  const k = await keys.evaluate(`(() => { const k = ${KEYS}, cs = (e) => getComputedStyle(e); return { now: cs(k.querySelector('.play-key-now')).strokeDasharray, next: cs(k.querySelector('.play-key-next')).strokeDasharray, tag: k.querySelector('.play-next-tag.on').textContent }; })()`);
  assert.equal(k.now, 'none');
  assert.notEqual(k.next, 'none');
  assert.equal(k.tag, 'next');
  const chart = await openChart(t, { viewport: PHONE });
  await chart.evaluate(`${btn('Play it')}.click()`);
  await chart.waitFor(`${BOXES}.dataset.cue === '0'`, 8000);
  const b = await chart.evaluate(`(() => { const b = ${BOXES}, cs = (e) => getComputedStyle(e); const now = b.querySelector('svg.is-now .chord-frame'), next = b.querySelector('svg.is-next:not(.is-now) .chord-frame'); return { now: cs(now).strokeDasharray, nowW: parseFloat(cs(now).strokeWidth), next: cs(next).strokeDasharray, tag: b.querySelector('svg.is-next .play-next-tag.on').textContent }; })()`);
  assert.equal(b.now, 'none');
  assert.notEqual(b.next, 'none');
  assert.ok(b.nowW >= 4);
  assert.equal(b.tag, 'next');
});

// Light every cue of the whole-piece step in turn (test hook) and measure what the fretboard draws.
const MEASURE = `(() => {
  window.__songsPlayStamps({ step: -1 });
  const f = ${FRET}, tab = ${TAB}, list = window.__songsCueList(), capo = list.fretboard.capo, out = { dots: [], missing: [], nums: [] };
  const s = (svg) => svg.getBoundingClientRect().width / svg.viewBox.baseVal.width, W = f.viewBox.baseVal.width, H = f.viewBox.baseVal.height;
  for (const e of tab.querySelectorAll('.tab-note text')) out.nums.push(+e.getAttribute('font-size') * s(tab));
  list.cues.forEach((c, i) => {
    window.__songsShowCue(i);
    for (const d of f.querySelectorAll('circle.play-dot-now, circle.play-dot-next')) out.dots.push([2 * d.r.baseVal.value * s(f), d.cx.baseVal.value - d.r.baseVal.value, d.cx.baseVal.value + d.r.baseVal.value, d.cy.baseVal.value, W, H]);
    for (const x of c.targets) if (x.fret > 0 && (capo + x.fret < +f.dataset.lo || capo + x.fret > +f.dataset.hi)) out.missing.push([i, x.string, x.fret]);
  });
  const fb = f.getBoundingClientRect(), tb = tab.getBoundingClientRect();
  return { ...out, cues: list.cues.length, right: Math.max(fb.right, tb.right), view: innerWidth, page: document.documentElement.scrollWidth };
})()`;

test('phone: tab numbers at least 14 px, dots at least 28 px, every lit fret on screen, nothing cut off, no sideways scroll', async (t) => {
  for (const [instrument, song] of [['gtr', 'Hot Cross Buns'], ['gtr', 'Old Joe Clark'], ['bass', 'Frère Jacques'], ['uke', 'Ode to Joy (theme)'], ['mandolin', 'Soldier\'s Joy'], ['banjo-5-string', 'Minuet in G']]) {
    const page = await openSong(t, { instrument, song, viewport: PHONE, prefs: { playView: 'both' } });
    const r = await page.evaluate(MEASURE);
    const at = `${song} on ${instrument}`;
    assert.ok(r.cues > 0 && r.dots.length >= r.cues, `${at}: every cue lit something`);
    for (const n of r.nums) assert.ok(n >= 14 - 0.01, `${at}: a tab number is ${n.toFixed(1)} px`);
    for (const [d, x0, x1, cy, W, H] of r.dots) {
      assert.ok(d >= 28, `${at}: a dot is ${d.toFixed(1)} px across`);
      assert.ok(x0 >= 0 && x1 <= W && cy > 0 && cy < H, `${at}: a dot is inside the picture`);
    }
    assert.deepEqual(r.missing, [], `${at}: every fret a cue lights is inside the fretboard's window`);
    assert.ok(r.right <= r.view, `${at}: the fretboard and the tab fit the screen`);
    assert.ok(r.page <= 390, `${at}: no sideways scroll`);
    assert.deepEqual(page.exceptions, []);
  }
});

test('the Play view passes axe at rest and while playing, and its choice works from the keyboard', async (t) => {
  for (const [instrument, open] of [['gtr', openSong], ['kbd', openSong], ['gtr', openChart]]) {
    const page = await open(t, { instrument, viewport: PHONE });
    await page.evaluate(axeSource);
    await scan(page, `${instrument} play view at rest`);
    await page.evaluate(`${btn('Play it')}.click()`);
    await new Promise((r) => setTimeout(r, 900));
    await scan(page, `${instrument} play view while playing`);
    if (open === openSong) {
      await tabTo(page, '[data-play-view="both"]', 140);
      await page.press('Enter');
      await page.waitFor("document.querySelector('[data-play-view=\"both\"]').getAttribute('aria-pressed') === 'true'");
      assert.equal(await page.evaluate('document.activeElement.dataset.playView'), 'both', 'focus stays on the choice after it redraws');
      await scan(page, `${instrument} play view, both`);
    }
    assert.deepEqual(page.exceptions, []);
  }
});
