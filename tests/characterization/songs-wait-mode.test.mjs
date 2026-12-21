// "Wait for me" on screen (plan Part C): on a timed drum step the song clock,
// the picture, the strip and the clicks hold on each cue until the right drums
// arrive; a wrong drum does not release it; Skip this one (and Space) always
// moves on; a cue the input cannot check never holds; Check has no Wait
// control; the choice is saved and goes into a backup. Marks appear per hit and
// the result shows the same marks; a try ends by itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUES, GM_NOTE, KIT, GUIDE, H4, btn, openDrumSong, toTurn, countedIn } from '../helpers/drum-play.mjs';
import { midiNoteOn } from '../helpers/fake-midi.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WAIT = "document.getElementById('songsWaitForMe')";
const hit = (...pieces) => `(${pieces.map((p) => `window.__coach.songsNote(${GM_NOTE[p]}, true)`).join(', ')})`;
const liveMarks = "Array.from(document.querySelectorAll('.panel-songs-marks-box:not(.panel-songs-marks-final) li')).map((li) => li.dataset.verdict)";
const finalMarks = "Array.from(document.querySelectorAll('.panel-songs-marks-final li')).map((li) => li.dataset.verdict)";

// Pass the in-order step (every drum, in order), landing on the timed beat step.
async function toTimedStep(page) {
  await toTurn(page);
  assert.match(await page.evaluate(H4), /^Play the drums in order/);
  assert.equal(await page.evaluate(`!!${WAIT}`), false, 'the in-order step waits already: no switch');
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  for (const pieces of CUES) await page.evaluate(hit(...pieces));
  await page.evaluate(`${btn('Stop and check')}.click()`);
  await page.waitFor(`!(${H4}).startsWith('Play the drums in order')`, 8000);
  await toTurn(page);
}
const pic = (page) => page.evaluate(`(() => { const k = ${KIT}, g = ${GUIDE}; return { cue: k.dataset.cue, now: k.dataset.now, beat: g && g.dataset.beat, index: g && g.dataset.index, waiting: (document.querySelector('.panel-songs-waiting') || {}).textContent || '' }; })()`);

test('Check has no Wait for me; Learn offers it on the timed step; the choice is saved and goes into a backup', async (t) => {
  const page = await openDrumSong(t, { mode: 'check' });
  await toTurn(page);
  assert.equal(await page.evaluate(`!!${WAIT}`), false, 'no switch in Check');
  await page.evaluate(`document.querySelector('.panel-songs-mode [data-mode="learn"]').click()`);
  await page.waitFor(`document.querySelector('.panel-songs-mode [data-mode="learn"]').getAttribute('aria-pressed') === 'true'`);
  await toTimedStep(page);
  assert.equal(await page.evaluate(`!!${WAIT} && !${WAIT}.checked`), true, 'offered, off by default');
  assert.equal(await page.evaluate("'waitForMe' in window.__coach.db().prefs"), false, 'off is not stored');
  await page.evaluate(`${WAIT}.click()`);
  await page.waitFor(`${WAIT}.checked`);
  assert.equal(await page.evaluate('window.__coach.db().prefs.waitForMe'), true);
  assert.equal(await page.evaluate("document.activeElement.id"), 'songsWaitForMe', 'focus stays on the switch after it redraws');
  assert.match(await page.evaluate("document.querySelector('.panel-songs-wait').textContent"), /marked on playing the right notes in order, not on timing/);
  await page.evaluate(`(() => {
    window.__downloads = []; const blobs = new Map(); const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (b) => { const u = make(b); blobs.set(u, b); return u; };
    HTMLAnchorElement.prototype.click = function () { const b = blobs.get(this.href); if (this.download && b) b.text().then((text) => window.__downloads.push({ name: this.download, text })); };
  })()`);
  await page.evaluate("document.getElementById('backupSaveBtn').click()");
  await page.waitFor('window.__downloads.length > 0');
  const file = JSON.parse((await page.evaluate('window.__downloads'))[0].text);
  assert.equal(file.db.prefs.waitForMe, true, 'the backup carries it');
  assert.deepEqual(page.exceptions, []);
});

test('wait mode holds the clock, the picture and the strip on a cue until its drums; a wrong drum does not release it; Skip and Space do', async (t) => {
  const page = await openDrumSong(t, { midi: true, prefs: { waitForMe: true } });
  await toTimedStep(page);
  assert.equal(await page.evaluate(`${WAIT}.checked`), true, 'the saved choice is in force');
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await sleep(1500); // the first cue is due on the downbeat: three eighth notes' worth of waiting
  let p = await pic(page);
  assert.deepEqual([p.cue, p.now, p.beat, p.index], ['0', 'hihat-closed kick', '1', '0'], 'picture and strip held on the first beat');
  assert.equal(p.waiting, 'Waiting for: Hi-hat closed + Kick');
  assert.equal(await page.evaluate(`!!${btn('Skip this one')}`), true);
  await page.evaluate(hit('snare'));
  await sleep(800);
  p = await pic(page);
  assert.deepEqual([p.cue, p.beat], ['0', '1'], 'a wrong drum does not release it');
  await page.evaluate(hit('kick', 'hihat-closed'));
  await page.waitFor(`${KIT}.dataset.cue === '1'`, 3000);
  await sleep(1200);
  p = await pic(page);
  assert.equal(p.cue, '1', 'held again on the next cue');
  assert.equal(p.waiting, 'Waiting for: Hi-hat closed');
  assert.equal((await page.evaluate(liveMarks))[0], 'on-time', 'the held cue is marked on what was played, not timing');
  await page.evaluate(`${btn('Skip this one')}.click()`);
  await page.waitFor(`${KIT}.dataset.cue === '2'`, 3000);
  await sleep(1200);
  assert.equal((await pic(page)).cue, '2', 'skipped on, and held on the cue after');
  await page.evaluate("document.body.focus(); document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))");
  await page.waitFor(`${KIT}.dataset.cue === '3'`, 3000);
  assert.equal(await page.evaluate(`!!${btn('Stop and check')}`), true, 'Space skipped; the try goes on');
  assert.deepEqual(page.exceptions, []);
});

test('live marks per hit equal the result; a timed try ends by itself at the end of the passage', async (t) => {
  const page = await openDrumSong(t, { midi: true });
  await toTimedStep(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  // Each cue on its time, one wrong drum on cue 3 and nothing on cues 5 and 6: 8 of 12 hits, under
  // the step's 80%, so the try fails and its final marks show. (It used to leave out cue 5 alone and
  // fail only on the fake microphone's beeps, counted as extra hits with a MIDI kit connected: #638.)
  const plan = CUES.map((pieces, i) => (i === 3 ? ['snare'] : i === 5 || i === 6 ? [] : pieces));
  const out = await page.evaluate(`(async () => {
    const start = window.__coach.songsRecordStart(), plan = ${JSON.stringify(plan.map((ps) => ps.map((p) => GM_NOTE[p])))};
    const seen = [];
    for (let i = 0; i < plan.length; i++) {
      while (window.__coach.audioNow() < start + i * 0.5) await new Promise((r) => setTimeout(r, 3));
      for (const n of plan[i]) window.__coach.songsNoteAt(n, i * 0.5, true);
      await new Promise((r) => setTimeout(r, 300));
      seen.push(${liveMarks});
    }
    let last = null;
    while (document.querySelector('.panel-songs-marks-box:not(.panel-songs-marks-final)')) { last = ${liveMarks}; await new Promise((r) => setTimeout(r, 10)); }
    return { seen, last };
  })()`);
  assert.equal(out.seen[0][0], 'on-time', 'a mark appears as the hit lands');
  assert.equal(out.seen[3][3], 'wrong', 'the wrong drum is marked wrong while playing');
  await page.waitFor("document.querySelector('.panel-songs-marks-final')", 8000);
  assert.equal(await page.evaluate(`!!${btn('Stop and check')}`), false, 'the try ended by itself');
  const final = await page.evaluate(finalMarks);
  assert.equal(final[3], 'wrong');
  assert.equal(final[5], 'missed');
  assert.equal(final[6], 'missed');
  assert.deepEqual(final, out.last, 'the result shows the marks the try showed at its end');
  assert.deepEqual(page.exceptions, []);
});

test('on a microphone a cue the app cannot check never holds, and one line says so', async (t) => {
  const page = await openDrumSong(t, { prefs: { waitForMe: true } });
  await toTimedStep(page);
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-mic-limit').textContent"), 'On a microphone the app can\'t tell toms, crash or ride apart, so it won\'t wait for those.');
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  for (let i = 0; i < 7; i++) {
    await page.waitFor(`${KIT}.dataset.cue === '${i}'`, 3000);
    await page.evaluate(`${btn('Skip this one')}.click()`);
  }
  // The last cue is the crash: on a microphone it is not held, so the try runs past it and ends.
  await page.waitFor("document.querySelector('.panel-songs-marks-final')", 6000);
  assert.deepEqual(page.exceptions, []);
});

test('without wait mode the microphone line says the app will not check those drums', async (t) => {
  const page = await openDrumSong(t);
  await toTimedStep(page);
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-mic-limit').textContent"), 'On a microphone the app can\'t tell toms, crash or ride apart, so it won\'t check those.');
  assert.deepEqual(page.exceptions, []);
});

test('the in-order step ends by itself once every beat has its hits', async (t) => {
  const page = await openDrumSong(t);
  await toTurn(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  for (const pieces of CUES) await page.evaluate(hit(...pieces));
  // (Whether it passes depends on the test browser's fake microphone beeps, heard as extra hits.)
  await page.waitFor(`!${btn('Stop and check')} && !!document.querySelector('.panel-songs-marks-final')`, 6000);
  assert.deepEqual(page.exceptions, []);
});

// Plan Part C on screen, tidy-up fixes.
// Hits from the fake e-kit's own MIDI port (source 'midi', as a real kit sends them).
const kitHit = async (page, ...pieces) => { for (const p of pieces) await midiNoteOn(page, 'kit-1', GM_NOTE[p]); };
const heldOn = (page, i) => page.waitFor(`${KIT}.dataset.cue === '${i}' && /^Waiting for/.test((document.querySelector('.panel-songs-waiting') || {}).textContent || '')`, 4000);

test('while a cue is held, a wrong drum shows in the marks row, not only on the pad', async (t) => {
  const page = await openDrumSong(t, { midi: true, prefs: { waitForMe: true } });
  await toTimedStep(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await heldOn(page, 0);
  await kitHit(page, 'snare');
  await sleep(600);
  assert.equal((await pic(page)).cue, '0', 'still held');
  assert.equal(await page.evaluate(`${KIT}.dataset.mark`), 'snare wrong', 'the pad says wrong');
  assert.equal((await page.evaluate(liveMarks))[0], 'wrong', 'and so does the row (the strip draws the same marks)');
  assert.deepEqual(page.exceptions, []);
});

test('with a MIDI kit connected, a microphone hit does not release a held cue', async (t) => {
  const page = await openDrumSong(t, { midi: true, prefs: { waitForMe: true } });
  await toTimedStep(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await heldOn(page, 0);
  const heard = () => page.evaluate("Number(document.querySelector('.panel-songs-count').textContent.match(/(\\d+)\\s*$/)[1])");
  const before = await heard();
  // Real hits through the microphone chain, spaced so none merges into the next.
  await page.evaluate("window.__coach.testDrumHit([{ kind: 'kick', atMs: 0 }, { kind: 'hihat', atMs: 350 }, { kind: 'kick', atMs: 700 }])");
  await sleep(1800);
  assert.ok((await heard()) > before, 'the microphone heard them');
  const p = await pic(page);
  assert.deepEqual([p.cue, p.waiting], ['0', 'Waiting for: Hi-hat closed + Kick'], 'the room sound did not release it');
  console.log('DIAG before', JSON.stringify(await page.evaluate('window.__songsDiag()')));
  await page.evaluate(hit('kick', 'hihat-closed'));
  try { await page.waitFor(`${KIT}.dataset.cue === '1'`, 3000); } catch (e) {
    console.log('DIAG after', JSON.stringify(await page.evaluate(`({ d: window.__songsDiag(), cue: ${KIT}.dataset.cue, now: ${KIT}.dataset.now, waiting: (document.querySelector('.panel-songs-waiting') || {}).textContent, ex: null })`)), JSON.stringify(page.exceptions));
    throw e;
  }
  assert.deepEqual(page.exceptions, []);
});

test('a step failed only by extra hits made while it waited says so in one line', async (t) => {
  const page = await openDrumSong(t, { midi: true, prefs: { waitForMe: true } });
  await toTimedStep(page);
  const title = await page.evaluate(H4);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  for (let i = 0; i < CUES.length; i++) {
    await heldOn(page, i);
    if (i === 2) await midiNoteOn(page, 'kit-1', 48); // the high tom
    await kitHit(page, ...CUES[i]);
  }
  await page.waitFor("document.querySelector('.panel-songs-marks-final')", 8000);
  assert.equal(await page.evaluate(H4), title, 'the step is not passed: the pass rule allows no extra');
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-verdict').textContent"), 'The extra notes you played while it waited are what failed this one. Play only what it is waiting for.');
  assert.deepEqual(page.exceptions, []);
});

// Fix pass 2, item 10: Wait for me off, every beat right and on time, one extra hit: the step still
// fails (the pass rule allows none), and the result says the extra hits failed it -- never "Which
// drum: Miss" or "Timing: Miss" beside a row of on-time marks.
test('without wait mode, a try failed only by an extra hit says so, and no right dim reads Miss', async (t) => {
  const page = await openDrumSong(t, { midi: true });
  await toTimedStep(page);
  const title = await page.evaluate(H4);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await page.evaluate(`(async () => {
    const start = window.__coach.songsRecordStart(), plan = ${JSON.stringify(CUES.map((ps) => ps.map((p) => GM_NOTE[p])))};
    for (let i = 0; i < plan.length; i++) {
      while (window.__coach.audioNow() < start + i * 0.5) await new Promise((r) => setTimeout(r, 3));
      for (const n of plan[i]) window.__coach.songsNoteAt(n, i * 0.5, true, 'midi');
      if (i === 2) window.__coach.songsNoteAt(48, 1.25, true, 'midi'); // the high tom, between beats
    }
  })()`);
  await page.waitFor("document.querySelector('.panel-songs-marks-final')", 8000);
  assert.equal(await page.evaluate(H4), title, 'not passed: the pass rule allows no extra');
  assert.deepEqual((await page.evaluate(finalMarks)).filter((v) => v !== 'on-time'), [], 'every beat on time');
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-verdict').textContent"), 'The extra hits you played are what failed this one. Play only the written hits.');
  const lines = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-assessed li')).map((li) => [li.dataset.dim, li.dataset.state, li.textContent])");
  assert.deepEqual(lines.filter(([, state]) => state === 'miss'), [['extras', 'miss', 'Extra hits: Miss (1 more than this step allows)']], JSON.stringify(lines));
  assert.deepEqual(page.exceptions, []);
});

// Fix pass 2, item 11: on a microphone (an acoustic kit) a sound the judge pairs with nothing is
// forgiven and has no mark; it must not take the last real hit's mark off its pad.
test('a microphone hit with no mark leaves the pad mark of the last hit', async (t) => {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const wav = join(mkdtempSync(join(tmpdir(), 'band-coach-quiet-')), 'quiet.wav'), n = 48000 * 20, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0, 'ascii'); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8, 'ascii'); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(48000, 24); buf.writeUInt32LE(96000, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36, 'ascii'); buf.writeUInt32LE(n * 2, 40);
  writeFileSync(wav, buf); // silence: the fake microphone's own beeps would be heard as hits
  const page = await openDrumSong(t, { prefs: { waitForMe: true }, fakeAudioFile: wav });
  await toTimedStep(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  await heldOn(page, 0);
  await page.evaluate("window.__coach.testDrumHit([{ kind: 'kick', atMs: 0 }])");
  await page.waitFor(`/^kick /.test(${KIT}.dataset.mark || '')`, 4000);
  const mark = await page.evaluate(`${KIT}.dataset.mark`);
  await page.evaluate("window.__coach.testDrumHit([{ kind: 'kick', atMs: 0 }])"); // the kick again: this cue has had its kick
  await sleep(1500);
  assert.equal(await page.evaluate(`${KIT}.dataset.mark`), mark, 'the kick keeps its mark');
  assert.equal(await page.evaluate(`${KIT}.querySelectorAll('.play-mark').length`), 1);
  assert.deepEqual(page.exceptions, []);
});
