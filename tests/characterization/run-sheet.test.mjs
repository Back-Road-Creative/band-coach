// The Run sheet (preview and test builds only): one tap from anywhere in a preview, the rows of
// the device it is open on, a Ready check that is green or says what to do, Load test song, and
// the results text that is copied. Driven on a preview build served from a loopback address, as
// GitHub Pages serves it, with a made-up test song beside it (tests/helpers/preview-site.mjs).
// tests/unit/run-sheet.test.mjs holds the wording of the copied text line by line.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launchPage } from '../helpers/browser.mjs';
import { FAKE_MIDI_INIT, midiAddPort, midiSend } from '../helpers/fake-midi.mjs';
import { FAKE_SEPARATOR_INIT } from '../helpers/fake-separator.mjs';
import { servePreview } from '../helpers/preview-site.mjs';
import { axeSource, scan } from '../helpers/journey.mjs';

const REQUIRED = JSON.parse(readFileSync(new URL('../../docs/required-real-use-rows.json', import.meta.url), 'utf8')).rows;
const TITLE = 'Test song: Extraordinary by Tom McKenzie, CC BY 4.0';
// The microphone answer and the clipboard are the test's to set; a real browser asks the person.
const INIT = FAKE_MIDI_INIT + `
  window.__mic = 'prompt';
  navigator.permissions.query = () => Promise.resolve({ state: window.__mic });
  window.__copied = null;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } });
`;
const PHONE = `
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
  Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
  window.__shared = null;
  navigator.share = (d) => { window.__shared = d; return Promise.resolve(); };
`;
// store/preload.js marks <html> at DOMContentLoaded, which is after the app's own script has run.
const SHELL = `document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-shell', 'store'));`;

let withSong, noSong;
before(async () => { withSong = await servePreview(); noSong = await servePreview({ song: false, commit: 'def5678' }); });
after(async () => { await withSong.close(); await noSong.close(); });

const click = (page, id) => page.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
const rowKeys = (page) => page.evaluate("Array.from(document.querySelectorAll('#runSheetRows .rs-row')).map((r) => r.dataset.row)");
const ready = (page) => page.evaluate("Object.fromEntries(Array.from(document.querySelectorAll('#runSheetReady li')).map((li) => [li.id.replace('runSheetReady-', ''), { state: li.dataset.state, text: li.children[1].lastChild.textContent, button: li.querySelector('button') ? li.querySelector('button').textContent : null }]))");
const text = (page) => page.evaluate("document.getElementById('runSheetText').textContent");
const type = (page, id, value) => page.evaluate(`(() => { const i = document.getElementById(${JSON.stringify(id)}); i.focus(); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
async function openSheet(page) {
  await click(page, 'runSheetBtn');
  await page.waitFor("!document.getElementById('runSheet').hidden && document.getElementById('runSheetReady-song') ? document.getElementById('runSheetReady-song').dataset.state !== 'note' : !document.getElementById('runSheet').hidden", 15000);
}
const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };

test('one tap opens it over any screen; Escape and Close leave it; the device it is on decides the rows', { timeout: 120000 }, async (t) => {
  const page = await launchPage(withSong.base, { initScript: INIT });
  t.after(() => page.close());
  const btn = await page.evaluate("(() => { const b = document.getElementById('runSheetBtn'), r = b.getBoundingClientRect(); return { text: b.textContent, top: r.top, w: r.width, h: r.height, pos: getComputedStyle(b).position, tap: parseFloat(getComputedStyle(b, '::after').height) }; })()");
  assert.deepEqual({ text: btn.text, pos: btn.pos, top: btn.top }, { text: 'Run sheet', pos: 'fixed', top: 0 }, 'in the PREVIEW strip, on every screen');
  assert.ok(btn.tap >= 44, 'a finger-sized target: ' + btn.tap + 'px');
  assert.equal(await page.evaluate("document.getElementById('runSheet').hidden"), true);

  await page.evaluate('document.querySelector(\'#mainNav button[data-route="settings"]\').click()');
  await openSheet(page);
  assert.equal(await page.evaluate("document.activeElement.id"), 'runSheetTitle', 'focus moves into the sheet');
  assert.equal(await page.evaluate("document.getElementById('runSheet').getAttribute('role') + '|' + document.getElementById('runSheet').getAttribute('aria-modal')"), 'dialog|true');

  // A desktop browser is the PC: its four rows, in run order.
  assert.deepEqual(await rowKeys(page), ['W8', 'K3', 'P1', 'P3:drums']);
  assert.equal(await page.evaluate("document.getElementById('runSheetDevice-pc').getAttribute('aria-pressed')"), 'true');
  const names = await page.evaluate("Array.from(document.querySelectorAll('#runSheetRows .rs-row h3')).map((h) => h.textContent.replace(/^\\d+\\. /, ''))");
  for (const n of names) assert.ok(REQUIRED.includes(n), 'row name as the release check spells it: ' + n);
  assert.match(await page.evaluate("document.querySelector('#runSheetRow-P3-drums .rs-half').textContent"), /One row, two halves\. This is the drums half; the guitar half is run on the phone\./);

  // Accessible as built, in both themes, with an answer given.
  await click(page, 'runSheetRow-W8-pass');
  await click(page, 'runSheetRow-K3-fail');
  await page.evaluate(axeSource);
  await scan(page, 'Run sheet, PC rows');
  await page.evaluate("document.documentElement.setAttribute('data-theme', 'dark')");
  await scan(page, 'Run sheet, PC rows, dark');
  await page.evaluate("document.documentElement.removeAttribute('data-theme')");
  await click(page, 'runSheetRow-W8-pass');
  await click(page, 'runSheetRow-K3-fail');

  // One tap switches when the guess is wrong, and the choice is kept.
  await click(page, 'runSheetDevice-phone');
  assert.deepEqual(await rowKeys(page), ['G2', 'P2', 'P3:guitar']);
  assert.deepEqual(Object.keys(await ready(page)), ['build', 'mic', 'phones'], 'a phone has no MIDI line and no test song line');
  await click(page, 'runSheetDevice-windows');
  assert.deepEqual(await rowKeys(page), ['muted', 'slow', 'S1']);
  const s1 = await page.evaluate("(() => { const r = document.getElementById('runSheetRow-S1'); return { text: r.textContent, controls: r.querySelectorAll('button, input').length }; })()");
  assert.match(s1.text, /Run for you/);
  assert.equal(s1.controls, 0, 'S1 has nothing to press');

  await page.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  assert.equal(await page.evaluate("document.getElementById('runSheet').hidden"), true, 'Escape closes it');
  assert.equal(await page.evaluate("document.activeElement.id"), 'runSheetBtn', 'focus goes back to the button');
  await page.goto(withSong.base);
  await openSheet(page);
  assert.deepEqual(await rowKeys(page), ['muted', 'slow', 'S1'], 'the chosen device survives a reload');
  await click(page, 'runSheetClose');
  assert.equal(await page.evaluate("document.getElementById('runSheet').hidden"), true);
  assert.equal(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), true);
});

test('Ready check without and with the kit, the microphone and the test song', { timeout: 180000 }, async (t) => {
  const page = await launchPage(withSong.base, { initScript: INIT });
  t.after(() => page.close());
  await openSheet(page);
  let r = await ready(page);
  assert.deepEqual(Object.keys(r), ['build', 'midi', 'mic', 'phones', 'song']);
  assert.deepEqual(r.build, { state: 'ok', text: 'Preview of main at abc1234. Not a release.', button: null });
  assert.deepEqual(r.midi, { state: 'do', text: 'MIDI is not connected.', button: 'Connect MIDI' });
  assert.deepEqual(r.mic, { state: 'do', text: 'Microphone not allowed yet.', button: 'Allow microphone' });
  assert.deepEqual(r.phones, { state: 'note', text: 'Wear headphones for K3.', button: null });
  assert.deepEqual(r.song, { state: 'do', text: 'Test song not loaded (Extraordinary by Tom McKenzie, CC BY 4.0).', button: 'Load test song' });

  // MIDI asked for, nothing plugged in.
  await click(page, 'runSheetMidi');
  await page.waitFor("document.getElementById('runSheetReady-midi').textContent.includes('No MIDI device found')", 15000);
  assert.deepEqual((await ready(page)).midi, { state: 'do', text: 'No MIDI device found. Plug the kit in by USB and turn it on.', button: null });

  // The kit plugged in: named, and one tap from Hit each pad.
  await midiAddPort(page, 'kit', 'Xkorce Drum');
  await page.waitFor("document.getElementById('runSheetReady-midi').textContent.includes('Xkorce Drum')", 15000);
  assert.deepEqual((await ready(page)).midi, { state: 'do', text: 'MIDI: Xkorce Drum. Pads not learned yet.', button: 'Hit each pad' });
  assert.match(await page.evaluate("document.getElementById('runSheetRow-K3-facts').textContent"), /Kit: Xkorce Drum\. Saved pads: none \(Hit each pad has not been run\)\./);
  await click(page, 'runSheetLearn');
  assert.deepEqual(await page.evaluate("({ sheet: document.getElementById('runSheet').hidden, setup: document.getElementById('setupSheet').hidden, learn: !!document.getElementById('kitLearn'), focus: document.activeElement.id })"),
    { sheet: true, setup: false, learn: true, focus: 'kitLearn' }, 'the sheet steps aside and the kit set-up is open on Hit each pad');

  // Hit each pad, for real: kick, snare, then the pedal, which sends a position and a note.
  await click(page, 'kitLearn');
  const hit = async (bytes) => { await midiSend(page, 'kit', bytes); await page.evaluate('new Promise((r) => setTimeout(r, 450))'); };
  const piece = () => page.evaluate("document.getElementById('kitLearnStatus').textContent");
  for (let i = 0; i < 12 && !/Kick/.test(await piece()); i++) await click(page, 'kitLearnSkip');
  await hit([0x99, 36, 100]);
  for (let i = 0; i < 12 && !/Snare/.test(await piece()); i++) await click(page, 'kitLearnSkip');
  await hit([0x99, 38, 100]);
  for (let i = 0; i < 12 && !/Hi-hat pedal/.test(await piece()); i++) await click(page, 'kitLearnSkip');
  await midiSend(page, 'kit', [0xb9, 4, 127]);
  await hit([0x99, 44, 100]);
  await click(page, 'kitLearnStop').catch(() => {});
  await openSheet(page);
  await page.waitFor("document.getElementById('runSheetReady-midi').dataset.state === 'ok'", 15000);
  assert.deepEqual((await ready(page)).midi, { state: 'ok', text: 'MIDI: Xkorce Drum, pads learned.', button: null });
  await page.waitFor("/Hi-hat pedal sent/.test(document.getElementById('runSheetRow-K3-facts').textContent)", 15000);
  assert.equal(await page.evaluate("document.getElementById('runSheetRow-K3-facts').textContent"),
    'Copied with this row. Kit: Xkorce Drum. Saved pads: Kick 36, Snare 38. Hi-hat pedal sent: a note (44) and a position (CC4).');

  // The microphone: asked for from the line itself.
  await page.evaluate("window.__mic = 'granted'");
  await click(page, 'runSheetMic');
  await page.waitFor("document.getElementById('runSheetReady-mic').dataset.state === 'ok'", 15000);
  assert.deepEqual((await ready(page)).mic, { state: 'ok', text: 'Microphone allowed.', button: null });

  // Load test song: one tap, the song with its chart and its recording as the backing track.
  await click(page, 'runSheetLoadSong');
  await page.waitFor("document.getElementById('runSheetReady-song').dataset.state === 'ok'", 30000);
  r = await ready(page);
  assert.equal(r.song.button, 'Open test song');
  assert.match(r.song.text, /^Test song loaded\. In Songs: "Test song: Extraordinary by Tom McKenzie, CC BY 4\.0"\. Chart checked against the drum stems: kick \d+ ms, snare \d+ ms off on average\. Stand-in sound, not the real song\.$/);
  assert.ok(withSong.requests.includes('/test-song/song.json') && withSong.requests.includes('/test-song/extraordinary.wav'), 'fetched from beside the page');
  const manifest = JSON.parse(readFileSync(new URL('file://' + withSong.dir + '/test-song/song.json'), 'utf8'));
  const stored = await page.evaluate(`(async () => {
    const read = (db, key) => new Promise((res, rej) => { const q = indexedDB.open(db); q.onerror = () => rej(q.error); q.onsuccess = () => { const g = q.result.transaction('kv', 'readonly').objectStore('kv').get(key); g.onsuccess = () => { q.result.close(); res(g.result); }; }; });
    const song = await read('bcpreview-songs', 'song:test-song-extraordinary'), b = await read('bcpreview-backings', 'backing:test-song-extraordinary');
    return { title: song.title, licence: song.licence, notes: song.parts[0].notes.length, bytes: b.bytes.byteLength, name: b.name, type: b.type, hash: b.hash, beats: b.alignment.beats.length, downbeats: b.alignment.downbeats.length, live: (await indexedDB.databases()).map((d) => d.name).filter((n) => n.startsWith('bandcoach')) };
  })()`);
  assert.deepEqual(stored, { title: TITLE, licence: 'CC BY 4.0', notes: manifest.song.parts[0].notes.length, bytes: manifest.audio.bytes, name: 'Extraordinary by Tom McKenzie, CC BY 4.0.wav', type: 'audio/wav', hash: manifest.audio.fnv, beats: manifest.alignment.beats.length, downbeats: 1, live: [] });

  // One tap from the Ready check opens it as a drum lesson with its backing track, whatever
  // instrument was chosen before. It is listed under a name that carries the credit.
  await click(page, 'runSheetOpenSong');
  assert.equal(await page.evaluate("document.getElementById('runSheet').hidden"), true);
  await page.waitFor("/Backing track: Extraordinary by Tom McKenzie, CC BY 4\\.0\\.wav/.test(document.getElementById('panelHost').textContent) && /Set timing/.test(document.getElementById('panelHost').textContent)", 30000);
  assert.equal(await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).filter((b) => b.textContent === ${JSON.stringify(TITLE)}).length`), 1);
  assert.equal(await page.evaluate("/Kick/.test(document.getElementById('panelHost').textContent) && /Your turn|Play it/.test(document.getElementById('panelHost').textContent)"), true, 'a drum lesson');

  // A reload keeps it loaded; nothing to tap again.
  await page.goto(withSong.base);
  await openSheet(page);
  assert.equal((await ready(page)).song.state, 'ok');
});

test('answers are saved as he goes, and Copy results copies exactly the text shown', { timeout: 120000 }, async (t) => {
  const page = await launchPage(withSong.base, { initScript: INIT });
  t.after(() => page.close());
  await openSheet(page);
  assert.match(await text(page), /\nNothing answered yet\.\n/);
  // A note typed before Pass or Fail is kept through another row's answer and a reload, and is not an answer.
  await type(page, 'runSheetRow-P1-note', 'typed first');
  await click(page, 'runSheetRow-K3-fail');
  assert.equal(await page.evaluate("document.getElementById('runSheetRow-P1-note').value"), 'typed first');
  await click(page, 'runSheetRow-K3-fail');
  await page.goto(withSong.base);
  await openSheet(page);
  assert.equal(await page.evaluate("document.getElementById('runSheetRow-P1-note').value"), 'typed first');
  assert.match(await text(page), /\nNothing answered yet\.\n/);
  await click(page, 'runSheetRow-W8-pass');
  await type(page, 'runSheetRow-W8-note', 'Started on the downbeat at both speeds');
  await click(page, 'runSheetRow-K3-fail');
  await click(page, 'runSheetRow-P3-drums-pass');
  await type(page, 'runSheetRow-P3-drums-note', 'never held');
  assert.equal(await page.evaluate("document.activeElement.id"), 'runSheetRow-P3-drums-note', 'typing a note keeps the cursor in it');
  assert.deepEqual(await page.evaluate("['W8', 'K3', 'P1', 'P3-drums'].map((k) => document.getElementById('runSheetRow-' + k).dataset.result + ':' + document.getElementById('runSheetRow-' + k + '-pass').getAttribute('aria-pressed') + ':' + document.getElementById('runSheetRow-' + k + '-fail').getAttribute('aria-pressed'))"),
    ['pass:true:false', 'fail:false:true', ':false:false', 'pass:true:false']);
  assert.match(await page.evaluate("localStorage.getItem('bcpreview.runsheet')"), /"W8":\{"result":"pass","note":"Started on the downbeat at both speeds"/, 'saved under the preview\'s own name');
  assert.equal(await page.evaluate("Object.keys(localStorage).filter((k) => k.startsWith('bandcoach')).length"), 0, 'nothing written under the live app\'s names');

  await page.goto(withSong.base);
  await openSheet(page);
  assert.equal(await page.evaluate("document.getElementById('runSheetRow-W8-note').value"), 'Started on the downbeat at both speeds', 'a reload loses nothing');
  const shown = await text(page), d = today();
  const lines = shown.split('\n');
  assert.equal(lines[0], 'Band Coach real-use results');
  assert.equal(lines[1], 'Copy tested: preview of main at abc1234');
  assert.match(lines[2], /^Where: Chrome [\d.]+ on \w+/);
  assert.equal(lines[3], 'Copied: ' + d);
  assert.deepEqual(lines.slice(5, 9), [
    'W8 backing track in real Chrome | Pass | Started on the downbeat at both speeds | ' + d,
    'K3 real kit along a backing track | Fail | no note | ' + d,
    '  Kit: none connected. Saved pads: none (Hit each pad has not been run).',
    'P3 Wait for me never held on a note you had played | Pass (drums half only; the guitar half is run on the phone) | never held | ' + d,
  ]);
  assert.match(shown, /\nTest song: "Extraordinary", from Extraordinary by Tom McKenzie, CC BY 4\.0\. Chart against the drum stems: kick \d+ ms, snare \d+ ms off on average\.\n/);
  assert.match(shown, /\nNot answered on this device: P1 drums: which pad next, within five seconds$/);

  assert.equal(await page.evaluate("document.getElementById('runSheetShare').hidden"), true, 'no Share where the browser has none');
  await click(page, 'runSheetCopy');
  await page.waitFor("window.__copied !== null", 15000);
  assert.equal(await page.evaluate('window.__copied'), shown, 'the clipboard gets exactly what was shown');
  assert.equal(await page.evaluate("document.getElementById('runSheetSay').textContent"), 'Copied. Paste it to whoever keeps the record.');

  // Tapping the pressed answer again takes it back.
  await click(page, 'runSheetRow-K3-fail');
  assert.doesNotMatch(await text(page), /K3 real kit along a backing track \| /);
  // A clipboard that refuses: the text is selected for a copy by hand.
  await page.evaluate("navigator.clipboard.writeText = () => Promise.reject(new Error('no'))");
  await click(page, 'runSheetCopy');
  await page.waitFor("/Could not copy/.test(document.getElementById('runSheetSay').textContent)", 15000);
  assert.equal(await page.evaluate("getSelection().toString().trim()"), (await text(page)).trim());
});

test('on a phone: the phone rows, no kit or test-song lines, Share, and a blocked microphone said plainly', { timeout: 120000 }, async (t) => {
  const page = await launchPage(withSong.base, { initScript: INIT + PHONE + "navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }));" });
  t.after(() => page.close());
  await page.setViewport({ width: 390, height: 844, mobile: true });
  await openSheet(page);
  assert.deepEqual(await rowKeys(page), ['G2', 'P2', 'P3:guitar']);
  let r = await ready(page);
  assert.deepEqual(Object.keys(r), ['build', 'mic', 'phones']);
  assert.equal(r.phones.text, 'Wear headphones for G2. Take them off for its last step.');
  const steps = await page.evaluate("document.getElementById('runSheetRows').textContent");
  assert.match(steps, /"Red River Valley \(chords\)"/);
  assert.match(steps, /"Hot Cross Buns"/);
  await click(page, 'runSheetMic');
  await page.waitFor("/blocked/.test(document.getElementById('runSheetReady-mic').textContent)", 15000);
  assert.deepEqual((await ready(page)).mic, { state: 'do', text: 'Microphone blocked. Allow it in the browser\'s site settings, then reload.', button: null });

  await click(page, 'runSheetRow-P3-guitar-fail');
  await type(page, 'runSheetRow-P3-guitar-note', 'held on the open D');
  const shown = await text(page);
  assert.match(shown, /^Where: Chrome 131 on Android 14$/m);
  assert.match(shown, /^P3 Wait for me never held on a note you had played \| Fail \(guitar half only; the drums half is run on the PC\) \| held on the open D \| \d{4}-\d\d-\d\d$/m);
  assert.doesNotMatch(shown, /Test song|Kit:/);
  assert.equal(await page.evaluate("document.getElementById('runSheetShare').hidden"), false);
  await click(page, 'runSheetShare');
  await page.waitFor('window.__shared !== null', 15000);
  assert.equal(await page.evaluate('window.__shared.text'), shown);
  assert.equal(await page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth && document.getElementById('runSheet').scrollWidth <= document.getElementById('runSheet').clientWidth"), true, 'no sideways scroll at 390 wide');
  // The two starter songs the phone rows name are in Songs for a guitar.
  await click(page, 'runSheetClose');
  await page.evaluate("Array.from(document.querySelectorAll('#picker button')).find((b) => /^Guitar/.test(b.textContent)).click()");
  await page.evaluate('document.querySelector(\'#mainNav button[data-route="songs"]\').click()');
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0", 15000);
  const rows = await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).map((b) => b.textContent)");
  assert.ok(rows.includes('Red River Valley (chords)') && rows.includes('Hot Cross Buns'), rows.join(', '));
});

test('in the Windows app: its rows, named as the Windows app, and the test recording one tap from Recording to mute', { timeout: 180000 }, async (t) => {
  const page = await launchPage(withSong.base, { initScript: INIT + SHELL + FAKE_SEPARATOR_INIT });
  t.after(() => page.close());
  await openSheet(page);
  assert.deepEqual(await rowKeys(page), ['muted', 'slow', 'S1']);
  const r = await ready(page);
  assert.deepEqual(Object.keys(r), ['build', 'midi', 'mic', 'song']);
  assert.equal(r.build.text, 'Windows app test build of main at abc1234. Not a release.');
  await click(page, 'runSheetRow-muted-pass');
  const shown = await text(page);
  assert.match(shown, /^Copy tested: Windows app test build of main at abc1234$/m);
  assert.match(shown, /^Where: Windows app/m);
  assert.match(shown, /^Hand check: muted part \| Pass \| no note \| /m);
  assert.doesNotMatch(shown, /S1/);

  await click(page, 'runSheetLoadSong');
  await page.waitFor("document.getElementById('runSheetReady-song').dataset.state === 'ok'", 30000);
  await click(page, 'runSheetClose');
  await page.evaluate("Array.from(document.querySelectorAll('#picker button')).find((b) => /Drum kit/.test(b.textContent)).click()");
  await page.evaluate('document.querySelector(\'#mainNav button[data-route="songs"]\').click()');
  await page.waitFor(`Array.from(document.querySelectorAll('.panel-songs-row button')).some((b) => b.textContent === ${JSON.stringify(TITLE)})`, 15000);
  await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).find((b) => b.textContent === ${JSON.stringify(TITLE)}).click()`);
  const BTN = (label) => `Array.from(document.querySelectorAll('#panelHost button')).find((b) => b.textContent === ${JSON.stringify(label)})`;
  await page.waitFor(`!!${BTN('Backing track')} || !!${BTN('Add backing track')}`, 30000);
  await page.evaluate(`(${BTN('Add backing track')} || ${BTN('Backing track')}).click()`);
  await page.waitFor("!!document.getElementById('runSheetUseRecording')", 15000);
  assert.equal(await page.evaluate("document.querySelectorAll('#runSheetUseRecording').length"), 1);
  await click(page, 'runSheetUseRecording');
  await page.waitFor("document.querySelector('.panel-songs-mute input[type=file]').files.length === 1", 15000);
  const manifest = JSON.parse(readFileSync(new URL('file://' + withSong.dir + '/test-song/song.json'), 'utf8'));
  assert.deepEqual(await page.evaluate("(() => { const f = document.querySelector('.panel-songs-mute input[type=file]').files[0]; return { name: f.name, size: f.size, type: f.type }; })()"),
    { name: 'Extraordinary by Tom McKenzie, CC BY 4.0.wav', size: manifest.audio.bytes, type: 'audio/wav' });
  // And the app's own Mute takes it from there.
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-mute button')).find((b) => b.textContent === 'Mute and keep as backing track').click()");
  await page.waitFor("/is now this song's backing track/.test((document.getElementById('songsMuteStatus') || {}).textContent || '')", 60000);
  assert.equal(await page.evaluate('window.__sepCalls.length'), 1);
  // After a reload the muted track is still his: the sheet must not offer to load over it.
  await page.goto(withSong.base);
  await openSheet(page);
  assert.deepEqual([(await ready(page)).song.state, (await ready(page)).song.button], ['ok', 'Open test song']);
});

test('a preview published without the test song says so, and offers nothing to load', { timeout: 120000 }, async (t) => {
  const page = await launchPage(noSong.base, { initScript: INIT });
  t.after(() => page.close());
  await openSheet(page);
  const r = await ready(page);
  assert.equal(r.build.text, 'Preview of main at def5678. Not a release.');
  assert.deepEqual(r.song, { state: 'do', text: 'This build has no test song. Say so to whoever keeps the record.', button: null });
  assert.doesNotMatch(await text(page), /Test song/);
  assert.deepEqual(await rowKeys(page), ['W8', 'K3', 'P1', 'P3:drums'], 'the rows are still there');
});
