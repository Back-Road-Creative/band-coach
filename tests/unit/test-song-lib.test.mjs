// The Run sheet's test song, on made-up stems (tests/helpers/test-song-stems.mjs): the chart made
// from the drum stems must sit on the recording, and the check must say so with numbers, and say
// so honestly when it does not. The real album is only ever fetched by a build (build/test-song.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWavMono, resampleMono, stemOnsets, stemGroup, buildChart, measureChart, makeTestSong, manifestProblem, GENERATOR, CREDIT, SONG_ID, AUDIO_FILE, OUT_RATE } from '../../build/test-song-lib.mjs';
import { testSongStems, wavStereo16 } from '../helpers/test-song-stems.mjs';
import { alignChartToRecording, tickToRecordingSec } from '../../src/song/backing-align.js';

const made = testSongStems();
const nearest = (xs, t) => Math.min(...xs.map((x) => Math.abs(x - t)));
let built;
const song = async () => (built ||= await makeTestSong(made.stems, { source: { folder: 'made up' } }));

test('a stem is read back as mono whatever its bit depth', () => {
  const s = made.stems[1];
  const back = readWavMono(wavStereo16(s.mono, s.sampleRate));
  assert.equal(back.sampleRate, 44100);
  assert.equal(back.mono.length, s.mono.length);
  let worst = 0;
  for (let i = 0; i < s.mono.length; i += 97) worst = Math.max(worst, Math.abs(back.mono[i] - s.mono[i]));
  assert.ok(worst < 1e-4 + 1 / 32767, 'worst sample error ' + worst);
  const b24 = Buffer.alloc(44 + 6); wavStereo16(new Float32Array(1), 48000).copy(b24, 0, 0, 44);
  b24.writeUInt16LE(1, 22); b24.writeUInt16LE(24, 34); b24.writeUInt32LE(6, 40); b24.writeIntLE(4194304, 44, 3); b24.writeIntLE(-8388608, 47, 3);
  assert.deepEqual(Array.from(readWavMono(b24).mono), [0.5, -1]);
  assert.throws(() => readWavMono(Buffer.from('not a wav file at all')), /not a WAV/);
});

test('resampling keeps a hit where it was', () => {
  const x = new Float32Array(44100); x[22050] = 1;
  const y = resampleMono(x, 44100, 32000);
  assert.equal(y.length, 32000);
  let at = 0; for (let i = 0; i < y.length; i++) if (Math.abs(y[i]) > Math.abs(y[at])) at = i;
  assert.ok(Math.abs(at / 32000 - 0.5) < 1 / 32000, 'the click is at ' + at / 32000 + ' s');
});

test('stems are told apart by name, as the album names them', () => {
  assert.deepEqual(['drums_kick.wav', 'drums_snare_2.wav', 'drums_overheads.wav', 'drums_toms.wav', 'drums_hihat.wav', 'bass_lo.wav', 'vox_lead.wav', 'keys_synth_hi.wav', 'x/Drums.wav'].map(stemGroup),
    ['kick', 'snare', 'overheads', 'toms', 'hats', null, null, null, 'drums']);
});

test('every kick and snare in a stem is found within 10 ms, and the quiet bleed is not', () => {
  for (const [piece, stem] of [['kick', made.stems[1]], ['snare', made.stems[3]]]) {
    const found = stemOnsets(stem.mono, stem.sampleRate);
    assert.equal(found.length, made.truth[piece].length, piece + ' hits found');
    for (const t of made.truth[piece]) assert.ok(nearest(found, t) < 0.01, piece + ' at ' + t.toFixed(3) + ' is ' + (nearest(found, t) * 1000).toFixed(1) + ' ms from the nearest onset');
  }
  assert.deepEqual(stemOnsets(new Float32Array(44100), 44100), [], 'silence has no hits');
});

test('the chart sits on the recording: mean under 30 ms on kick and snare, measured through the app\'s own line-up', async () => {
  const r = await song();
  assert.equal(r.ok, true, r.reason);
  const c = r.manifest.check;
  assert.equal(c.ok, true, JSON.stringify(c));
  for (const k of ['kickMs', 'snareMs', 'kickBusMs', 'snareBusMs']) assert.ok(c[k] < 30, k + ' = ' + c[k]);
  assert.ok(c.coverage >= 95, 'coverage ' + c.coverage);
  assert.equal(c.kickNotes > 40 && c.snareNotes > 30 && c.hatNotes > 100, true, JSON.stringify(c));
  // And against the times the stems were made from, which the code under test never saw.
  const m = r.manifest, a = alignChartToRecording({ song: m.song, ...m.alignment });
  assert.equal(a.ok, true);
  for (const [piece, key] of [['kick', 'kick'], ['snare', 'snare']]) {
    const gaps = m.song.parts[0].notes.filter((n) => n.piece === piece).map((n) => nearest(made.truth[key], tickToRecordingSec(a, n.start)) * 1000);
    const avg = gaps.reduce((x, y) => x + y, 0) / gaps.length;
    assert.ok(avg < 30, piece + ' notes are ' + avg.toFixed(1) + ' ms from the true hits on average');
  }
});

test('the manifest carries the credit, the recording\'s size and checksums, the chart and the beats', async () => {
  const { manifest: m, audio } = await song();
  assert.equal(m.generator, GENERATOR);
  assert.equal(m.credit, 'Extraordinary by Tom McKenzie, CC BY 4.0');
  assert.equal(m.credit, CREDIT);
  assert.equal(m.song.id, SONG_ID);
  assert.equal(m.song.title, 'Test song: Extraordinary by Tom McKenzie, CC BY 4.0', 'the credit shows wherever the song is listed');
  assert.equal(m.song.licence, 'CC BY 4.0');
  assert.match(m.song.source, /Extraordinary by Tom McKenzie, CC BY 4\.0/);
  assert.deepEqual({ file: m.audio.file, type: m.audio.type, bytes: m.audio.bytes }, { file: AUDIO_FILE, type: 'audio/wav', bytes: audio.byteLength });
  assert.match(m.audio.sha256, /^[0-9a-f]{64}$/);
  assert.ok(Math.abs(m.audio.durationSec - (audio.byteLength - 44) / 2 / OUT_RATE) < 0.001);
  assert.equal(m.song.parts[0].role, 'percussion');
  assert.ok(m.song.parts[0].notes.every((n) => ['kick', 'snare', 'hihat-closed'].includes(n.piece) && n.start % 120 === 0));
  assert.equal(m.alignment.downbeats.length, 1);
  assert.equal(manifestProblem(m), null);
  assert.equal(manifestProblem(JSON.parse(JSON.stringify(m))), null, 'it survives being written and read');
});

test('the same stems give the same bytes', async () => {
  const again = await makeTestSong(testSongStems().stems, { source: { folder: 'made up' } });
  assert.equal(again.manifest.audio.sha256, (await song()).manifest.audio.sha256);
  assert.deepEqual(again.manifest.song, (await song()).manifest.song);
});

test('a chart that does not sit on the recording is reported as rough, not passed', () => {
  // Triplet kicks cannot sit on sixteenths: a third of a beat is 50 ms from the nearest one at this tempo.
  const beats = made.beatTimes, at = (b) => beats[Math.floor(b)] + (b % 1) * (beats[Math.floor(b) + 1] - beats[Math.floor(b)]);
  const kick = [], snare = [];
  for (let b = 0; b + 4 < beats.length - 1; b++) { kick.push(at(b + 1 / 3), at(b + 2 / 3)); if (b % 2) snare.push(at(b)); }
  const chart = buildChart({ beats, downbeats: [beats[0]], onsets: { kick, snare } });
  assert.equal(chart.ok, true, chart.reason);
  const c = measureChart({ song: chart.song, beats, bar1Sec: chart.bar1Sec, onsets: { kick, snare }, busOnsets: [...kick, ...snare].sort((x, y) => x - y) });
  assert.ok(c.kickMs > 30, 'kick ' + c.kickMs);
  assert.ok(c.snareMs < 1, 'snare ' + c.snareMs);
  assert.equal(c.ok, false);
});

test('at a fast tempo, hits scattered between the sixteenths do not pass by being near one', () => {
  // At 180 beats a minute a sixteenth is 83 ms, so a hit placed anywhere is about 21 ms from one: under 30 ms by chance alone.
  const beats = Array.from({ length: 130 }, (_, i) => 1 + i / 3);
  let x = 5; const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  const scatter = (off) => beats.slice(0, -5).map((t) => t + off + rnd() / 6);
  const kick = scatter(0), snare = scatter(0.16);
  const chart = buildChart({ beats, downbeats: [1], onsets: { kick, snare } });
  const c = measureChart({ song: chart.song, beats, bar1Sec: chart.bar1Sec, onsets: { kick, snare }, busOnsets: [...kick, ...snare].sort((a, b) => a - b) });
  assert.ok(c.kickMs < 30 && c.snareMs < 30, JSON.stringify(c));
  assert.equal(c.chanceMs, 20.8);
  assert.equal(c.ok, false, 'no better than chance is not lined up');
});

test('bar 1 is put where the snare is on 2 and 4, whatever the beat tracker guessed', async () => {
  const beats = made.beatTimes;
  const kick = [], snare = [];
  for (let b = 0; b + 4 < beats.length; b++) { if (b % 4 === 0 || b % 4 === 2) kick.push(beats[b]); else snare.push(beats[b]); }
  for (const guess of [0, 1, 2, 3]) {
    const chart = buildChart({ beats, downbeats: [beats[guess]], onsets: { kick, snare } });
    const first = chart.song.parts[0].notes[0];
    assert.equal(first.piece + '@' + first.start, 'kick@0', 'beat tracker said beat ' + guess);
  }
  const m = (await song()).manifest, a = alignChartToRecording({ song: m.song, ...m.alignment });
  assert.ok(Math.abs(a.offsetSec - made.beatTimes[0]) < 0.03, 'bar 1 of the made-up song starts on its first kick, at ' + a.offsetSec);
});

test('refusals name the reason', async () => {
  assert.match((await makeTestSong([made.stems[0]])).reason, /no kick stem or no snare stem/);
  assert.match((await makeTestSong([])).reason, /no stems/);
  assert.match(buildChart({ beats: [0, 1, 2], onsets: { kick: [1] } }).reason, /no steady beat/);
  assert.match(buildChart({ beats: made.beatTimes, onsets: { kick: [made.beatTimes[2]] } }).reason, /too few drum hits/);
  assert.match(manifestProblem({ generator: GENERATOR - 1 }), /generator/);
  assert.match(manifestProblem(null), /not an object/);
  assert.match(manifestProblem({ ...(await song()).manifest, credit: 'x' }), /credit/);
});

// Measured on the real album (2026-12-28): the second snare stem has a burst about 150 ms after 22
// of the hits, about 20 dB down, that the first stem does not have. The chart had 22 snare notes
// nobody played, and the timing check failed on them.
test('a drum with two mics: what only one of them hears is not a note', async () => {
  const top = made.stems.find((s) => s.name === 'drums_snare.wav');
  const under = Float32Array.from(top.mono, (x) => -0.6 * x);
  let seed = 3;
  const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed / 0x7fffffff) * 2 - 1; };
  made.truth.snare.forEach((t, k) => { if (k % 3) return; const s = Math.round((t + 0.15) * top.sampleRate); for (let i = 0; i < 0.05 * top.sampleRate; i++) under[s + i] += 0.12 * noise() * Math.exp(-i / top.sampleRate * 50); });
  const r = await makeTestSong([...made.stems, { name: 'drums_snare_2.wav', mono: under, sampleRate: top.sampleRate }]);
  assert.equal(r.ok, true, r.reason);
  const clean = (await song()).manifest;
  const snares = (m) => m.song.parts[0].notes.filter((n) => n.piece === 'snare').map((n) => n.start);
  assert.deepEqual(snares(r.manifest), snares(clean), 'the same snare notes as from the one mic');
  assert.equal(r.manifest.check.ok, true, JSON.stringify(r.manifest.check));
});
