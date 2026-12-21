// Play view for drum kit lessons in Songs (plan Part B, drums): the kit picture
// is shown by default and follows the music. At each cue every drum of the cue
// is lit as NOW and the following cue's drums carry the NEXT ring, during
// Watch and listen and during a timed try, from the step's one cue list; the
// picture, the strip and the list always agree. Check shows nothing to follow;
// the in-order step moves NOW on a right hit only; a view that disagrees is
// taken off screen by the guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUES, GM_NOTE, KIT, GUIDE, H4, btn, openDrumSong, SAMPLER, samplesAfter, toTurn, countedIn } from '../helpers/drum-play.mjs';
import { midiNoteOn } from '../helpers/fake-midi.mjs';

const names = (i) => (i === '' || i === undefined ? '' : (CUES[Number(i)] || []).join(' '));

// Every sample is honest (the stamp is what is drawn) and right (the stamp is
// the cue list's answer); every cue was shown in order; the strip agrees.
function assertFollowed(samples, { strip = true } = {}) {
  const pics = samples.map((s) => s.pic).filter(Boolean);
  assert.ok(pics.length > 20, 'the picture was on screen');
  for (const p of pics) {
    assert.equal(p.lit, p.now, 'the stamp names exactly the lit drums');
    assert.equal(p.ringed, p.next, 'the stamp names exactly the ringed drums');
    assert.equal(p.now, names(p.cue), `cue ${p.cue}: NOW is the cue list's drums`);
    assert.equal(p.next, names(p.nextCue), `cue ${p.cue}: NEXT is the cue list's following cue`);
    if (p.cue !== '') assert.equal(p.nextCue, Number(p.cue) + 1 < CUES.length ? String(Number(p.cue) + 1) : '', 'NEXT is the following cue');
  }
  const seen = [...new Set(pics.map((p) => p.cue).filter((c) => c !== ''))].map(Number);
  assert.deepEqual(seen, CUES.map((_, i) => i), 'NOW moved through every cue, in order');
  assert.ok(pics.some((p) => p.cue === '0' && p.lit === 'hihat-closed kick'), 'kick and hi-hat are lit together');
  if (!strip) return;
  const both = samples.filter((s) => s.pic && s.strip && s.strip.cue !== '' && s.strip.cue === s.pic.cue);
  assert.ok(both.length > 10, 'the strip ran beside the picture');
  for (const s of both) {
    assert.equal(s.strip.now, s.pic.now, `cue ${s.pic.cue}: the strip and the picture name the same drums`);
    if (s.strip.next) assert.equal(s.strip.next, s.pic.next, `cue ${s.pic.cue}: the strip marks the same next drums`);
  }
}

test('the picture is shown under the step title by default and shows the first beat as NEXT before anything plays', async (t) => {
  const page = await openDrumSong(t);
  const r = await page.evaluate(`(() => { const h = document.querySelector('.panel-songs-practice h4'), k = ${KIT}; return k && { after: !!(h.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING), cue: k.dataset.cue, next: k.dataset.next, sheet: !!document.querySelector('.panel-songs-view[data-view="kit"]'), how: !!document.querySelector('.panel-songs-practice .how-inline'), pressed: document.querySelector('.panel-songs-play-choice [aria-pressed="true"]').dataset.playView }; })()`);
  assert.ok(r, 'the kit picture is on the step');
  assert.equal(r.after, true, 'below the step title');
  assert.deepEqual([r.cue, r.next], ['', 'hihat-closed kick']);
  assert.equal(r.sheet, false, 'sheet music is a choice, off by default');
  assert.equal(r.how, false, 'the old "How to play this" panel is gone from drum lessons');
  assert.equal(r.pressed, 'picture');
  assert.deepEqual(page.exceptions, []);
});

test('Watch and listen: NOW follows the app\'s own playback, cue by cue, and the strip runs beside it', async (t) => {
  const page = await openDrumSong(t);
  await page.evaluate(`${btn('Next')}.click()`);
  await page.waitFor(`(${H4}).startsWith('Watch and listen')`);
  const top = await page.evaluate("document.querySelector('.panel-songs-practice').getBoundingClientRect().top");
  assert.ok(Math.abs(top) < 2, `a new drum step brings the lesson panel to the top of the screen (top at ${top})`);
  await page.evaluate(SAMPLER);
  const samples = await samplesAfter(page, 9500); // 4 beats at 55% of 60 a minute, after the start
  assertFollowed(samples);
  assert.deepEqual(page.exceptions, []);
});

test('reduced motion: the strip steps from beat to beat and still agrees with the picture at every cue', async (t) => {
  const page = await openDrumSong(t, { reducedMotion: true });
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.evaluate(SAMPLER);
  const samples = await samplesAfter(page, 5500); // four beats at 60 a minute, after the start
  assertFollowed(samples);
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-guard')"), false, 'the guard never fired');
  assert.deepEqual(page.exceptions, []);
});

// Changed with Part C (the drum view's open issue "a wrong hit still counts in
// the score while the picture waits on the right drum"). The step's pass rule
// is strict (every hit named and in place, nothing extra) and its judge takes
// the hits in order, as many per beat as the beat has drums. The picture now
// follows that judge instead of waiting on the right drum: a wrong hit moves
// NOW on like any hit, and its beat is marked wrong, so picture and score agree.
// The old test asserted "a wrong drum does not move NOW"; the replacement
// checks more (the mark on the beat, the pad and the score).
test('the in-order step: NOW starts on the first beat and moves as the judge takes the hits; a wrong hit is marked, not waited on', async (t) => {
  const page = await openDrumSong(t, { mode: 'rehearse' });
  await toTurn(page);
  assert.match(await page.evaluate(H4), /^Play the drums in order/);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  const at = () => page.evaluate(`(() => { const k = ${KIT}; return [k.dataset.cue, k.dataset.now, k.dataset.next]; })()`);
  const mark = (i) => page.evaluate(`document.querySelectorAll('.panel-songs-marks li')[${i}].dataset.verdict`);
  assert.deepEqual(await at(), ['0', 'hihat-closed kick', 'hihat-closed']);
  // Changed 21 Dec 2026 (screen fixes C1): no strip at all on an untimed step, not a strip with its runway off (it was an empty box).
  assert.equal(await page.evaluate(`!${GUIDE}`), true, 'no strip: there is no clock to follow');
  await page.evaluate(`window.__coach.songsNote(${GM_NOTE.snare}, true)`);
  assert.deepEqual(await at(), ['0', 'hihat-closed kick', 'hihat-closed'], 'one hit of a two-drum beat does not move NOW');
  await page.evaluate(`window.__coach.songsNote(${GM_NOTE.kick}, true)`);
  assert.deepEqual(await at(), ['1', 'hihat-closed', 'hihat-closed snare'], 'the beat has its two hits: NOW moves on, as the judge does');
  await page.waitFor("document.querySelectorAll('.panel-songs-marks li')[0].dataset.verdict === 'wrong'", 3000);
  assert.equal(await page.evaluate(`${KIT}.dataset.mark`), 'kick on-time', 'the pad hit last carries its own mark');
  await page.evaluate(`window.__coach.songsNote(${GM_NOTE['hihat-closed']}, true)`);
  assert.deepEqual(await at(), ['2', 'hihat-closed snare', 'hihat-closed']);
  assert.equal(await mark(1), 'on-time');
  await page.evaluate(`${btn('Stop and check')}.click()`);
  await page.waitFor("document.querySelector('.panel-songs-marks-final')", 5000);
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-marks-final li').dataset.verdict"), 'wrong', 'the score counts the wrong hit the picture showed');
  assert.match(await page.evaluate(H4), /^Play the drums in order/, 'and the strict step is not passed');
  assert.deepEqual(page.exceptions, []);
});

test('a timed try: NOW follows the clock the judge uses, cue by cue, and agrees with the strip', async (t) => {
  const page = await openDrumSong(t, { mode: 'rehearse' });
  await toTurn(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  for (const pieces of CUES) for (const p of pieces) await page.evaluate(`window.__coach.songsNote(${GM_NOTE[p]}, true)`);
  await page.evaluate(`${btn('Stop and check')}.click()`);
  await page.waitFor(`!(${H4}).startsWith('Play the drums in order')`, 8000);
  await toTurn(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await page.evaluate(SAMPLER);
  const samples = await samplesAfter(page, 9000); // a four-beat count-in, then four beats
  assertFollowed(samples);
  assert.deepEqual(page.exceptions, []);
});

test('Check keeps its promise: no picture targets, nothing lit, no runway', async (t) => {
  const page = await openDrumSong(t, { mode: 'check' });
  await toTurn(page);
  const lit = "document.querySelectorAll('.panel-songs-practice .is-now, .panel-songs-practice .is-next').length";
  assert.equal(await page.evaluate(lit), 0);
  await page.evaluate(`${btn('Your turn')}.click()`);
  // Changed 21 Dec 2026 (screen fixes C1): this untimed step shows no strip at all during the try.
  await countedIn(page);
  assert.equal(await page.evaluate(`!${GUIDE}`), true, 'no strip, so no runway');
  await page.evaluate(`window.__coach.songsNote(${GM_NOTE.kick}, true)`);
  assert.equal(await page.evaluate(lit), 0, 'still nothing lit during the try');
  assert.equal(await page.evaluate(`!!${KIT}`), false, 'no kit picture in Check: even which pieces show could hint');
  assert.deepEqual(page.exceptions, []);
});

test('the guard: a picture that disagrees with the cue list loses its targets, the sheet music shows, and one line says so', async (t) => {
  const page = await openDrumSong(t, { initScript: 'window.__playViewSkew = true; window.__warns = []; const w = console.warn; console.warn = (...a) => { window.__warns.push(a.join(" ")); w.apply(console, a); };' });
  await page.evaluate(`${btn('Play it')}.click()`);
  await page.waitFor("!!document.querySelector('.panel-songs-guard')", 8000);
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-guard').textContent"), 'This screen could not be drawn reliably.');
  assert.equal(await page.evaluate("document.querySelectorAll('.panel-songs-practice .is-now, .panel-songs-practice .is-next').length"), 0);
  assert.equal(await page.evaluate(`!!document.querySelector('.panel-songs-view[data-view="kit"] canvas')`), true, 'the sheet music is shown instead');
  assert.equal(await page.evaluate(`!${GUIDE} || ${GUIDE}.dataset.runway === 'off'`), true, 'no runway either');
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(await page.evaluate("document.querySelectorAll('.panel-songs-practice .is-now, .panel-songs-practice .is-next').length"), 0, 'and it stays off');
  assert.ok(await page.evaluate("window.__warns.some((w) => w.startsWith('[band-coach] play view:'))"), 'recorded with a stable prefix');
  assert.deepEqual(page.exceptions, []);
});

// Plan Part C tidy-up: the last try's marks row (one mark per cue of THAT step)
// belongs to that step; after a pass the next step shows none. (The bar strip
// stays on purpose: it names its bars, and songs-switch-stops-recording pins
// that the step after shows the result just earned.)
test('after a pass the next step shows no marks row from the try before', async (t) => {
  const page = await openDrumSong(t, { mode: 'rehearse', midi: true });
  await toTurn(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  // From the fake e-kit's port, so the test browser's microphone beeps are not counted.
  for (const pieces of CUES) for (const p of pieces) await midiNoteOn(page, 'kit-1', GM_NOTE[p]);
  await page.waitFor(`!(${H4}).startsWith('Play the drums in order')`, 8000);
  assert.match(await page.evaluate("document.querySelector('.panel-songs-verdict').textContent"), /^Nice/, 'passed, and the pass line stays');
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-marks-final')"), false, 'no marks row under the new step');
  assert.ok(await page.evaluate("document.querySelectorAll('.panel-songs-bar').length > 0"), 'the bar strip, which names its bars, stays');
  assert.deepEqual(page.exceptions, []);
});

// Plan Part C tidy-up: the marks have a visible key, one entry per mark shape in
// the row, each with its word, and only the ones in use.
test('the marks row has a key: each mark shown, with its word, and only those in use', async (t) => {
  const page = await openDrumSong(t, { mode: 'rehearse', midi: true });
  await toTurn(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  const key = () => page.evaluate("Array.from(document.querySelectorAll('.panel-songs-marks-box:not(.panel-songs-marks-final) .panel-songs-marks-key [data-key]')).map((e) => [e.dataset.key, e.textContent, !!e.querySelector('svg path')])");
  assert.deepEqual(await key(), [], 'nothing marked yet: no key');
  await midiNoteOn(page, 'kit-1', GM_NOTE.snare);
  await midiNoteOn(page, 'kit-1', GM_NOTE.kick);
  await page.waitFor("document.querySelectorAll('.panel-songs-marks li')[0].dataset.verdict === 'wrong'", 3000);
  assert.deepEqual(await key(), [['wrong', 'Wrong one', true]]);
  await midiNoteOn(page, 'kit-1', GM_NOTE['hihat-closed']);
  await page.waitFor("document.querySelectorAll('.panel-songs-marks li')[1].dataset.verdict === 'on-time'", 3000);
  // Changed 21 Dec 2026 (screen fixes C8): this is the untimed in-order step, so a right beat reads "Right", not "On time".
  assert.deepEqual(await key(), [['right', 'Right', true], ['wrong', 'Wrong one', true]], 'in a fixed order');
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-marks-key').getAttribute('aria-hidden')"), 'true', 'each mark already says its word to a screen reader');
  assert.deepEqual(page.exceptions, []);
});
