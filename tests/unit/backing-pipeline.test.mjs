// Cross check (J-B3): a synthetic recording with a known beat track, run through the app's real
// analysis (analyse.js: onset envelope, tempo, beat and downbeat tracking) and then the chart
// alignment. Every bar line must land within 20 ms of where the recording really has it, also
// when the band speeds up and slows down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { backingSamples } from '../helpers/backing-wav.mjs';
import { analyse } from '../../src/audio/analysis/analyse.js';
import { alignChartToRecording, tickToRecordingSec } from '../../src/song/backing-align.js';
import { starterById } from '../../src/song/starter/index.js';

const song = starterById('hot-cross-buns');
const BAR = 4 * 480;

async function barErrorsMs(beatTimes) {
  const { samples, sampleRate } = backingSamples({ beatTimes });
  const r = await analyse(samples, sampleRate, { beatsPerBar: 4 });
  const a = alignChartToRecording({ song, beats: r.beats, downbeats: r.downbeats });
  assert.equal(a.ok, true, a.reason);
  const bars = a.barStartSec.length - 1;
  return Array.from({ length: bars + 1 }, (_, b) => Math.abs(tickToRecordingSec(a, b * BAR) - beatTimes[b * 4]) * 1000);
}

test('a steady recording at another tempo than the chart: every bar within 20 ms', async () => {
  const beats = Array.from({ length: 48 }, (_, i) => 1 + i * 60 / 90);
  const errs = await barErrorsMs(beats);
  assert.ok(Math.max(...errs) < 20, 'worst bar ' + Math.max(...errs).toFixed(1) + ' ms');
});

test('a band that speeds up then slows down: every bar within 20 ms', async () => {
  const beats = [1];
  for (let i = 1; i < 48; i++) beats.push(beats[i - 1] + 60 / (90 + 8 * Math.sin(i / 7)));
  const errs = await barErrorsMs(beats);
  assert.ok(Math.max(...errs) < 20, 'worst bar ' + Math.max(...errs).toFixed(1) + ' ms: ' + errs.map((e) => e.toFixed(0)).join(' '));
});
