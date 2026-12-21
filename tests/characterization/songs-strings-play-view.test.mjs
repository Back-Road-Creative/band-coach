// Play view for the guitar family and keyboard in Songs (plan Part B): the
// fretboard (or keyboard) is shown by default under the step title and follows
// the music. NOW is one filled dot per note at the cue's string and fret, NEXT a
// dashed ring with the word "next", during Watch and listen and during a timed
// try, from the step's one cue list; the picture, the tab and the strip agree.
// "How to play this" is gone where the picture replaced it. Check shows nothing
// to follow; a rhythm step names no string, fret or key; a view that disagrees is
// taken off screen by the guard. Chord songs show a chord box per chord that
// follows the strums.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRET, KEYS, TAB, BOXES, GUIDE, H4, btn, openSong, openChart, toStep, SAMPLER, samplesAfter, samplesThrough, countedIn } from '../helpers/strings-play.mjs';

const cueNames = async (page) => JSON.parse(await page.evaluate('JSON.stringify(window.__songsCueList().cues.map((c) => c.kind === "chord" ? c.symbol : [...new Set(c.targets.filter((x) => c.kind === "key" ? x.midi != null : x.fret != null).map((x) => c.kind === "key" ? String(x.midi) : x.string + ":" + x.fret))].sort().join(" ")))'));

// Every sample is honest (the stamp is what is drawn) and right (the stamp is the
// cue list's answer); NOW went through every cue in order; NEXT is the following
// cue; the other views and the strip agree with the picture at the same cue.
function assertFollowed(samples, names, key, { others = [], strip = true } = {}) {
  const pics = samples.map((s) => s[key]).filter(Boolean);
  assert.ok(pics.length > 20, 'the picture was on screen');
  const nameOf = (i) => (i === '' || i === undefined ? '' : names[Number(i)]);
  for (const p of pics) {
    assert.equal(p.lit, p.now, 'the stamp names exactly the lit marks');
    assert.equal(p.ringed, p.next, 'the stamp names exactly the ringed marks');
    assert.equal(p.now, nameOf(p.cue), `cue ${p.cue}: NOW is the cue list's`);
    assert.equal(p.next, nameOf(p.nextCue), `cue ${p.cue}: NEXT is the cue list's following cue`);
    if (p.cue !== '') assert.equal(p.nextCue, Number(p.cue) + 1 < names.length ? String(Number(p.cue) + 1) : '', 'NEXT is the following cue');
  }
  const seen = [...new Set(pics.map((p) => p.cue).filter((c) => c !== ''))].map(Number);
  assert.deepEqual(seen, names.map((_, i) => i), 'NOW moved through every cue, in order');
  for (const o of others) {
    const both = samples.filter((s) => s[key] && s[o] && s[o].cue === s[key].cue);
    assert.ok(both.length > 10, `the ${o} ran beside the picture`);
    for (const s of both) assert.deepEqual([s[o].now, s[o].next], [s[key].now, s[key].next], `cue ${s[key].cue}: the ${o} names the same`);
  }
  if (!strip) return;
  const run = samples.filter((s) => s[key] && s.strip && s.strip.cue !== '' && s.strip.cue === s[key].cue);
  assert.ok(run.length > 10, 'the strip ran beside the picture');
  for (const s of run) {
    assert.equal(s.strip.now, s[key].now, `cue ${s[key].cue}: the strip and the picture name the same`);
    if (s.strip.next) assert.equal(s.strip.next, s[key].next, `cue ${s[key].cue}: the strip marks the same next`);
  }
}

test('guitar: the fretboard is under the step title by default, the first note is NEXT, and there is no "How to play this"', async (t) => {
  const page = await openSong(t);
  const r = await page.evaluate(`(() => { const h = document.querySelector('.panel-songs-practice h4'), f = ${FRET}; return f && { after: !!(h.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING), cue: f.dataset.cue, next: f.dataset.next, rings: f.querySelectorAll('.play-dot.is-next').length, nows: f.querySelectorAll('.is-now').length, tag: f.querySelector('.play-next-tag.on').textContent, zero: f.querySelector('.play-dot.is-next text').textContent, sheet: !!document.querySelector('.panel-songs-view'), how: !!document.querySelector('.panel-songs-practice .how-inline'), pressed: document.querySelector('.panel-songs-play-choice [aria-pressed="true"]').dataset.playView }; })()`);
  assert.ok(r, 'the fretboard is on the step');
  assert.equal(r.after, true, 'below the step title');
  assert.deepEqual([r.cue, r.next], ['', '1:0'], 'Hot Cross Buns starts on string 1, open');
  assert.equal(r.rings, 1, 'one place for the note, not every place that gives the pitch');
  assert.equal(r.nows, 0);
  assert.equal(r.tag, 'next');
  assert.equal(r.zero, '0', 'an open string reads 0');
  assert.equal(r.sheet, false, 'sheet music (staff and tab) is a choice, off by default');
  assert.equal(r.how, false, 'the old panel that lit every place is gone');
  assert.equal(r.pressed, 'picture');
  assert.deepEqual(page.exceptions, []);
});

test('keyboard: the keyboard picture and the finger line replace "How to play this"', async (t) => {
  const page = await openSong(t, { instrument: 'kbd' });
  const r = await page.evaluate(`(() => { const k = ${KEYS}; return k && { next: k.dataset.next, tag: k.querySelector('.play-next-tag.on').textContent, fingers: (document.querySelector('.panel-songs-fingering') || {}).textContent, how: !!document.querySelector('.panel-songs-practice .how-inline') }; })()`);
  assert.ok(r, 'the keyboard is on the step');
  assert.equal(r.next, '64', 'E above middle C first');
  assert.equal(r.tag, 'next');
  assert.match(r.fingers, /^Right hand: /);
  assert.equal(r.how, false);
  assert.deepEqual(page.exceptions, []);
});

test('guitar, Watch and listen: NOW follows the app\'s own playback, cue by cue; the tab and the strip agree', async (t) => {
  const page = await openSong(t, { prefs: { playView: 'both' } });
  assert.match(await toStep(page, 'Watch and listen'), /^Watch and listen/);
  const names = await cueNames(page);
  await page.evaluate(SAMPLER);
  const samples = await samplesThrough(page, 'fret', names.length - 1);
  assertFollowed(samples, names, 'fret', { others: ['tab'] });
  assert.deepEqual(page.exceptions, []);
});

test('guitar, a timed try: NOW follows the clock the judge uses and agrees with the strip', async (t) => {
  const page = await openSong(t, { mode: 'rehearse' });
  await page.evaluate('window.__songsPlayStamps({ step: 3 })'); // the slow phrase (test hook: no need to pass the steps before it)
  assert.match(await page.evaluate(H4), /^Play it slowly/);
  const names = await cueNames(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await page.evaluate(SAMPLER);
  const samples = await samplesThrough(page, 'fret', names.length - 1, 40000); // a four-beat count-in, then the phrase, slowly
  assertFollowed(samples, names, 'fret');
  assert.deepEqual(page.exceptions, []);
});

test('keyboard, Play it: the lit keys follow the playback and the strip\'s letters are the cue list\'s', async (t) => {
  const page = await openSong(t, { instrument: 'kbd' });
  const names = await cueNames(page), letters = JSON.parse(await page.evaluate('JSON.stringify(window.__songsCueList().cues.map((c) => c.targets.map((x) => x.letter).sort().join(",")))'));
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.evaluate(SAMPLER);
  const samples = await samplesThrough(page, 'keys', names.length - 1);
  assertFollowed(samples, names, 'keys');
  const run = samples.filter((s) => s.strip && s.strip.cue !== '');
  assert.ok(run.length > 10);
  for (const s of run) assert.equal(s.strip.nowText, letters[Number(s.strip.cue)], `cue ${s.strip.cue}: the block says the letter`);
  assert.deepEqual(page.exceptions, []);
});

test('chord song: a box per chord; NOW and NEXT follow the strums while the app plays them', async (t) => {
  const page = await openChart(t);
  const r = await page.evaluate(`[...${BOXES}.querySelectorAll('svg')].map((s) => s.dataset.symbol)`);
  assert.deepEqual(r, ['G', 'C', 'D'], 'one box per chord, in the order they come');
  assert.equal(await page.evaluate(`${BOXES}.dataset.next`), 'G', 'at rest the first chord is NEXT');
  assert.equal(await page.evaluate(`${BOXES}.getAttribute('aria-hidden')`), 'true', 'the shapes in words are what a screen reader reads');
  assert.ok(await page.evaluate("document.querySelector('.panel-songs-strum-shapes').classList.contains('visually-hidden')"), 'the words stay, for screen readers');
  const names = await cueNames(page);
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.evaluate(SAMPLER);
  const samples = await samplesThrough(page, 'boxes', names.length - 1); // four chords 1.2 s apart
  assertFollowed(samples, names, 'boxes', { strip: false });
  assert.deepEqual(page.exceptions, []);
});

test('Check keeps its promise: no fretboard, no tab, no keyboard, no chord boxes, no runway', async (t) => {
  for (const [instrument, open] of [['gtr', openSong], ['kbd', openSong], ['gtr', openChart]]) {
    const page = await open(t, { instrument, mode: 'check' });
    const shown = () => page.evaluate(`[!!${FRET}, !!${TAB}, !!${KEYS}, !!${BOXES}, document.querySelectorAll('.panel-songs-practice .is-now, .panel-songs-practice .is-next').length]`);
    assert.deepEqual(await shown(), [false, false, false, false, 0], `${instrument}: nothing to follow at rest`);
    while (!(await page.evaluate(`!!(${btn('Your turn')})`))) await page.evaluate(`${btn('Next')}.click()`);
    assert.deepEqual(await shown(), [false, false, false, false, 0], `${instrument}: nothing on the step to play`);
    await page.evaluate(`${btn('Your turn')}.click()`);
    // Changed 21 Dec 2026 (screen fixes C1): an untimed step (the chart's chord shapes) shows no strip
    // at all during a try; a timed one shows the count-in with its runway off.
    await page.waitFor("(document.querySelector('.panel-songs-count') || {}).textContent", 10000);
    assert.equal(await page.evaluate(`!${GUIDE} || ${GUIDE}.dataset.runway === 'off'`), true, `${instrument}: no runway`);
    assert.deepEqual(await shown(), [false, false, false, false, 0], `${instrument}: nothing during the try`);
    assert.deepEqual(page.exceptions, []);
  }
});

test('a rhythm step names no string, fret, finger or key: no picture, no tab, no "How to play this", one plain strip row', async (t) => {
  for (const instrument of ['gtr', 'kbd']) {
    const page = await openSong(t, { instrument, prefs: { playView: 'both' } });
    assert.match(await toStep(page, 'Clap the rhythm'), /^Clap the rhythm/);
    const r = await page.evaluate(`[!!${FRET}, !!${TAB}, !!${KEYS}, !!document.querySelector('.panel-songs-practice .how-inline'), !!document.querySelector('.panel-songs-fingering')]`);
    assert.deepEqual(r, [false, false, false, false, false], `${instrument}: nothing that says which string, fret or key`);
    await page.evaluate(`${btn('Play it')}.click()`);
    await page.evaluate(SAMPLER);
    const samples = await samplesAfter(page, 2500);
    const strips = samples.map((s) => s.strip).filter(Boolean);
    assert.ok(strips.length > 10, 'the strip still shows when');
    for (const s of strips) assert.ok(!s.nowText && !s.now, `${instrument}: the strip names nothing (${JSON.stringify(s)})`);
    assert.equal(await page.evaluate(`${GUIDE}.dataset.rows`), undefined, 'no string rows');
    assert.deepEqual(page.exceptions, []);
  }
});

test('the guard: a fretboard that disagrees with the cue list loses its targets, the sheet music shows, and one line says so', async (t) => {
  const page = await openSong(t, { initScript: 'window.__playViewSkew = true; window.__warns = []; const w = console.warn; console.warn = (...a) => { window.__warns.push(a.join(" ")); w.apply(console, a); };' });
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-guard')", 8000);
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-guard').textContent"), 'This screen could not be drawn reliably.');
  const off = "document.querySelectorAll('.panel-songs-practice .is-now, .panel-songs-practice .is-next').length";
  assert.equal(await page.evaluate(off), 0);
  assert.equal(await page.evaluate(`!!${FRET}`), false, 'the fretboard is gone');
  assert.equal(await page.evaluate(`!!document.querySelector('.panel-songs-view[data-view="staff"] canvas') && !!${TAB}`), true, 'the staff and the tab are shown instead');
  assert.equal(await page.evaluate(`!${GUIDE} || ${GUIDE}.dataset.runway === 'off'`), true, 'no runway either');
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(await page.evaluate(off), 0, 'and it stays off');
  assert.ok(await page.evaluate("window.__warns.some((w) => w.startsWith('[band-coach] play view:'))"), 'recorded with a stable prefix');
  assert.deepEqual(page.exceptions, []);
});

test('reduced motion: the strip steps from note to note and still agrees with the fretboard at every cue', async (t) => {
  const page = await openSong(t, { reducedMotion: true });
  const names = await cueNames(page);
  assert.equal(await page.evaluate(`${btn('Play it')}.click(), ${GUIDE}.dataset.motion`), 'step');
  await page.evaluate(SAMPLER);
  const samples = await samplesThrough(page, 'fret', names.length - 1);
  assertFollowed(samples, names, 'fret');
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-guard')"), false, 'the guard never fired');
  assert.deepEqual(page.exceptions, []);
});

test('the keyboard try counts in, then the lit keys follow the clock the judge uses', async (t) => {
  const page = await openSong(t, { instrument: 'kbd', mode: 'rehearse' });
  await page.evaluate('window.__songsPlayStamps({ step: 3 })');
  const names = await cueNames(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await page.evaluate(SAMPLER);
  const samples = await samplesThrough(page, 'keys', names.length - 1, 40000);
  assertFollowed(samples, names, 'keys');
  assert.deepEqual(page.exceptions, []);
});
