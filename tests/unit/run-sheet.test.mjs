// The Run sheet (preview and test builds only): the rows, which device shows which, and the text
// Copy results puts on the clipboard. That text is what someone else writes the acceptance-record
// rows from, so every row name must be spelled exactly as docs/required-real-use-rows.json spells
// it, and every fact the record asks for must be in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROWS, DEVICES, rowsFor, guessDevice, describeWhere, kitFacts, buildResultsText, songLine, chartLine, sanitizeSheet } from '../../src/core/run-sheet.js';

const REQUIRED = JSON.parse(readFileSync(new URL('../../docs/required-real-use-rows.json', import.meta.url), 'utf8')).rows;
const CHROME_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ELECTRON = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) band-coach-store/1.12.4 Chrome/130.0.6723.59 Electron/33.0.2 Safari/537.36';

test('the sheet covers every required row, each named exactly as the release check names it', () => {
  const names = [...new Set(ROWS.map((r) => r.name))];
  assert.deepEqual([...names].sort(), [...REQUIRED].sort());
});

test('each device shows its own rows in the order they are run', () => {
  assert.deepEqual(DEVICES.map((d) => d.id), ['pc', 'phone', 'windows']);
  assert.deepEqual(rowsFor('pc').map((r) => r.key), ['W8', 'K3', 'P1', 'P3:drums']);
  assert.deepEqual(rowsFor('phone').map((r) => r.key), ['G2', 'P2', 'P3:guitar']);
  assert.deepEqual(rowsFor('windows').map((r) => r.key), ['muted', 'slow', 'S1']);
  assert.deepEqual(rowsFor('nonsense'), rowsFor('pc'), 'an unknown device is the PC');
});

test('P3 is one row answered in two halves, and S1 is run for him', () => {
  const p3 = ROWS.filter((r) => r.name === 'P3 Wait for me never held on a note you had played');
  assert.deepEqual(p3.map((r) => r.half), ['drums half', 'guitar half']);
  const s1 = ROWS.find((r) => r.key === 'S1');
  assert.equal(s1.auto, true);
  assert.ok(ROWS.filter((r) => r.key !== 'S1').every((r) => !r.auto && r.step && r.pass));
});

test('every row is short: a step and a pass line, neither longer than three lines of a phone', () => {
  for (const r of ROWS) {
    assert.ok(r.step.length <= 260, r.key + ' step is ' + r.step.length + ' characters');
    if (r.pass) assert.ok(r.pass.length <= 200, r.key + ' pass line is ' + r.pass.length + ' characters');
  }
});

test('the device is guessed from what the build can know', () => {
  assert.equal(guessDevice({ shell: 'store', userAgent: ELECTRON, maxTouchPoints: 0 }), 'windows');
  assert.equal(guessDevice({ userAgent: CHROME_ANDROID, maxTouchPoints: 5 }), 'phone');
  assert.equal(guessDevice({ userAgent: SAFARI_IPHONE, maxTouchPoints: 5 }), 'phone');
  assert.equal(guessDevice({ userAgent: CHROME_WIN, maxTouchPoints: 0 }), 'pc');
  assert.equal(guessDevice({ userAgent: CHROME_WIN, maxTouchPoints: 10 }), 'pc', 'a touch-screen laptop is still the PC');
  assert.equal(guessDevice({ userAgent: CHROME_ANDROID, maxTouchPoints: 5, uaData: { mobile: true } }), 'phone');
});

test('where it ran: browser and version, or the Windows app, and the device as far as the browser says', () => {
  assert.equal(describeWhere({ userAgent: CHROME_WIN }), 'Chrome 131 on Windows');
  assert.equal(describeWhere({ userAgent: CHROME_WIN, uaData: { platform: 'Windows', platformVersion: '15.0.0', brands: [{ brand: 'Not_A Brand', version: '24' }, { brand: 'Chromium', version: '131' }, { brand: 'Google Chrome', version: '131' }], fullVersion: '131.0.6778.86' } }), 'Chrome 131.0.6778.86 on Windows 11');
  assert.equal(describeWhere({ userAgent: CHROME_WIN, uaData: { platform: 'Windows', platformVersion: '10.0.0', brands: [{ brand: 'Google Chrome', version: '131' }] } }), 'Chrome 131 on Windows 10');
  assert.equal(describeWhere({ userAgent: CHROME_ANDROID, uaData: { platform: 'Android', platformVersion: '14.0.0', model: 'Pixel 8', brands: [{ brand: 'Google Chrome', version: '131' }] } }), 'Chrome 131 on Android 14, Pixel 8');
  assert.equal(describeWhere({ userAgent: CHROME_ANDROID }), 'Chrome 131 on Android 10');
  assert.equal(describeWhere({ userAgent: SAFARI_IPHONE }), 'Safari 17.5 on iPhone, iOS 17.5');
  assert.equal(describeWhere({ userAgent: ELECTRON, shell: 'store' }), 'Windows app (Chromium 130.0.6723.59) on Windows');
  assert.equal(describeWhere({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0' }), 'Firefox 130.0 on Linux');
  assert.equal(describeWhere({ userAgent: '' }), 'a browser that did not name itself');
});

test('K3 facts come from the saved kit map: the pad list and what the hi-hat pedal sent', () => {
  const kit = { learnVersion: 2, midiMaps: { 'Xkorce Drum': { 36: 'kick', 38: 'snare', 42: 'hihat-closed', 44: 'hihat-pedal', 49: 'crash' } }, hatShared: { 'Xkorce Drum': 42 } };
  assert.equal(kitFacts(kit, { device: 'Xkorce Drum', cc4Seen: true }),
    'Kit: Xkorce Drum. Saved pads: Kick 36, Snare 38, Hi-hat closed 42, Hi-hat open 42 (shared), Crash 49. Hi-hat pedal sent: a note (44) and a position (CC4).');
  assert.match(kitFacts(kit, { device: 'Xkorce Drum', cc4Seen: false }), /Hi-hat pedal sent: a note \(44\); no position \(CC4\) seen in this sitting\.$/);
  const ccOnly = { learnVersion: 2, midiMaps: { K: { 36: 'kick' } }, cc4Only: { K: true } };
  assert.equal(kitFacts(ccOnly, { device: 'K' }), 'Kit: K. Saved pads: Kick 36. Hi-hat pedal sent: a position (CC4) only.');
  assert.match(kitFacts({ learnVersion: 2, midiMaps: { K: { 36: 'kick' } } }, { device: 'K' }), /Hi-hat pedal sent: nothing saved\.$/);
  assert.equal(kitFacts({ learnVersion: 2, midiMaps: { K: { 36: 'kick' } } }, { device: null }), 'Kit: K. Saved pads: Kick 36. Hi-hat pedal sent: nothing saved.', 'one saved kit needs no device named');
  assert.equal(kitFacts({}, { device: 'K' }), 'Kit: K. Saved pads: none (Hit each pad has not been run).');
  assert.equal(kitFacts(null, {}), 'Kit: none connected. Saved pads: none (Hit each pad has not been run).');
});

const SONG = { title: 'Extraordinary', credit: 'Extraordinary by Tom McKenzie, CC BY 4.0', check: { ok: true, kickMs: 6.4, snareMs: 9.1 } };

test('the test-song line carries the credit and the measured chart timing', () => {
  assert.equal(songLine(SONG), '"Extraordinary", from Extraordinary by Tom McKenzie, CC BY 4.0. Chart against the drum stems: kick 6 ms, snare 9 ms off on average.');
  assert.equal(songLine({ ...SONG, check: { ok: false, kickMs: 44, snareMs: 12 } }), '"Extraordinary", from Extraordinary by Tom McKenzie, CC BY 4.0. Chart timing is rough: kick 44 ms, snare 12 ms off on average.');
  assert.equal(songLine({ ...SONG, check: null }), '"Extraordinary", from Extraordinary by Tom McKenzie, CC BY 4.0. Chart timing was not measured.');
  assert.equal(songLine(null), '');
  assert.equal(chartLine(SONG.check), 'Chart against the drum stems: kick 6 ms, snare 9 ms off on average.');
});

function text(over = {}) {
  return buildResultsText({
    commit: 'abc1234', device: 'pc', where: 'Chrome 131 on Windows 11', today: '2026-12-28',
    answers: {
      W8: { result: 'pass', note: 'Started on the downbeat at both speeds', at: '2026-12-28' },
      K3: { result: 'fail', note: '', at: '2026-12-28' },
      'P3:drums': { result: 'pass', note: 'never held', at: '2026-12-27' },
    },
    kit: 'Kit: Xkorce Drum. Saved pads: Kick 36. Hi-hat pedal sent: a note (44) and a position (CC4).',
    song: SONG,
    ...over,
  });
}

test('Copy results: every answered row by its exact name, Pass or Fail, the note, and the facts the record asks for', () => {
  const out = text();
  assert.equal(out, [
    'Band Coach real-use results',
    'Copy tested: preview of main at abc1234',
    'Where: Chrome 131 on Windows 11',
    'Copied: 2026-12-28',
    '',
    'W8 backing track in real Chrome | Pass | Started on the downbeat at both speeds | 2026-12-28',
    'K3 real kit along a backing track | Fail | no note | 2026-12-28',
    '  Kit: Xkorce Drum. Saved pads: Kick 36. Hi-hat pedal sent: a note (44) and a position (CC4).',
    'P3 Wait for me never held on a note you had played | Pass (drums half only; the guitar half is run on the phone) | never held | 2026-12-27',
    '',
    'Test song: "Extraordinary", from Extraordinary by Tom McKenzie, CC BY 4.0. Chart against the drum stems: kick 6 ms, snare 9 ms off on average.',
    'Not answered on this device: P1 drums: which pad next, within five seconds',
  ].join('\n'));
  for (const line of out.split('\n').filter((l) => l.includes(' | '))) assert.ok(REQUIRED.includes(line.split(' | ')[0]), line);
});

test('Copy results on the phone and in the Windows app say which copy and which half', () => {
  const phone = text({ device: 'phone', where: 'Chrome 131 on Android 14, Pixel 8', kit: '', song: null, answers: { G2: { result: 'pass', note: 'ok', at: '2026-12-28' }, P2: { result: 'pass', note: '', at: '2026-12-28' }, 'P3:guitar': { result: 'fail', note: 'held on the open D', at: '2026-12-28' } } });
  assert.match(phone, /^Where: Chrome 131 on Android 14, Pixel 8$/m);
  assert.match(phone, /^P3 Wait for me never held on a note you had played \| Fail \(guitar half only; the drums half is run on the PC\) \| held on the open D \| 2026-12-28$/m);
  assert.doesNotMatch(phone, /Not answered|Test song|Kit:/);
  const win = text({ device: 'windows', windowsApp: true, where: 'Windows app (Chromium 130.0.6723.59) on Windows', kit: '', answers: { muted: { result: 'pass', note: 'drums faint', at: '2026-12-28' }, slow: { result: 'pass', note: '', at: '2026-12-28' } } });
  assert.match(win, /^Copy tested: Windows app test build of main at abc1234$/m);
  assert.match(win, /^Hand check: muted part \| Pass \| drums faint \| 2026-12-28$/m);
  assert.match(win, /^Hand check: backing track and strum-along \| Pass \| no note \| 2026-12-28$/m);
  assert.doesNotMatch(win, /S1/, 'S1 is run elsewhere and is never in his results');
  assert.doesNotMatch(win, /Not answered/);
  assert.match(text({ device: 'windows' }), /^Copy tested: preview of main at abc1234$/m, 'the Windows list opened in a browser is still the preview');
});

test('the rows that use the test song say so without spelling its long name', () => {
  for (const key of ['W8', 'K3', 'P1', 'P3:drums', 'muted']) assert.match(ROWS.find((r) => r.key === key).step, /the test song/, key);
});

test('rows answered on another device kind are still copied, after this device\'s own', () => {
  const out = text({ device: 'windows', where: 'Windows app on Windows', kit: '', answers: { muted: { result: 'pass', note: '', at: '2026-12-28' }, W8: { result: 'pass', note: '', at: '2026-12-28' } } });
  const rows = out.split('\n').filter((l) => l.includes(' | ')).map((l) => l.split(' | ')[0]);
  assert.deepEqual(rows, ['Hand check: muted part', 'W8 backing track in real Chrome']);
});

test('nothing answered yet says so, and a note is kept to one line', () => {
  assert.match(text({ answers: {} }), /\nNothing answered yet\.\n/);
  const out = text({ answers: { W8: { result: 'pass', note: '  two\nlines | piped  ', at: '2026-12-28' } } });
  assert.match(out, /^W8 backing track in real Chrome \| Pass \| two lines \/ piped \| 2026-12-28$/m);
});

test('a saved sheet is read back safely', () => {
  assert.deepEqual(sanitizeSheet(null), { device: null, answers: {}, cc4Seen: {} });
  assert.deepEqual(sanitizeSheet('{"device":"phone","answers":{"G2":{"result":"pass","note":"x","at":"2026-12-28"},"S1":{"result":"pass"},"nope":{"result":"pass"},"P2":{"result":"maybe"}},"cc4Seen":{"K":true,"L":1}}'),
    { device: 'phone', answers: { G2: { result: 'pass', note: 'x', at: '2026-12-28' } }, cc4Seen: { K: true } });
  assert.deepEqual(sanitizeSheet('{"answers":{"W8":{"result":"","note":"early","at":""},"P1":{"result":"","note":""}}}').answers, { W8: { result: '', note: 'early', at: '' } }, 'a note with no answer yet is kept');
  assert.match(text({ answers: { W8: { result: '', note: 'early', at: '' } } }), /\nNothing answered yet\.\n/);
  assert.deepEqual(sanitizeSheet('{broken'), { device: null, answers: {}, cc4Seen: {} });
  assert.equal(sanitizeSheet(JSON.stringify({ answers: { W8: { result: 'fail', note: 'x'.repeat(500), at: 'yesterday' } } })).answers.W8.note.length, 200);
  assert.equal(sanitizeSheet(JSON.stringify({ answers: { W8: { result: 'fail', note: 5, at: 'yesterday' } } })).answers.W8.at, '');
});
