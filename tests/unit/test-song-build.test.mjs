// build/test-song.mjs: where the Run sheet's test song comes from, and that a build never fails
// or publishes a half-made song because of it. No test reaches the network: the stems are made up
// (tests/helpers/test-song-stems.mjs) and the published copy is a stub.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { addTestSong, fromPublished, pinProblem, collectStems, withDeadline, PIN, PUBLISHED_URL } from '../../build/test-song.mjs';
import { manifestProblem, AUDIO_FILE } from '../../build/test-song-lib.mjs';
import { writeTestSongStems } from '../helpers/test-song-stems.mjs';

const dirs = [];
const tmp = (p) => { const d = mkdtempSync(join(tmpdir(), p)); dirs.push(d); return d; };
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const quiet = () => {};
let stemsDir, made;
async function standIn() {
  if (made) return made;
  stemsDir = tmp('bc-stems-'); writeTestSongStems(stemsDir);
  const outDir = join(tmp('bc-song-'), 'test-song');
  const r = await addTestSong({ outDir, env: { BAND_COACH_TEST_SONG_STEMS: stemsDir }, log: quiet });
  return (made = { outDir, r });
}

test('the pin names the album, the song and its stems', () => {
  assert.equal(PIN.folder, 'stems_mixed/01 Extraordinary');
  assert.equal(PIN.record, 'https://zenodo.org/records/19683001');
  assert.match(PIN.url, /^https:\/\/zenodo\.org\/api\/records\/19683001\/files\/stems_mixed\.zip\/content$/);
  assert.equal(PIN.stems.length, 24);
  assert.ok(['drums_kick.wav', 'drums_snare.wav', 'drums_overheads.wav'].every((s) => PIN.stems.includes(s)));
  assert.equal(PUBLISHED_URL, 'https://back-road-creative.github.io/band-coach/preview/test-song/');
});

test('a fetched song that is not the pinned one is refused, with the reason', () => {
  const pin = { ...PIN, zipBytes: 100, stemCrc32: { 'bass.wav': 7 }, audioSha256: 'aa' };
  assert.equal(pinProblem(pin, { folder: PIN.folder, stems: PIN.stems, seconds: 114.25, zipBytes: 100, stemCrc32: { 'bass.wav': 7 }, audioSha256: 'aa' }), null);
  assert.match(pinProblem(pin, { folder: 'stems_mixed/03 Karma' }), /not stems_mixed\/01 Extraordinary/);
  assert.match(pinProblem(pin, { stems: PIN.stems.slice(1) }), /not the pinned ones/);
  assert.match(pinProblem(pin, { seconds: 120 }), /120\.0 s long, not the pinned 114\.2 s/);
  assert.match(pinProblem(pin, { zipBytes: 101 }), /101 bytes, not the pinned 100/);
  assert.match(pinProblem(pin, { stemCrc32: { 'bass.wav': 8 } }), /bass\.wav has CRC-32 8/);
  assert.match(pinProblem(pin, { audioSha256: 'bb' }), /SHA-256 bb, not the pinned aa/);
  const unrecorded = { ...PIN, zipBytes: null, stemCrc32: null, audioSha256: null };
  assert.equal(pinProblem(unrecorded, { zipBytes: 5, audioSha256: 'x' }), null, 'a pin not recorded yet refuses nothing');
  // The real ones, recorded from the first real fetch (2026-12-28).
  assert.equal(PIN.zipBytes, 4959457891);
  assert.deepEqual(Object.keys(PIN.stemCrc32).sort(), [...PIN.stems].sort());
  assert.match(PIN.audioSha256, /^[0-9a-f]{64}$/);
});

test('from a folder of stems it writes the recording and song.json, and nothing else', async () => {
  const { outDir, r } = await standIn();
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(readdirSync(outDir).sort(), [AUDIO_FILE, 'song.json']);
  const m = JSON.parse(readFileSync(join(outDir, 'song.json'), 'utf8')), audio = readFileSync(join(outDir, AUDIO_FILE));
  assert.equal(manifestProblem(m), null);
  assert.equal(audio.length, m.audio.bytes);
  assert.equal(createHash('sha256').update(audio).digest('hex'), m.audio.sha256);
  assert.equal(m.check.ok, true, JSON.stringify(m.check));
  assert.equal(m.source.standIn, true, 'a stand-in says it is one');
});

test('the published copy is reused only when it is whole and this generator made it', async () => {
  const { outDir } = await standIn();
  const files = { 'song.json': readFileSync(join(outDir, 'song.json')), [AUDIO_FILE]: readFileSync(join(outDir, AUDIO_FILE)) };
  const pin = { ...PIN, folder: stemsDir, audioSha256: null }; // made-up stems, so not the real recording
  const calls = [];
  const get = (over = {}) => async (url) => { calls.push(url); const name = url.slice('https://x/'.length), f = name in over ? over[name] : files[name]; if (!f) throw new Error('curl exit 22'); return f; };
  const ok = await fromPublished('https://x/', { pin, get: get() });
  assert.equal(ok.ok, true, ok.reason);
  assert.deepEqual(calls, ['https://x/song.json', 'https://x/' + AUDIO_FILE]);
  assert.match((await fromPublished('https://x/', { pin, get: get({ 'song.json': null }) })).reason, /no published copy to reuse/);
  assert.match((await fromPublished('https://x/', { pin, get: get({ [AUDIO_FILE]: files[AUDIO_FILE].subarray(0, 5000) }) })).reason, /does not match its song\.json/);
  const old = Buffer.from(JSON.stringify({ ...JSON.parse(files['song.json']), generator: 0 }));
  assert.match((await fromPublished('https://x/', { pin, get: get({ 'song.json': old }) })).reason, /not reused: made by generator 0/);
  assert.match((await fromPublished('https://x/', { pin: PIN, get: get() })).reason, /not reused: the song folder is/);
  assert.match((await fromPublished('https://x/', { pin: { ...pin, audioSha256: 'ff' }, get: get() })).reason, /not the pinned ff/);
});

test('a song that cannot be made leaves no folder behind and says why, without throwing', async () => {
  const outDir = join(tmp('bc-song-off-'), 'test-song');
  assert.deepEqual(await addTestSong({ outDir, env: { BAND_COACH_TEST_SONG: 'off' }, log: quiet }), { ok: false, reason: 'switched off (BAND_COACH_TEST_SONG=off)' });
  const empty = tmp('bc-stems-empty-');
  const r = await addTestSong({ outDir, env: { BAND_COACH_TEST_SONG_STEMS: empty }, log: quiet });
  assert.equal(r.ok, false);
  assert.match(r.reason, /no stems/);
  assert.equal(existsSync(outDir), false);
  const gone = await addTestSong({ outDir, env: { BAND_COACH_TEST_SONG_STEMS: join(empty, 'missing') }, log: quiet });
  assert.match(gone.reason, /ENOENT/);
});

test('stems that are not drums are summed as they arrive, so a 24-stem song is never held whole', () => {
  const c = collectStems();
  const wav = (v) => ({ mono: Float32Array.from([v, v]), sampleRate: 44100 });
  c.add('vox_lead.wav', wav(0.1)); c.add('drums_kick.wav', wav(0.5)); c.add('bass.wav', { mono: Float32Array.from([0.2, 0.2, 0.2]), sampleRate: 44100 }); c.add('drums_snare.wav', wav(0.3));
  const out = c.done();
  assert.deepEqual(out.stems.map((s) => s.name), ['drums_kick.wav', 'drums_snare.wav', 'everything else']);
  assert.deepEqual(Array.from(out.stems[2].mono).map((x) => Math.round(x * 10) / 10), [0.3, 0.3, 0.2]);
  assert.deepEqual(out.names, ['bass.wav', 'drums_kick.wav', 'drums_snare.wav', 'vox_lead.wav']);
  assert.ok(Math.abs(out.seconds - 3 / 44100) < 1e-9);
});

test('a fetch that outlasts its deadline is stopped and reported, not waited for', async () => {
  let stopped = 0;
  const slow = new Promise(() => {});
  await assert.rejects(withDeadline(slow, 20, () => { stopped++; }), /took longer than 0\.02 s/);
  assert.equal(stopped, 1);
  assert.equal(await withDeadline(Promise.resolve(7), 1000, () => { stopped++; }), 7);
  assert.equal(stopped, 1);
});
