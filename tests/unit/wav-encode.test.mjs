// A recorded take (Play Along "Record a take") has only samples, so it is written as a 16-bit
// mono WAV before it can be kept as a song's backing track. Read back with the repo's own reader.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWavMono } from '../../src/audio/wav-encode.js';
import { readWav } from '../../src/song/eval/pcm.js';

test('samples round-trip through a 16-bit mono WAV', () => {
  const pcm = new Float32Array(441).map((_, i) => Math.sin(i / 7) * 0.5);
  const wav = encodeWavMono(pcm, 44100);
  assert.ok(wav instanceof ArrayBuffer);
  assert.equal(wav.byteLength, 44 + pcm.length * 2);
  const back = readWav(new Uint8Array(wav));
  assert.equal(back.sampleRate, 44100);
  assert.equal(back.pcm.length, pcm.length);
  for (let i = 0; i < pcm.length; i++) assert.ok(Math.abs(back.pcm[i] - pcm[i]) < 1 / 16384);
});

test('samples past full scale are clipped, not wrapped', () => {
  const back = readWav(new Uint8Array(encodeWavMono(new Float32Array([2, -2]), 8000)));
  assert.ok(back.pcm[0] > 0.99 && back.pcm[1] < -0.99);
});
