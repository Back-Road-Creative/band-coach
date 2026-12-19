// S1 real-song check, step 3: score what the packaged app kept against the true drumless mix, and
// cut short listening clips. Usage: node s1-score.mjs <work dir>   (PRINT_CLIPS=1 also prints the
// clips to the log as base64, for a session that cannot download artifacts.)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { sdrDb, residualDb, loudestWindow, halfRateMono } from './s1-lib.mjs';
import { stretch } from '../../src/audio/stretch/wsola.js';

const { readWav, writeWav16 } = createRequire(import.meta.url)('../lib/wav.js');
const work = process.argv[2];
const rd = (name) => { const w = readWav(readFileSync(join(work, name))); return [w.left, w.right]; };
const mix = rd('mix.wav'), truth = rd('truth-nodrums.wav'), drums = rd('truth-drums.wav'), kept = rd('kept.wav'), muted = rd('muted.wav');
const song = JSON.parse(readFileSync(join(work, 'song.json'), 'utf8'));
const report = JSON.parse(readFileSync(join(work, 'smoke-report.json'), 'utf8'));

// Drums left in the kept track: the level of the true drums' projection onto it, against the true drums.
let dot = 0, dd = 0, dotMix = 0;
for (let c = 0; c < 2; c++) for (let i = 0; i < drums[c].length; i++) { dot += kept[c][i] * drums[c][i]; dotMix += mix[c][i] * drums[c][i]; dd += drums[c][i] * drums[c][i]; }
const sum = kept.map((k, c) => k.map((x, i) => x + muted[c][i]));
const result = {
  song: song.source, folder: song.folder, seconds_of_audio: Math.round(song.seconds), stems: song.stems, drum_stems: song.drumStems.length,
  app_seconds: report.song && report.song.seconds,
  null_test_db: +residualDb(sum, mix).toFixed(1),
  sdr_minus_drums_db: +sdrDb(truth, kept).toFixed(2),
  sdr_minus_drums_if_nothing_removed_db: +sdrDb(truth, mix).toFixed(2),
  sdr_drums_db: +sdrDb(drums, muted).toFixed(2),
  drums_left_in_minus_drums_db: +(20 * Math.log10(Math.abs(dot / dd) + 1e-12)).toFixed(1),
  drums_in_mix_check_db: +(20 * Math.log10(Math.abs(dotMix / dd) + 1e-12)).toFixed(1),
};
writeFileSync(join(work, 's1-result.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));

// 15 s where the drums are loudest: the mix, the kept track, and 8 s of the kept track at 55% speed
// through the app's own stretcher, as a lesson's slow step plays it (mono, like a saved backing).
const sr = 44100, len = 15 * sr;
const at = loudestWindow(drums[0], len, sr);
const cut = (chs, from, n) => chs.map((c) => c.slice(from, from + n));
const clips = {
  'clip-original.wav': halfRateMono(...cut(mix, at, len)),
  'clip-drums-muted.wav': halfRateMono(...cut(kept, at, len)),
};
const k = cut(kept, at, 8 * sr), mono = k[0].map((x, i) => (x + k[1][i]) / 2);
clips['clip-slow-55.wav'] = halfRateMono(stretch(mono, 0.55, { sampleRate: sr }));
for (const [name, pcm] of Object.entries(clips)) {
  const bytes = writeWav16({ left: pcm, sampleRate: sr / 2 });
  writeFileSync(join(work, name), bytes);
  if (process.env.PRINT_CLIPS === '1') {
    const b64 = bytes.toString('base64');
    for (let i = 0; i < b64.length; i += 6000) console.log('S1CLIP ' + name + ' ' + b64.slice(i, i + 6000));
  }
}
if (!(result.null_test_db < -60)) { console.error('kept + muted does not add back to the mix (16-bit files: expected below -60 dB)'); process.exit(1); }
if (!(result.sdr_minus_drums_db > result.sdr_minus_drums_if_nothing_removed_db + 3)) { console.error('muting the drums did not bring the track at least 3 dB closer to the true drumless mix'); process.exit(1); }
