// Gap 1 journeys (docs/journeys.md "Mute a part"): a real person's clicks through the built page,
// with a mock of the Windows app's separator bridge injected (tests/helpers/fake-separator.mjs).
//   J-A1  separate -> mute drums -> use as backing -> lesson -> Progress; Cancel mid-way first
//         leaves nothing behind.
//   J-A2  a separator error (model files missing) comes back in plain words and keeps nothing.
//   J-A3  without the bridge (downloaded file, phone copy) one line says it works in the Windows
//         app, with no controls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { chooseFile } from '../helpers/file-chooser.mjs';
import { skipDemo } from '../helpers/songs-demo.mjs';
import { FAKE_MIDI_INIT, midiAddPort } from '../helpers/fake-midi.mjs';
import { FAKE_SEPARATOR_INIT } from '../helpers/fake-separator.mjs';
import { writeBackingWav } from '../helpers/backing-wav.mjs';

const WAV = join(mkdtempSync(join(tmpdir(), 'bc-mute-')), 'buns-90.wav');
const FIXTURE = writeBackingWav(WAV, { bpm: 90, beats: 48, leadSec: 1 });
const FIXTURE_SEC = FIXTURE.samples.length / FIXTURE.sampleRate;

const BTN = (label) => `Array.from(document.querySelectorAll('button')).find(b => b.textContent === ${JSON.stringify(label)} && !b.hidden)`;
const PRACTICE_BTN = (label) => `Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === ${JSON.stringify(label)})`;
const muteStatus = "(document.querySelector('#songsMuteStatus') || {}).textContent || ''";
const backingText = "(document.querySelector('.panel-songs-backing') || {}).textContent || ''";

async function openMute(page) {
  await midiAddPort(page, 'kbd-1', 'Test keyboard');
  await page.evaluate("window.__coach.setMod('kbd')");
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
  await page.evaluate(`${BTN('Add backing track')}.click()`);
}

async function setTiming(page) {
  await page.waitFor(`!!${PRACTICE_BTN('Set timing')}`);
  await page.evaluate(`(async () => {
    ${PRACTICE_BTN('Set timing')}.click();
    const t0 = window.__coach.audioNow() + 0.4, spb = 60 / 72;
    for (let i = 0; i < 8; i++) {
      while (window.__coach.audioNow() < t0 + i * spb + 0.01) await new Promise((r) => setTimeout(r, 3));
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    }
  })()`);
  await page.waitFor(`!${PRACTICE_BTN('Set timing')} && !document.querySelector('.panel-songs-backing-tap')`, { timeoutMs: 20000 });
}

test('J-A1: mute the drums and use the rest as the backing track; Cancel first leaves nothing behind', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + FAKE_SEPARATOR_INIT });
  t.after(() => page.close());
  await openMute(page);
  await page.waitFor("!!document.querySelector('.panel-songs-mute input[type=file]')");
  const ticked = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-mute input[type=checkbox]')).filter((c) => c.checked).map((c) => c.value)");
  assert.deepEqual(ticked, ['drums'], 'the drums are ticked to start with');

  // Cancel mid-way.
  await page.evaluate('window.__sepMock = { stepMs: 150, steps: 60, code: null }');
  await chooseFile(page, '.panel-songs-mute input[type=file]', WAV);
  await page.evaluate(`${BTN('Mute and keep as backing track')}.click()`);
  await page.waitFor(`(${muteStatus}).startsWith('Muting the parts: ') && !(${muteStatus}).endsWith(' 0%')`, { timeoutMs: 60000 });
  assert.equal(await page.evaluate('document.activeElement && document.activeElement.textContent'), 'Cancel', 'focus moves to Cancel while it runs');
  assert.ok(await page.evaluate("document.querySelector('.panel-songs-mute progress').value > 0"), 'the bar shows progress');
  await page.evaluate(`${BTN('Cancel')}.click()`);
  await page.waitFor(`(${muteStatus}) === 'Cancelled. Nothing was kept.'`, { timeoutMs: 10000 });
  assert.equal(await page.evaluate('window.__sepCancels'), 1);
  assert.equal(await page.evaluate(`!!${BTN('Remove backing track')}`), false, 'no backing track was kept');
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-backing')"), false, 'the lesson has no backing');
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-action-backing').textContent"), 'Add backing track');
  assert.equal(await page.evaluate("!document.querySelector('.panel-songs-mute progress').hidden || !!" + BTN('Cancel')), false, 'progress and Cancel are gone');
  assert.deepEqual(await page.evaluate('window.__drums'), [], 'no drum part kept from a cancelled run');

  // The full run, same file.
  await page.evaluate('window.__sepMock = { stepMs: 10, steps: 4, code: null }');
  await page.evaluate(`${BTN('Mute and keep as backing track')}.click()`);
  await page.waitFor(`(${muteStatus}).includes('is now this song\\'s backing track')`, { timeoutMs: 60000 });
  assert.equal(await page.evaluate(muteStatus), '"buns-90 (parts muted).wav" is now this song\'s backing track.');
  const call = await page.evaluate('window.__sepCalls[window.__sepCalls.length - 1]');
  assert.equal(call.sampleRate, 44100);
  assert.deepEqual(call.mute, ['drums']);
  assert.equal(call.wantMuted, true);
  assert.equal(call.left, call.right);
  // Decoded at the page's own rate, then resampled: the same length in seconds at 44.1 kHz.
  assert.ok(Math.abs(call.left / 44100 - FIXTURE_SEC) < 0.01, 'resampled to 44.1 kHz stereo: ' + call.left + ' samples for ' + FIXTURE_SEC + ' s');
  const drums = await page.evaluate('window.__drums');
  assert.equal(drums.length, 1, 'the muted drums are handed on for a drum chart');
  assert.equal(drums[0].sampleRate, 44100);
  assert.equal(drums[0].left, call.left);

  // The normal backing flow takes over: the lesson plays the kept track and follows its beat.
  await page.waitFor(`(${backingText}).includes('Backing track: buns-90 (parts muted).wav')`, { timeoutMs: 60000 });
  const bar1 = await page.evaluate(`(${backingText}).match(/Bar 1 starts (\\d+):(\\d+\\.\\d+)/)`);
  assert.ok(bar1 && Math.abs(Number(bar1[1]) * 60 + Number(bar1[2]) - 1.0) < 0.05, 'bar 1 found on the original mix at 1.00 s');
  assert.equal(await page.evaluate(`!!${BTN('Remove backing track')}`), true);

  const before = await page.evaluate('window.__coach.db().mods.kbd.ready');
  await page.evaluate(`${PRACTICE_BTN('Next')}.click()`);
  await skipDemo(page);
  await setTiming(page);
  await page.waitFor(`!!${PRACTICE_BTN('Your turn')}`);
  const heading = await page.evaluate(`(async () => {
    ${PRACTICE_BTN('Your turn')}.click();
    while (!(document.querySelector('.panel-songs-count') && document.querySelector('.panel-songs-count').textContent.startsWith('Notes heard so far'))) await new Promise((r) => setTimeout(r, 4));
    const start = window.__coach.songsRecordStart();
    const offs = [0.03, 0.03 + 60 / 90, 0.03 + 120 / 90];
    const midis = [64, 62, 60];
    for (let i = 0; i < 3; i++) {
      while (window.__coach.audioNow() < start + offs[i]) await new Promise((r) => setTimeout(r, 4));
      window.__coach.songsNoteAt(midis[i], offs[i], true);
    }
    await new Promise((r) => setTimeout(r, 120));
    const h = document.querySelector('.panel-songs-practice h4').textContent;
    ${PRACTICE_BTN('Stop and check')} && ${PRACTICE_BTN('Stop and check')}.click();
    return h;
  })()`);
  await page.waitFor(`document.querySelector('.panel-songs-practice h4').textContent !== ${JSON.stringify(heading)}`, { timeoutMs: 15000 });
  // Progress reads this readiness figure: the lesson on the muted track counted.
  const after = await page.evaluate('window.__coach.db().mods.kbd.ready');
  assert.ok(after > before, 'the lesson counts toward Progress: ' + before + ' -> ' + after);
  assert.deepEqual(page.exceptions, []);
});

test('J-A2: a separator error is said in plain words and nothing is kept', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + FAKE_SEPARATOR_INIT });
  t.after(() => page.close());
  await openMute(page);
  await page.waitFor("!!document.querySelector('.panel-songs-mute input[type=file]')");
  // No file yet: the button says what to do instead of doing nothing.
  await page.evaluate(`${BTN('Mute and keep as backing track')}.click()`);
  assert.equal(await page.evaluate(muteStatus), 'Pick a recording to mute first.');
  await page.evaluate("window.__sepMock = { stepMs: 10, steps: 2, code: 'model-missing' }");
  await chooseFile(page, '.panel-songs-mute input[type=file]', WAV);
  await page.evaluate(`${BTN('Mute and keep as backing track')}.click()`);
  await page.waitFor(`(${muteStatus}).includes('Microsoft Store')`, { timeoutMs: 60000 });
  assert.equal(await page.evaluate(muteStatus), "The app's files for muting parts are missing or damaged. Reinstall Band Coach from the Microsoft Store.");
  assert.equal(await page.evaluate(`!!${BTN('Remove backing track')}`), false);
  assert.equal(await page.evaluate(`${BTN('Mute and keep as backing track')}.disabled`), false, 'the controls come back');
  assert.deepEqual(page.exceptions, []);
});

test('J-A3: without the Windows app, one line says where muting works and no controls show', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT });
  t.after(() => page.close());
  await openMute(page);
  await page.waitFor("!!document.querySelector('.panel-songs-backing-add input[type=file]')");
  const text = await page.evaluate("document.querySelector('.panel-songs-backing-add').textContent");
  assert.ok(text.includes('Muting a part of a recording (the drums, say) works in the Band Coach Windows app.'));
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-mute')"), false);
  assert.equal(await page.evaluate(`!!${BTN('Mute and keep as backing track')}`), false, 'no dead button');
  assert.deepEqual(page.exceptions, []);
});

// J-A4 (plan Gap 1 item 5): the muted drums become a draft drum chart on the normal review
// screen, with its unsure hits listed once and gating "Practice this" until they are checked.
// Muting anything but the drums alone offers no draft.
test('J-A4: draft a drum chart from the muted drums; it opens on the review screen as a draft', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + FAKE_SEPARATOR_INIT });
  t.after(() => page.close());
  await openMute(page);
  await page.waitFor("!!document.querySelector('.panel-songs-mute input[type=file]')");
  await chooseFile(page, '.panel-songs-mute input[type=file]', WAV);
  await page.evaluate(`${BTN('Mute and keep as backing track')}.click()`);
  await page.waitFor(`(${muteStatus}).includes('is now this song\\'s backing track')`, { timeoutMs: 60000 });
  const DRAFT = BTN('Draft a drum chart from the drums');
  await page.waitFor(`!!${DRAFT}`, { timeoutMs: 10000 });
  const songsBefore = await page.evaluate("document.querySelectorAll('.panel-songs-row').length");
  await page.evaluate(`${DRAFT}.click()`);
  await page.waitFor("!document.querySelector('.panel-learn-result').hidden && document.querySelector('.panel-learn-result').textContent.includes('Drums from Hot Cross Buns')", { timeoutMs: 30000 });
  assert.equal(await page.evaluate("document.querySelector('.panel-songs-practice') ? document.querySelector('.panel-songs-practice').closest('[hidden]') !== null || document.querySelector('.panel-songs-practice').hidden : true"), true, 'the lesson is closed so the review screen is in view');
  assert.equal(await page.evaluate("document.activeElement && document.activeElement.textContent"), 'Drums from Hot Cross Buns', 'focus lands on the draft, so it is in view');
  const unsure = await page.evaluate("Array.from(document.querySelectorAll('.panel-learn-unsure-list li')).map((li) => li.textContent)");
  assert.ok(unsure.length > 0 && unsure.every((x) => / — not sure$/.test(x)), 'unsure hits are listed on the review screen: ' + unsure.join(' | '));
  const lines = await page.evaluate("Array.from(document.querySelectorAll('.panel-learn-result li')).map((li) => li.textContent)");
  assert.equal(new Set(lines).size, lines.length, 'no line shows twice');
  // The unsure hits gate "Practice this" like any draft's check items, summed up in ONE check line
  // (each is already listed above as "Note N ... — not sure"), plus a line per drum left out.
  const checks = await page.evaluate("Array.from(document.querySelectorAll('.panel-learn-checklist li')).map((li) => li.textContent)");
  const summary = checks.filter((x) => /^\d+ hits? in this draft (is|are) marked not sure\. Check (it|them) in the editor before practicing\.$/.test(x));
  assert.equal(summary.length, 1, 'one summary line: ' + checks.join(' | '));
  assert.equal(Number(summary[0].match(/^\d+/)[0]), unsure.length, 'the summary counts the unsure hits listed');
  const leftOut = checks.filter((x) => x !== summary[0]);
  assert.ok(leftOut.every((x) => /^Bar \d+, beat \d+: a drum Band Coach cannot name/.test(x)), 'the other check lines are drums left out: ' + leftOut.join(' | '));
  assert.ok(checks.every((x) => !/\bbpm\b/i.test(x)), 'plain words');
  const n = unsure.length + leftOut.length;
  assert.equal(await page.evaluate("document.querySelector('.panel-learn-result .panel-learn-practise-btn').disabled"), true, 'Practice this waits for the check');
  assert.equal(await page.evaluate("document.querySelector('.panel-learn-result .panel-learn-practise-gate-reason').textContent"), 'Fix up the ' + n + ' thing' + (n === 1 ? '' : 's') + ' to check first, then practice.');
  const cards = await page.evaluate("Array.from(document.querySelectorAll('.panel-learn-result .panel-songs-instrument-name')).map((n) => n.textContent)");
  assert.deepEqual(cards, ['Drum kit'], 'a drum chart offers the drum kit only');
  await page.waitFor(`document.querySelectorAll('.panel-songs-row').length === ${songsBefore + 1}`, { timeoutMs: 10000 });
  assert.deepEqual(page.exceptions, []);
});

test('J-A4b: muting more than the drums offers no drum chart draft', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + FAKE_SEPARATOR_INIT });
  t.after(() => page.close());
  await openMute(page);
  await page.waitFor("!!document.querySelector('.panel-songs-mute input[type=file]')");
  await page.evaluate("document.querySelector('.panel-songs-mute input[value=bass]').click()");
  await chooseFile(page, '.panel-songs-mute input[type=file]', WAV);
  await page.evaluate(`${BTN('Mute and keep as backing track')}.click()`);
  await page.waitFor(`(${muteStatus}).includes('is now this song\\'s backing track')`, { timeoutMs: 60000 });
  assert.equal(await page.evaluate(`!!${BTN('Draft a drum chart from the drums')}`), false);
  assert.deepEqual(page.exceptions, []);
});

// Muting restarts the lesson, which decodes the new backing first. Drafting the drums before that
// decode finishes must not let the lesson reopen over the review screen (CI caught this race).
test('J-A4c: drafting while the lesson is still loading its new backing keeps the review screen', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: FAKE_MIDI_INIT + FAKE_SEPARATOR_INIT });
  t.after(() => page.close());
  await openMute(page);
  await page.waitFor("!!document.querySelector('.panel-songs-mute input[type=file]')");
  await chooseFile(page, '.panel-songs-mute input[type=file]', WAV);
  // Every decode after the mute's own one (the restart's) takes 2 s.
  await page.evaluate(`(() => {
    const real = BaseAudioContext.prototype.decodeAudioData;
    let n = 0;
    BaseAudioContext.prototype.decodeAudioData = function (...a) {
      n++;
      const p = real.apply(this, a);
      return n > 1 ? p.then((b) => new Promise((r) => setTimeout(() => r(b), 2000))) : p;
    };
  })()`);
  await page.evaluate(`${BTN('Mute and keep as backing track')}.click()`);
  const DRAFT = BTN('Draft a drum chart from the drums');
  await page.waitFor(`!!${DRAFT}`, { timeoutMs: 60000 });
  await page.evaluate(`${DRAFT}.click()`);
  await page.waitFor("!document.querySelector('.panel-learn-result').hidden && document.querySelector('.panel-learn-result').textContent.includes('Drums from Hot Cross Buns')", { timeoutMs: 30000 });
  await new Promise((r) => setTimeout(r, 3000));
  assert.equal(await page.evaluate("!!document.querySelector('.panel-songs-practice') && !document.querySelector('.panel-songs-practice').closest('[hidden]')"), false, 'the lesson stayed closed');
  assert.deepEqual(page.exceptions, []);
});
