// Gap 2: a song's backing recording is kept on this device, in its own IndexedDB database
// (never inside the song itself, so a song's JSON, its content hash, older copies of the app and
// backups are untouched by it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../../src/song/library.js';
import { createBackingStore, checkBackingFile, MAX_BACKING_BYTES, MAX_BACKING_SECONDS, BACKING_DB } from '../../src/song/backing-store.js';
import { APP_DATABASES } from '../../src/core/erase-all.js';

const bytes = (n) => new Uint8Array(n).fill(7).buffer;

test('a recording is stored, read back and removed by song id', async () => {
  const s = createBackingStore(memoryStore());
  await s.put('song-1', { bytes: bytes(10), name: 'take.mp3', type: 'audio/mpeg', durationSec: 180 });
  const got = await s.get('song-1');
  assert.equal(got.name, 'take.mp3');
  assert.equal(got.bytes.byteLength, 10);
  assert.equal(typeof got.hash, 'string');
  assert.deepEqual(await s.ids(), ['song-1']);
  await s.remove('song-1');
  assert.equal(await s.get('song-1'), null);
});

test('alignment and anchors are saved with the recording and survive a reload', async () => {
  const mem = memoryStore();
  const s = createBackingStore(mem);
  await s.put('song-1', { bytes: bytes(4), name: 'a.wav', type: 'audio/wav', durationSec: 10 });
  await s.setAlignment('song-1', { beats: [0, 0.5, 1], downbeats: [0], anchors: [{ bar: 0, sec: 0.02 }] });
  const again = createBackingStore(mem);
  assert.deepEqual((await again.get('song-1')).alignment.anchors, [{ bar: 0, sec: 0.02 }]);
});

test('setAlignment on a song with no recording refuses', async () => {
  const s = createBackingStore(memoryStore());
  await assert.rejects(() => s.setAlignment('none', { beats: [] }), /no backing track/i);
});

test('file checks run before anything is decoded or stored', () => {
  assert.equal(checkBackingFile({ name: 'a.mp3', type: 'audio/mpeg', size: 1000 }).ok, true);
  assert.equal(checkBackingFile({ name: 'song.flac', type: '', size: 1000 }).ok, true, 'extension is enough when the type is blank');
  const big = checkBackingFile({ name: 'a.wav', type: 'audio/wav', size: MAX_BACKING_BYTES + 1 });
  assert.equal(big.ok, false);
  assert.match(big.reason, /too large/i);
  const notAudio = checkBackingFile({ name: 'a.pdf', type: 'application/pdf', size: 10 });
  assert.equal(notAudio.ok, false);
  assert.match(notAudio.reason, /not a recording/i);
  assert.equal(checkBackingFile({ name: 'a.mp3', type: 'audio/mpeg', size: 0 }).ok, false);
});

test('a decoded recording longer than the cap is refused', () => {
  const r = checkBackingFile({ name: 'a.mp3', type: 'audio/mpeg', size: 10, durationSec: MAX_BACKING_SECONDS + 1 });
  assert.equal(r.ok, false);
  assert.match(r.reason, /longer than/i);
});

test('a smaller size cap can be passed for the phone copy', () => {
  assert.equal(checkBackingFile({ name: 'a.mp3', type: 'audio/mpeg', size: 20e6 }, { maxBytes: 10e6 }).ok, false);
});

test('Erase all my data removes the backing database too', () => {
  assert.ok(APP_DATABASES.includes(BACKING_DB));
});
