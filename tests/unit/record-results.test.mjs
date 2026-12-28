// build/record-results.mjs writes the Run sheet's copied results into the newest
// "## Candidate:" section of docs/release-acceptance-record.md, in the row format
// build/check-acceptance-record.mjs reads. The text is what the Run sheet's Copy
// results button gives (src/core/run-sheet.js buildResultsText): a four-line head,
// then one line per answered row, "name | Pass or Fail | note | date".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseResults, mergeResults, applyResults } from '../../build/record-results.mjs';
import { ROWS, buildResultsText, describeWhere, kitFacts, rowsFor } from '../../src/core/run-sheet.js';
import { checkRecord } from '../../build/check-acceptance-record.mjs';

const REQUIRED = JSON.parse(readFileSync(new URL('../../docs/required-real-use-rows.json', import.meta.url), 'utf8')).rows;
const P3 = 'P3 Wait for me never held on a note you had played';
const SHA = '1874d63f13d5c4777aaee7e872cf126460644b7c';

const PC = `Band Coach real-use results
Copy tested: preview of main at 1874d63
Where: Chrome 131 on Windows 11
Copied: 2026-12-29

W8 backing track in real Chrome | Pass | Started on the downbeat, stayed with the clicks | 2026-12-29
K3 real kit along a backing track | Pass | In-time hits in time, the late bar late | 2026-12-29
  Kit: Xkorce. Saved pads: Kick 36, Snare 38. Hi-hat pedal sent: a note (44).
P1 drums: which pad next, within five seconds | Pass | no note | 2026-12-29
${P3} | Pass (drums half only; the guitar half is run on the phone) | never held | 2026-12-29

Test song: "Extraordinary (test song)", from Somebody. Chart timing was not measured.
Not answered on this device: nothing
`;
const PHONE = `Band Coach real-use results
Copy tested: preview of main at 1874d63
Where: Chrome 131 on Android 15, Pixel 8
Copied: 2026-12-30

G2 real guitar strum-along | Pass | Passed on headphones, refused on the speaker | 2026-12-30
P2 guitar: which string and fret next, within five seconds | Fail | The open strings were hard to see / too small | 2026-12-30
${P3} | Pass (guitar half only; the drums half is run on the PC) | fine | 2026-12-30
`;
const WINDOWS = `Band Coach real-use results
Copy tested: Windows app test build of main at 1874d63
Where: Windows app (Chromium 130) on Windows 11
Copied: 2026-12-30

Hand check: muted part | Pass | Drums gone, rest sounds like the song | 2026-12-30
Hand check: backing track and strum-along | Pass | Clean | 2026-12-30
`;

const record = (rows) => `# Release acceptance record

## Candidate: \`0000000\` an older one

| Field | Value |
|---|---|
| W8 backing track in real Chrome | Pass. Older. |

## Candidate: \`1874d63\` for v9.9.9

| Field | Value |
|---|---|
| Commit | \`1874d63\` |
${rows}
| Reviewer / date | _unsigned_ |

## D2 / E9 evidence ledger

| Dimension | Automated | Human on device |
|---|---|---|
`;
const openRows = REQUIRED.map((r) => `| ${r} | **open**: not run yet. |`).join('\n');

test('parses the head and every answered row, with the kit line under K3', () => {
  const r = parseResults(PC);
  assert.equal(r.copy, 'preview of main at 1874d63');
  assert.equal(r.where, 'Chrome 131 on Windows 11');
  assert.equal(r.rows.length, 4);
  assert.deepEqual(r.rows[0], { name: 'W8 backing track in real Chrome', result: 'Pass', half: null, note: 'Started on the downbeat, stayed with the clicks', at: '2026-12-29', extra: [] });
  assert.deepEqual(r.rows[1].extra, ['Kit: Xkorce. Saved pads: Kick 36, Snare 38. Hi-hat pedal sent: a note (44).']);
  assert.equal(r.rows[3].name, P3);
  assert.equal(r.rows[3].half, 'drums');
});

test('text that is not the Run sheet\'s is refused, and so is a row name the release does not require', () => {
  assert.throws(() => parseResults('hello'), /Band Coach real-use results/);
  assert.throws(() => parseResults(PC.replace('W8 backing track in real Chrome', 'W9 something else')), /W9 something else.*not a required row/s);
  assert.throws(() => parseResults(PC.replace('| Pass | Started', '| Maybe | Started')), /Pass or Fail/);
});

test('a row is written as "Pass. note. Copy, where, date." and K3 carries its kit line', () => {
  const out = applyResults(record(openRows), mergeResults([parseResults(PC)]));
  assert.match(out.text, /\| W8 backing track in real Chrome \| Pass\. Started on the downbeat, stayed with the clicks\. Preview of main at 1874d63, Chrome 131 on Windows 11, 2026-12-29\. \|/);
  assert.match(out.text, /\| K3 real kit along a backing track \| Pass\. In-time hits in time, the late bar late\. Kit: Xkorce\. Saved pads: Kick 36, Snare 38\. Hi-hat pedal sent: a note \(44\)\. Preview of main at 1874d63, Chrome 131 on Windows 11, 2026-12-29\. \|/);
  assert.match(out.text, /\| P1 drums: which pad next, within five seconds \| Pass\. Preview of main/, '"no note" adds nothing');
  // Only the newest candidate is touched.
  assert.match(out.text, /\| W8 backing track in real Chrome \| Pass\. Older\. \|/);
  assert.deepEqual(out.written.sort(), ['K3 real kit along a backing track', 'P1 drums: which pad next, within five seconds', P3, 'W8 backing track in real Chrome'].sort());
});

test('P3 needs both halves: one half leaves the row open and says which half is in', () => {
  const one = applyResults(record(openRows), mergeResults([parseResults(PC)]));
  const line = one.text.split('\n').filter((l) => l.startsWith('| ' + P3)).pop();
  assert.match(line, /\*\*open\*\*: the guitar half has not been run\. Drums half: Pass\. never held\. Preview of main at 1874d63, Chrome 131 on Windows 11, 2026-12-29\./);
  assert.ok(one.open.includes(P3));
  const both = applyResults(record(openRows), mergeResults([parseResults(PC), parseResults(PHONE)]));
  const done = both.text.split('\n').filter((l) => l.startsWith('| ' + P3)).pop();
  assert.match(done, /^\| P3 Wait for me never held on a note you had played \| Pass\. Drums half: never held\. Preview of main at 1874d63, Chrome 131 on Windows 11, 2026-12-29\. Guitar half: fine\. Preview of main at 1874d63, Chrome 131 on Android 15, Pixel 8, 2026-12-30\. \|$/);
});

test('a Fail is written as Fail, and a failed half fails P3', () => {
  const out = applyResults(record(openRows), mergeResults([parseResults(PHONE)]));
  assert.match(out.text, /\| P2 guitar: which string and fret next, within five seconds \| Fail\. The open strings were hard to see \/ too small\. /);
  const m = mergeResults([parseResults(PC), parseResults(PHONE.replace(`${P3} | Pass (guitar`, `${P3} | Fail (guitar`))]);
  assert.match(applyResults(record(openRows), m).text, /\| P3 [^|]+\| Fail\. Drums half: never held\./);
});

test('with every row in, the record passes the release check; before that it fails on exactly the rows left', () => {
  const s1 = { name: 'S1: packaged app separates a real song on a Windows machine', value: 'Pass. store-package run 1, kept track 5.1 dB closer to the true drumless mix.' };
  const some = applyResults(record(openRows), mergeResults([parseResults(PC), parseResults(PHONE)]));
  const left = checkRecord(some.text, SHA, { required: REQUIRED }).problems.join('\n');
  for (const name of ['Hand check: muted part', 'Hand check: backing track and strum-along', 'S1: packaged app separates a real song on a Windows machine']) assert.match(left, new RegExp(name));
  assert.doesNotMatch(left, /W8 backing track/);
  assert.deepEqual(some.open.sort(), ['Hand check: backing track and strum-along', 'Hand check: muted part', 'S1: packaged app separates a real song on a Windows machine'].sort());
  const all = applyResults(record(openRows), mergeResults([parseResults(PC), parseResults(PHONE), parseResults(WINDOWS)], [s1]));
  assert.deepEqual(checkRecord(all.text, SHA, { required: REQUIRED }), { ok: true, problems: [] });
  assert.deepEqual(all.open, []);
});

test('a row the section does not have yet is added before the Reviewer line; a second sitting replaces the first', () => {
  const out = applyResults(record(''), mergeResults([parseResults(WINDOWS)]));
  const lines = out.text.split('\n');
  const at = lines.findIndex((l) => l.startsWith('| Hand check: muted part |'));
  assert.ok(at > 0 && at < lines.findIndex((l, i) => i > at && l.startsWith('| Reviewer / date |')));
  const again = applyResults(out.text, mergeResults([parseResults(WINDOWS.replace('Drums gone, rest sounds like the song', 'Second try'))]));
  const rows = again.text.split('\n').filter((l) => l.startsWith('| Hand check: muted part |'));
  assert.equal(rows.length, 1);
  assert.match(rows[0], /Second try/);
});

test('a pipe or a line break in a note cannot break the table', () => {
  const out = applyResults(record(openRows), mergeResults([parseResults(WINDOWS)], [{ name: 'S1: packaged app separates a real song on a Windows machine', value: 'Pass. a | b\nc' }]));
  assert.match(out.text, /\| S1: packaged app separates a real song on a Windows machine \| Pass\. a \/ b c \|/);
});

test('results for another commit than the candidate are refused', () => {
  assert.throws(() => applyResults(record(openRows), mergeResults([parseResults(PC.replace('at 1874d63', 'at abcdef1'))])), /abcdef1.*not the candidate/s);
});

// The same, on the Run sheet's own words: every text here comes from buildResultsText, so a change
// to what Copy results copies fails here and not on the day the record is written.
const copied = (device, answers, { windowsApp = false, commit = '1874d63' } = {}) => buildResultsText({
  commit, device, windowsApp, today: '2026-12-29', answers,
  where: describeWhere({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36', shell: windowsApp ? 'store' : undefined }),
  kit: kitFacts({ midiMaps: { Xkorce: { 36: 'kick', 38: 'snare' } } }, { device: 'Xkorce' }),
  song: { title: 'Extraordinary', credit: 'Extraordinary by Tom McKenzie, CC BY 4.0' },
});
const answersFor = (device, over = {}) => Object.fromEntries(rowsFor(device).filter((r) => !r.auto)
  .map((r) => [r.key, { result: 'pass', note: 'fine', at: '2026-12-29', ...over[r.key] }]));

test('the Run sheet\'s real copied text, all three devices plus S1, closes every required row', () => {
  const texts = [
    copied('pc', answersFor('pc', { W8: { note: 'a | b\nsecond line' }, P1: { note: '' } })),
    copied('phone', answersFor('phone')),
    copied('windows', answersFor('windows'), { windowsApp: true }),
  ];
  const s1 = { name: ROWS.find((r) => r.auto).name, value: 'Pass. run 1.' };
  const out = applyResults(record(openRows), mergeResults(texts.map((t) => parseResults(t)), [s1]));
  assert.deepEqual(out.open, []);
  assert.deepEqual(checkRecord(out.text, SHA, { required: REQUIRED }), { ok: true, problems: [] });
  assert.match(out.text, /\| W8 [^|]+\| Pass\. a \/ b second line\. Preview of main at 1874d63, Chrome 131 on Windows, 2026-12-29\. \|/);
  assert.match(out.text, /\| K3 [^|]+\| Pass\. fine\. Kit: Xkorce\. Saved pads: Kick 36, Snare 38\. Hi-hat pedal sent: nothing saved\. /);
  assert.match(out.text, /\| P1 [^|]+\| Pass\. Preview of main/);
  assert.match(out.text, /\| Hand check: muted part \| Pass\. fine\. Windows app test build of main at 1874d63, Windows app \(Chromium 131[^|]*\) on Windows, 2026-12-29\. \|/);
});

test('real copied text with nothing answered, or one half of P3, or both halves on one device', () => {
  assert.deepEqual(parseResults(copied('pc', {})).rows, []);
  const pc = answersFor('pc');
  assert.ok(applyResults(record(openRows), mergeResults([parseResults(copied('pc', pc))])).open.includes(P3));
  const both = applyResults(record(openRows), mergeResults([parseResults(copied('pc', { ...pc, 'P3:guitar': { result: 'fail', note: 'held', at: '2026-12-29' } }))]));
  assert.ok(!both.open.includes(P3));
  assert.match(both.text, /\| P3 [^|]+\| Fail\. Drums half: fine\./);
});
