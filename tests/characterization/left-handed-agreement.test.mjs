// Left-handed guitar: Practice, How to play it, the Songs fretboard and the chord
// boxes cannot disagree on which way the instrument faces. Each view is read off
// what it actually drew, for the same saved setup (Fingerings: left-handed on or
// off): the side the nut is on, the way higher frets go, and the string on top.
// Right-handed: nut left, frets go right, low string on a chord box's left.
// Left-handed: everything flipped left to right; string 1 stays on top everywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { FRET, BOXES, openSong, openChart } from '../helpers/strings-play.mjs';

const SET_UP = (leftHanded) => `(() => { const db = window.__coach.db(); db.panels = db.panels || {}; db.panels.fingerings = { byInstrument: { gtr: { capo: 0, tuning: null, leftHanded: ${leftHanded} } } }; })()`;

async function practiceAndHow(t, leftHanded) {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate(SET_UP(leftHanded));
  await page.evaluate("document.getElementById('playBtn').click()");
  await page.waitFor('window.__coach.task()');
  // Reveal string 2, fret 3 on the board.
  await page.evaluate("(() => { const e = window.__coach.cur(); e.info = Object.assign({}, e.info, { midi: 62, string: 2, fret: 3 }); e.reveal = true; })()");
  await page.waitFor(`(() => { const v = window.__coach.fretView(); return v && v.leftHanded === ${leftHanded} && v.dots.some(d => d.kind === 'target' && d.string === 2); })()`, 4000);
  const v = JSON.parse(await page.evaluate('JSON.stringify(window.__coach.fretView())'));
  const dot = v.dots.find((d) => d.kind === 'target');
  const practice = { nut: v.nutX > v.W / 2 ? 'right' : 'left', frets: dot.x < v.nutX ? 'left' : 'right', top: v.labels[v.labelY.indexOf(Math.min(...v.labelY))] };
  await page.evaluate("document.getElementById('playBtn').click()");
  await page.evaluate("window.__coach.openPanel('fingerings')");
  await page.evaluate("(() => { const s = document.getElementById('fingInstrument'); s.value = 'gtr'; s.dispatchEvent(new Event('change')); })()");
  await page.waitFor("document.querySelector('.fing-fretboard .fing-string [data-fret=\"5\"]')");
  assert.equal(await page.evaluate("document.getElementById('fingLeftHanded').checked"), leftHanded, 'the panel reads the same saved setup');
  const h = await page.evaluate(`(() => { const row = document.querySelector('.fing-fretboard .fing-string'), x = (e) => e.getBoundingClientRect().left;
    return { f0: x(row.querySelector('[data-fret="0"]')), f5: x(row.querySelector('[data-fret="5"]')), top: row.querySelector('.fing-string-label').textContent }; })()`);
  const how = { nut: h.f0 > h.f5 ? 'right' : 'left', frets: h.f5 < h.f0 ? 'left' : 'right', top: h.top };
  return { practice, how };
}

async function songsPicture(t, leftHanded) {
  const page = await openSong(t, { setup: { capo: 0, tuning: null, leftHanded } });
  await page.waitFor(`${FRET} && ${FRET}.querySelector('.fret-nut')`, 8000);
  const f = await page.evaluate(`(() => { const f = ${FRET}, W = +f.getAttribute('viewBox').split(' ')[2], wires = [...f.querySelectorAll('[data-fret]')].map((e) => [+e.dataset.fret, +e.getAttribute('x1')]).sort((a, b) => a[0] - b[0]);
    const labels = [...f.querySelectorAll('.fret-label')].sort((a, b) => a.getAttribute('y') - b.getAttribute('y'));
    return { W, nut: +f.querySelector('.fret-nut').getAttribute('x1'), lo: wires[0][1], hi: wires.at(-1)[1], top: labels[0].textContent, anchor: labels[0].getAttribute('text-anchor') }; })()`);
  return { nut: f.nut > f.W / 2 ? 'right' : 'left', frets: f.hi < f.lo ? 'left' : 'right', top: f.top, anchor: f.anchor };
}

async function chordBox(t, leftHanded) {
  const page = await openChart(t, { setup: { capo: 0, tuning: null, leftHanded } });
  const s = await page.evaluate(`(() => { const svg = ${BOXES}.querySelector('[data-symbol="G"]'), lines = [...svg.querySelectorAll('.fret-string')].map((e) => +e.getAttribute('x1'));
    return { low: lines[0], high: lines.at(-1) }; })()`);
  return { lowString: s.low > s.high ? 'right' : 'left' };
}

for (const leftHanded of [false, true]) {
  test(`${leftHanded ? 'left' : 'right'}-handed: Practice, How to play it, the Songs fretboard and the chord boxes face the same way`, async (t) => {
    const { practice, how } = await practiceAndHow(t, leftHanded);
    const songs = await songsPicture(t, leftHanded);
    const box = await chordBox(t, leftHanded);
    const want = leftHanded ? { nut: 'right', frets: 'left' } : { nut: 'left', frets: 'right' };
    assert.deepEqual({ nut: practice.nut, frets: practice.frets }, want, 'Practice');
    assert.deepEqual({ nut: how.nut, frets: how.frets }, want, 'How to play it');
    assert.deepEqual({ nut: songs.nut, frets: songs.frets }, want, 'Songs fretboard');
    assert.equal(box.lowString, want.nut, 'chord box: the low string is on the nut\'s side of the sideways board');
    // String 1 (high E) on top in every view, for either hand.
    assert.equal(practice.top, '1 E', 'Practice: string 1 on top');
    assert.equal(songs.top, '1 E', 'Songs: string 1 on top');
    assert.equal(how.top, 'E4', 'How to play it: the high E string on top');
    assert.equal(songs.anchor, leftHanded ? 'start' : 'end', 'Songs labels read left to right from the nut side');
  });
}
