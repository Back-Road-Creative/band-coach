// Gap 2: a chart (MIDI / Guitar Pro / MusicXML song) is lined up with a real recording by
// mapping every chart beat onto the recording's own beat track, so a band that speeds up or
// slows down stays in time to the last bar (one flat offset could not).
import test from 'node:test';
import assert from 'node:assert/strict';
import { alignChartToRecording, tickToRecordingSec, alignedSong } from '../../src/song/backing-align.js';
import { createSongClock } from '../../src/song/clock.js';

const PPQ = 480;
function chart({ bars = 8, bpm = 100, num = 4, den = 4 } = {}) {
  const barTicks = num * (4 / den) * PPQ;
  const notes = [];
  for (let b = 0; b < bars; b++) notes.push({ start: b * barTicks, dur: PPQ, midi: 36, piece: 'kick' });
  return { schema: 'song/1', id: 'c', title: 'Chart', composer: null, licence: null, source: null, key: null,
    metre: { num, den }, bpm, ticksPerQuarter: PPQ, parts: [{ id: 'kit', name: 'Drum kit', role: 'percussion', notes }], chords: [] };
}
const steady = (start, step, n) => Array.from({ length: n }, (_, i) => start + i * step);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' expected ' + b + ' got ' + a);

test('steady recording: chart tick 0 lands on the first downbeat and every bar line on its beat', () => {
  const beats = steady(1.2, 0.5, 60);
  const a = alignChartToRecording({ song: chart(), beats, downbeats: [1.2] });
  assert.equal(a.ok, true);
  near(a.offsetSec, 1.2, 1e-9);
  for (let bar = 0; bar <= 8; bar++) near(tickToRecordingSec(a, bar * 4 * PPQ), 1.2 + bar * 2, 1e-6, 'bar ' + bar);
  assert.deepEqual(a.lowBars, []);
});

test('a recording that speeds up and slows down keeps every bar line within 1 ms', () => {
  const beats = [1.0];
  for (let i = 1; i < 40; i++) beats.push(beats[i - 1] + 0.5 - 0.004 * Math.sin(i / 3));
  const a = alignChartToRecording({ song: chart(), beats, downbeats: [1.0] });
  assert.equal(a.ok, true);
  for (let bar = 0; bar <= 8; bar++) near(tickToRecordingSec(a, bar * 4 * PPQ), beats[bar * 4], 0.001, 'bar ' + bar);
});

test('the song clock built from the aligned song follows the recording', () => {
  const beats = [];
  let t = 0.8;
  for (let i = 0; i < 40; i++) { beats.push(t); t += i < 16 ? 0.5 : 0.45; }
  const a = alignChartToRecording({ song: chart(), beats, downbeats: [0.8] });
  const clock = createSongClock(alignedSong(chart(), a));
  near(a.offsetSec + clock.sec(0, 6 * 4 * PPQ), beats[24], 1e-6);
});

test('a recording tracked at double time is read every second beat', () => {
  const beats = steady(0.5, 0.25, 80);
  const a = alignChartToRecording({ song: chart({ bpm: 120 }), beats, downbeats: [0.5] });
  assert.equal(a.ok, true);
  assert.equal(a.recordingBeatsPerChartBeat, 2);
  near(tickToRecordingSec(a, 4 * PPQ), 0.5 + 2, 1e-6);
});

test('a recording tracked at half time has its beats split', () => {
  const beats = steady(0.5, 1.0, 20);
  const a = alignChartToRecording({ song: chart({ bpm: 120 }), beats, downbeats: [0.5] });
  assert.equal(a.ok, true);
  assert.equal(a.recordingBeatsPerChartBeat, 0.5);
  near(tickToRecordingSec(a, 2 * PPQ), 1.5, 1e-6);
});

test('a recording shorter than the chart is refused in plain words', () => {
  const a = alignChartToRecording({ song: chart({ bars: 8 }), beats: steady(0, 0.5, 12), downbeats: [0] });
  assert.equal(a.ok, false);
  assert.match(a.reason, /recording ends before the chart/i);
});

test('too few beats to follow is refused in plain words', () => {
  const a = alignChartToRecording({ song: chart(), beats: [1, 1.5], downbeats: [] });
  assert.equal(a.ok, false);
  assert.match(a.reason, /could not find a steady beat/i);
});

test('an anchor moves where a bar lands', () => {
  const beats = steady(0, 0.5, 60);
  const a = alignChartToRecording({ song: chart(), beats, downbeats: [0], anchors: [{ bar: 0, sec: 2.0 }] });
  near(a.offsetSec, 2.0, 1e-9);
  near(tickToRecordingSec(a, 4 * PPQ), 4.0, 1e-6);
});

test('two anchors with a missing beat between them still land both anchors and flag the bars between', () => {
  const beats = steady(0, 0.5, 60).filter((_, i) => i !== 6);
  const a = alignChartToRecording({ song: chart(), beats, downbeats: [0], anchors: [{ bar: 0, sec: 0 }, { bar: 4, sec: 8 }] });
  assert.equal(a.ok, true);
  near(tickToRecordingSec(a, 4 * 4 * PPQ), 8, 1e-6);
  assert.ok(a.lowBars.includes(1), 'bar 2 (index 1) holds the gap: ' + JSON.stringify(a.lowBars));
});

test('an uneven beat flags its bar as low confidence', () => {
  const beats = steady(0, 0.5, 60);
  beats[9] += 0.2;
  const a = alignChartToRecording({ song: chart(), beats, downbeats: [0] });
  assert.equal(a.ok, true);
  assert.ok(a.lowBars.includes(2), JSON.stringify(a.lowBars));
  assert.ok(!a.lowBars.includes(5));
});

test('the aligned song validates as a song (tempo map positive and tick-sorted)', async () => {
  const { validateSong } = await import('../../src/song/model.js');
  const beats = [];
  let t = 0;
  for (let i = 0; i < 40; i++) { beats.push(t); t += 0.5 + (i % 5) * 0.01; }
  const a = alignChartToRecording({ song: chart(), beats, downbeats: [0] });
  const s = alignedSong(chart(), a);
  assert.deepEqual(validateSong(s).errors, []);
  assert.ok(s.tempoMap.every((e) => e.tick > 0));
});
