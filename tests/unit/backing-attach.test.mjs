// The one path that stores a recording as a song's backing track, shared by Songs ("Add backing
// track") and Play Along ("Use as a song's backing track"): every check runs first (file type and
// size, length, the chart lines up with the recording), and nothing is kept when one fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../../src/song/library.js';
import { createBackingStore } from '../../src/song/backing-store.js';
import { attachBacking } from '../../src/song/backing-attach.js';
import { starterById } from '../../src/song/starter/index.js';

const song = starterById('hot-cross-buns');
const beats = Array.from({ length: 48 }, (_, i) => 1 + i * 60 / 90);
const rec = (over = {}) => ({ bytes: new Uint8Array(1000).buffer, name: 'band.wav', type: 'audio/wav', durationSec: 40, beats, downbeats: [1], ...over });

test('a recording that passes every check is stored with its beat track', async () => {
  const s = createBackingStore(memoryStore());
  const r = await attachBacking(s, song, rec());
  assert.equal(r.ok, true);
  assert.ok(Math.abs(r.alignment.offsetSec - 1) < 1e-9);
  const got = await s.get(song.id);
  assert.equal(got.name, 'band.wav');
  assert.deepEqual(got.alignment.beats, beats);
  assert.deepEqual(got.alignment.anchors, []);
});

test('a file that is not audio is refused and nothing is kept', async () => {
  const s = createBackingStore(memoryStore());
  const r = await attachBacking(s, song, rec({ name: 'notes.txt', type: 'text/plain' }));
  assert.equal(r.ok, false);
  assert.equal(r.reasonKey, 'songs.backing.notAudio');
  assert.deepEqual(await s.ids(), []);
});

test('a recording too long is refused and nothing is kept', async () => {
  const s = createBackingStore(memoryStore());
  const r = await attachBacking(s, song, rec({ durationSec: 60 * 60 }));
  assert.equal(r.reasonKey, 'songs.backing.tooLong');
  assert.deepEqual(await s.ids(), []);
});

test('a recording shorter than the chart is refused and nothing is kept', async () => {
  const s = createBackingStore(memoryStore());
  const r = await attachBacking(s, song, rec({ beats: beats.slice(0, 6) }));
  assert.equal(r.ok, false);
  assert.equal(r.reasonKey, 'songs.backing.endsEarly');
  assert.deepEqual(await s.ids(), []);
});
