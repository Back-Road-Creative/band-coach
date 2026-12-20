// Fix pass 2 on the Play view (guitar, keys, chords), on screen:
// 1. Under a capo the Songs fretboard and the Practice board label the strings the same way.
// 4. A strum try shows NEXT once (the chord box); the strum row follows the same clock as the box.
// 5. The guitar and keyboard pictures mark the last note played, from the live marks ("Heard" until settled).
// 6. An untimed "in order" step: the picture's NOW moves on each right note during a try.
// 7. A key held from an earlier cue stays lit, in its own style, while it sounds.
// 13. NOW and NEXT rings never overlap, however narrow the frets are.
// 18. Banjo: the short 5th string is drawn from the 5th fret.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { FRET, KEYS, BOXES, H4, btn, openSong, openChart, countedIn } from '../helpers/strings-play.mjs';
import { starterSongs, starterFolkTunes } from '../../src/song/starter/index.js';

const PHONE = { width: 390, height: 844, mobile: true };
const SETUP = (id, entry) => `(() => { const c = window.__coach; c.setMod(${JSON.stringify(id)}); c.db().panels = Object.assign(c.db().panels || {}, { fingerings: { byInstrument: { ${JSON.stringify(id)}: ${JSON.stringify(entry)} } } }); c.db().prefs.names = true; })()`;
const labelsTopDown = (page) => page.evaluate(`[...${FRET}.querySelectorAll('.fret-label')].sort((a, b) => a.getAttribute('y') - b.getAttribute('y')).map((e) => e.textContent)`);

test('1. capo 2 and drop D: Songs and Practice name each string by the note it sounds with the capo on', async (t) => {
  const entry = { capo: 2, tuning: 'drop-d', leftHanded: false };
  const songs = await openSong(t, { setup: entry });
  const fromSongs = await labelsTopDown(songs);
  assert.deepEqual(fromSongs, ['1 F♯', '2 C♯', '3 A', '4 E', '5 B', '6 E']);
  const practice = await launchPage(HTML_PATH);
  t.after(() => practice.close());
  await practice.evaluate(SETUP('gtr', entry));
  await practice.evaluate("document.getElementById('playBtn').click()");
  await practice.waitFor('(() => { const v = window.__coach.fretView(); return v && v.capo === 2 && v.labels.length === 6; })()', 8000);
  const fromPractice = await practice.evaluate('window.__coach.fretView().labels.slice()'); // string 1 first
  assert.deepEqual(fromPractice, fromSongs, 'Practice and Songs agree');
  assert.deepEqual(songs.exceptions, []);
  assert.deepEqual(practice.exceptions, []);
});

test('4. strum try: NEXT is shown once (the box), and the strum row follows the box\'s clock', async (t) => {
  const page = await openChart(t, { mode: 'rehearse' });
  await page.evaluate('window.__songsPlayStamps({ step: 1 })'); // the first timed strum step
  assert.match(await page.evaluate(H4), /^Change/);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await page.evaluate(`(() => { window.__st = []; window.__stT = setInterval(() => {
    const b = ${BOXES}, cell = document.querySelector('.panel-songs-strum-cell.is-now');
    const words = [...document.querySelectorAll('.panel-songs-practice *')].filter((e) => !e.children.length && e.tagName !== 'BUTTON' && !e.closest('.visually-hidden') && e.offsetParent && /^Next\\b/.test(e.textContent)).length;
    window.__st.push({ box: b.dataset.cue, cell: cell ? cell.dataset.index : '', tags: b.querySelectorAll('.play-next-tag.on').length, words, nextEl: !!document.querySelector('.panel-songs-strum-next') });
  }, 25); })()`);
  await page.waitFor('window.__st.some((s) => s.box === "3")', 30000);
  await new Promise((r) => setTimeout(r, 400));
  const st = JSON.parse(await page.evaluate('clearInterval(window.__stT), JSON.stringify(window.__st)'));
  assert.ok(st.filter((s) => s.box !== '').length > 20, 'the try ran');
  for (const s of st) {
    assert.equal(s.nextEl, false, 'no separate "Next: X" row');
    assert.equal(s.words, 0, 'no visible "Next" text beside the box');
    assert.ok(s.tags <= 1, 'one next tag at most');
    assert.equal(s.cell, s.box, 'the strum row lights the cue the box shows, at the same moment');
  }
  assert.ok(await page.evaluate("document.querySelector('.panel-songs-cue-line').textContent.length > 0"), 'the screen-reader line still says it, from the cue list');
  assert.deepEqual(page.exceptions, []);
});

async function startTry(page, step) {
  if (step !== undefined) await page.evaluate(`window.__songsPlayStamps({ step: ${step} })`);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
}
// The untimed "Play the notes, any speed" step (test hook: no need to pass the steps before it).
async function toPitchesStep(page) {
  for (let k = 0; k < 12 && !(await page.evaluate(`(${H4}).startsWith('Play the notes')`)); k++) await page.evaluate(`window.__songsPlayStamps({ step: ${k} })`);
  return page.evaluate(H4);
}
// A guitar try listens on the microphone: denied here, so only the test hook's notes are heard;
// they are stamped once the try's clock has reached its start.
const NO_MIC = "navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));";
const micNote = (page, midi, atSec) => page.evaluate(`(async () => { while (window.__coach.audioNow() < window.__coach.songsRecordStart() + ${atSec}) await new Promise((r) => setTimeout(r, 10)); window.__songsMicNote(${midi}, ${atSec}); })()`);
const markOf = (page, view) => page.evaluate(`(() => { const m = ${view}.querySelector('.play-mark'); return m ? [m.dataset.name, m.dataset.verdict] : null; })()`);

test('5. keyboard: the key played last carries its mark, neutral "Heard" until settled, a wrong key marked wrong', async (t) => {
  const page = await openSong(t, { instrument: 'kbd', mode: 'rehearse' });
  await startTry(page, 3);
  assert.equal(await markOf(page, KEYS), null, 'nothing played yet');
  await page.evaluate('window.__coach.songsNoteAt(64, 0, true)');
  await page.waitFor(`!!${KEYS}.querySelector('.play-mark')`, 5000);
  assert.deepEqual(await markOf(page, KEYS), ['64', 'heard'], 'a right note: neutral until the try ends');
  await page.evaluate('window.__coach.songsNoteAt(61, 1.1, true)');
  await page.waitFor(`${KEYS}.querySelector('.play-mark').dataset.name === '61'`, 5000);
  assert.deepEqual(await markOf(page, KEYS), ['61', 'wrong'], 'a key no note asked for: wrong, on that key');
  assert.deepEqual(page.exceptions, []);
});

test('5. guitar: the note played last is marked on its string and fret', async (t) => {
  const page = await openSong(t, { mode: 'rehearse', initScript: NO_MIC });
  await startTry(page, 3);
  const first = await page.evaluate('window.__songsCueList().cues[0].targets[0]');
  await micNote(page, first.midi, 0);
  await page.waitFor(`!!${FRET}.querySelector('.play-mark')`, 5000);
  assert.deepEqual(await markOf(page, FRET), [first.string + ':' + first.fret, 'heard']);
  assert.deepEqual(page.exceptions, []);
});

test('6. keyboard, untimed in-order step: NOW moves on each right note during a try, not on a wrong one', async (t) => {
  const page = await openSong(t, { instrument: 'kbd' });
  assert.match(await toPitchesStep(page), /^Play the notes/);
  const midis = await page.evaluate('window.__songsCueList().cues.map((c) => c.targets[0].midi)');
  await startTry(page);
  const nowCue = () => page.evaluate(`${KEYS}.dataset.cue`);
  assert.equal(await nowCue(), '0', 'the first note is NOW once the try starts');
  await page.evaluate(`window.__coach.songsNote(${midis[0]}, true)`);
  await page.waitFor(`${KEYS}.dataset.cue === '1'`, 5000);
  await page.evaluate(`window.__coach.songsNote(${midis[1] + 1}, true)`);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await nowCue(), '1', 'a wrong note: NOW waits');
  await page.evaluate(`window.__coach.songsNote(${midis[1]}, true)`);
  await page.waitFor(`${KEYS}.dataset.cue === '2'`, 5000);
  assert.deepEqual(page.exceptions, []);
});

test('6. guitar, untimed in-order step: the fretboard follows the right notes', async (t) => {
  const page = await openSong(t, { initScript: NO_MIC });
  assert.match(await toPitchesStep(page), /^Play the notes/);
  const midis = await page.evaluate('window.__songsCueList().cues.map((c) => c.targets[0].midi)');
  await startTry(page);
  assert.equal(await page.evaluate(`${FRET}.dataset.cue`), '0');
  await micNote(page, midis[0], 0.1);
  await page.waitFor(`${FRET}.dataset.cue === '1'`, 5000);
  assert.deepEqual(page.exceptions, []);
});

test('7. two hands: the left hand\'s held C stays lit as "held" while the right hand moves on', async (t) => {
  const page = await openSong(t, { instrument: 'kbd', song: 'Ode to Joy (theme), both hands' });
  await page.evaluate('window.__songsPlayStamps({ step: -1 })');
  const at = (i) => page.evaluate(`(() => { window.__songsShowCue(${i}); const k = ${KEYS}; return { held: [...k.querySelectorAll('.key-w.is-held, .key-b.is-held')].map((e) => e.dataset.midi), marks: k.querySelectorAll('.play-key-held').length, tags: [...k.querySelectorAll('.play-hold-tag')].map((e) => e.textContent), now: k.dataset.now }; })()`);
  const c0 = await at(0);
  assert.deepEqual(c0.held, [], 'cue 0 plays C3 itself');
  assert.equal(c0.now, '48 64');
  for (const i of [1, 2, 3]) {
    const c = await at(i);
    assert.deepEqual(c.held, ['48'], `cue ${i}: C3 is still held`);
    assert.equal(c.marks, 1, `cue ${i}: drawn in the held style`);
    assert.deepEqual(c.tags, ['hold'], `cue ${i}: with the word hold`);
    assert.ok(!c.now.split(' ').includes('48'), 'held is not NOW: the stamp names only what to play now');
  }
  assert.deepEqual((await at(4)).held, [], 'the next bar\'s G3 is played, not held');
  assert.deepEqual(page.exceptions, []);
});

// Every NOW dot and NEXT ring of every cue: apart by at least their two radii. `close`: NEXT one fret
// from NOW on the same string, the case that used to overlap.
const OVERLAPS = `(() => {
  const f = ${FRET}, list = window.__songsCueList(), bad = [];
  let close = 0;
  list.cues.forEach((c, i) => {
    window.__songsShowCue(i);
    const circ = (sel) => [...f.querySelectorAll(sel)].map((e) => [+e.getAttribute('cx'), +e.getAttribute('cy'), +e.getAttribute('r')]);
    for (const [x, y, r] of circ('.play-dot-now')) for (const [a, b, s] of circ('.play-dot-next:not(.is-again)')) {
      if (Math.hypot(x - a, y - b) < r + s - 0.01) bad.push([i, x, a, r, s]);
      if (y === b && Math.abs(x - a) < 40) close++;
    }
    for (const [, , s] of circ('.play-dot-next')) if (s < 12) bad.push([i, 'ring too small', s]);
  });
  return { bad, close, lo: +f.dataset.lo, hi: +f.dataset.hi };
})()`;
test('13. NOW and NEXT rings never overlap, at 390 px, on every starter song with capo 0 and capo 5', async (t) => {
  let close = 0;
  for (const capo of [0, 5]) {
    const page = await openSong(t, { viewport: PHONE, setup: { capo } });
    const titles = [...starterSongs, ...starterFolkTunes].map((s) => s.title);
    const listed = JSON.parse(await page.evaluate("JSON.stringify(Array.from(document.querySelectorAll('.panel-songs-row button')).map(b => b.textContent))")).filter((x) => titles.includes(x));
    for (const title of listed) {
      await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === ${JSON.stringify(title)}).click()`);
      await page.waitFor(`document.querySelector('#songsPracticeHeading') && document.querySelector('#songsPracticeHeading').textContent === ${JSON.stringify(title)}`);
      await page.evaluate('window.__songsPlayStamps({ step: -1 })');
      const r = await page.evaluate(OVERLAPS);
      assert.deepEqual(r.bad, [], `${title}, capo ${capo}`);
      assert.ok(r.hi - r.lo <= 7, `${title}, capo ${capo}: at most eight frets at a time (${r.lo}-${r.hi})`);
      close += r.close;
    }
    assert.deepEqual(page.exceptions, []);
  }
  assert.ok(close > 10, `NEXT one fret from NOW was checked ${close} times`);
});

test('18. banjo: the 5th string starts at the 5th fret, open only, and the board shows that fret', async (t) => {
  const page = await openSong(t, { instrument: 'banjo-5-string', viewport: PHONE });
  const r = await page.evaluate(`(() => { const f = ${FRET}, wire = (a) => +[...f.querySelectorAll('.fret-wire')].find((e) => +e.dataset.fret === a).getAttribute('x1');
    const s = [...f.querySelectorAll('.fret-string')].map((e) => ({ n: e.dataset.string, x1: +e.getAttribute('x1') }));
    return { lo: +f.dataset.lo, hi: +f.dataset.hi, five: wire(5), strings: s, nut: +f.querySelector('.fret-nut').getAttribute('x1'), label: [...f.querySelectorAll('.fret-label')].map((e) => e.textContent) }; })()`);
  assert.ok(r.lo === 1 && r.hi >= 6, `the board reaches past the 5th fret (${r.lo}-${r.hi})`);
  const fifth = r.strings.find((s) => s.n === '5');
  assert.equal(fifth.x1, r.five, 'the 5th string starts at the 5th fret');
  for (const s of r.strings.filter((x) => x.n !== '5')) assert.ok(s.x1 < r.nut, `string ${s.n} runs from the nut`);
  assert.ok(r.label.includes('5 G'));
  const frets = await page.evaluate('window.__songsCueList().cues.flatMap((c) => c.targets).filter((x) => x.string === 5).map((x) => x.fret)');
  assert.ok(frets.every((f) => f === 0), 'the 5th string is played open');
  assert.deepEqual(page.exceptions, []);
});
