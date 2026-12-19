// J-C1 (strum-along): type "G C G D" into Songs' Add a song, get a
// strum-along lesson on the guitar, and have strummed chords judged on the
// beat -- the right chords on time pass, a chord with no third fails, a late
// strum fails. Real clicks through the built dist/band-coach.html; the
// chord sound itself is delivered as chroma frames (and strum onsets)
// through window.__coach.songsStrumAt, stamped from the try's own start, the
// same no-lateness technique songsNoteAt gives the note lessons
// (tests/helpers/songs-note.mjs). The frames are computed here from
// synthetic strummed guitar chords (the method tests/unit/strum.test.mjs
// measures), run through the app's own chroma(). No real guitar or real
// microphone is involved: this proves the wiring and the judging, not a
// real instrument.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { chroma } from '../../src/audio/chords.js';

const SR = 48000, FFT = 8192;
const SHAPES = { G: [43, 47, 50, 55, 59, 67], C: [48, 52, 55, 60, 64], D: [50, 57, 62, 66], Cno3: [48, 55, 60, 67] };

function strummedChroma(midis, tSince) {
  const n = FFT / 2, hz = SR / FFT, p = new Float64Array(n);
  midis.forEach((m, i) => {
    const t0 = i * 0.012;
    if (tSince < t0) return;
    const dt = tSince - t0, f0 = 440 * 2 ** ((m - 69) / 12);
    for (let h = 1; h <= 6; h++) { const b = Math.round(f0 * h / hz); if (b < n) p[b] += (1 / h) * Math.exp(-dt * (1 + 0.5 * (h - 1)) / 1.2); }
  });
  return chroma(Float64Array.from(p, (x) => (x > 0 ? 10 * Math.log10(x) : -160)), SR);
}

// Frames every 50 ms for a list of strums { at, shape }, each ringing until the next.
function framesFor(strums, until) {
  const out = [];
  strums.forEach((s) => out.push({ t: s.at, onset: true, chroma: null }));
  for (let t = 0; t <= until; t += 0.05) {
    const cur = strums.filter((s) => s.at <= t).pop();
    if (cur) out.push({ t, onset: false, chroma: Array.from(strummedChroma(SHAPES[cur.shape], t - cur.at)) });
  }
  return out.sort((a, b) => a.t - b.t);
}

const heading = (page) => page.evaluate("(document.querySelector('.panel-songs-practice h4') || {}).textContent || ''");
const verdict = (page) => page.evaluate("(document.querySelector('.panel-songs-verdict') || {}).textContent || ''");

// Your turn -> wait for listening -> deliver every frame -> Stop and check, in one page turn.
async function tryWith(page, frames) {
  await page.evaluate(`(async () => {
    const btn = (label) => Array.from(document.querySelectorAll('.panel-songs-practice button')).find((b) => b.textContent === label);
    btn('Your turn').click();
    const deadline = Date.now() + 20000;
    while (!((document.querySelector('.panel-songs-count') || {}).textContent || '').startsWith('Strums heard so far')) {
      if (Date.now() > deadline) throw new Error('never started listening');
      await new Promise((r) => setTimeout(r, 4));
    }
    for (const f of ${JSON.stringify(frames)}) window.__coach.songsStrumAt(f.t, f.chroma, f.onset);
    btn('Stop and check').click();
  })()`);
}

async function openTypedChart(page) {
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelector('.add-song-row')");
  await page.evaluate("Array.from(document.querySelectorAll('.add-song-row button')).find(b => b.textContent.trim() === 'Add a song').click()");
  await page.waitFor("!!document.getElementById('songsChordChart')");
  await page.evaluate("document.getElementById('songsChordChart').value = 'G C G D'; document.getElementById('songsChordChartTitle').value = 'Four chords'");
  await page.evaluate("document.querySelector('.panel-songs-chart-btn').click()");
  await page.waitFor("((document.querySelector('.panel-songs-practice h4') || {}).textContent || '').startsWith('Play the chord shapes')", 15000);
}

test('J-C1: a typed chord chart becomes a strum-along lesson judged by chord and strum', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openTypedChart(page);

  // What the step shows: every chord with its arrow, each shape, the direction note.
  const view = await page.evaluate(`({
    cells: Array.from(document.querySelectorAll('.panel-songs-strum-cell')).map((c) => c.textContent),
    shapes: Array.from(document.querySelectorAll('.panel-songs-strum-shapes li')).map((c) => c.textContent),
    note: (document.querySelector('.panel-songs-strum-note') || {}).textContent,
  })`);
  assert.deepEqual(view.cells, ['G ↓', 'C ↓', 'G ↓', 'D ↓']);
  // Shapes read in words, string by string (bare fret numbers were hard to read on a phone).
  assert.deepEqual(view.shapes, ['G: low E fret 3 · A fret 2 · D open · G open · B open · high E fret 3', 'C: low E not played · A fret 3 · D fret 2 · G open · B fret 1 · high E open', 'D: low E not played · A not played · D open · G fret 2 · B fret 3 · high E fret 2']);
  assert.equal(view.note, "Strum direction isn't judged.");

  // Step 1, untimed: the shapes in order at any speed.
  await tryWith(page, framesFor([{ at: 0, shape: 'G' }, { at: 1.5, shape: 'C' }, { at: 3, shape: 'G' }, { at: 4.5, shape: 'D' }], 6));
  await page.waitFor("((document.querySelector('.panel-songs-verdict') || {}).textContent || '').startsWith('Nice')", 15000);
  assert.equal(await verdict(page), 'Nice. 4 of 4 chords.');
  // A demo or other interlude may sit between steps; Next moves past it.
  for (let i = 0; i < 3 && !(await heading(page)).startsWith('Change chords on the beat'); i++) {
    await page.evaluate("(Array.from(document.querySelectorAll('.panel-songs-practice button')).find((b) => b.textContent === 'Next') || { click() {} }).click()");
  }
  assert.match(await heading(page), /^Change chords on the beat/);

  // Step 2, timed: one strum a bar at the step's own tempo.
  const bpm = Number((await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-practice p')).map((p) => p.textContent).find((x) => /Strum along at/.test(x))")).match(/(\d+) beats/)[1]);
  const bar = 4 * 60 / bpm;
  const onBeat = (shapes, lateBar = -1) => framesFor(shapes.map((shape, k) => ({ at: k * bar + (k === lateBar ? 0.4 : 0.02), shape })), 4 * bar);

  await tryWith(page, onBeat(['G', 'Cno3', 'G', 'D']));
  await page.waitFor("!!document.querySelector('.panel-songs-verdict[data-state=\"no\"]')", 15000);
  assert.equal(await verdict(page), "C didn't ring clearly — check every finger is down and the strings ring.");
  assert.match(await heading(page), /^Change chords on the beat/, 'a failed try stays on the step');

  await tryWith(page, onBeat(['G', 'C', 'G', 'D'], 2));
  await page.waitFor("/came in/.test((document.querySelector('.panel-songs-verdict') || {}).textContent || '')", 15000);
  assert.match(await verdict(page), /^G came in 4\d\d ms late — strum on the beat\.$/);

  await tryWith(page, onBeat(['G', 'C', 'G', 'D']));
  await page.waitFor("((document.querySelector('.panel-songs-verdict') || {}).textContent || '').startsWith('Nice')", 15000);
  assert.equal(await verdict(page), 'Nice. 4 of 4 chords.');
  assert.deepEqual(page.exceptions, [], 'no uncaught exceptions');
});

test('J-C1: the typed chart is saved to your songs, and a built-in chord chart is listed on the guitar only', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await openTypedChart(page);
  await page.waitFor("Array.from(document.querySelectorAll('.panel-songs-list li[data-saved] button')).some((b) => b.textContent.includes('Four chords'))", 10000);
  const rows = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-list li button')).map((b) => b.textContent)");
  assert.ok(rows.some((r) => r.includes('Red River Valley (chords)')), 'the built-in chord chart is listed on the guitar');
  await page.evaluate("window.__coach.setMod('violin')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelector('.panel-songs-list').dataset.starters === 'violin'", 10000);
  const violinRows = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-list li:not([data-saved]) button')).map((b) => b.textContent)");
  assert.ok(!violinRows.some((r) => r.includes('(chords)')), 'no built-in chord chart on a violin');
});

test('J-C1: bad chart input is refused in plain words and nothing is saved', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.evaluate("window.__coach.setMod('gtr')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelector('.add-song-row')");
  await page.evaluate("Array.from(document.querySelectorAll('.add-song-row button')).find(b => b.textContent.trim() === 'Add a song').click()");
  await page.evaluate("document.getElementById('songsChordChart').value = 'G H7 C'; document.querySelector('.panel-songs-chart-btn').click()");
  await page.waitFor("/isn't a chord/.test((document.querySelector('.panel-songs-msg') || {}).textContent || '')", 10000);
  assert.equal(await page.evaluate("document.querySelectorAll('.panel-songs-list li[data-saved]').length"), 0);
});
