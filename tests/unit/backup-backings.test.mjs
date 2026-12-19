// Opt-in backup of backing recordings (Gap 2 follow-up): with "Include backing recordings" ticked,
// the recordings in the bandcoach-backings database go into the backup file; restoring puts each
// back under its song, but only when its bytes still match the hash it was saved with. A backup
// without them (every backup made before, and every one made with the box clear) restores exactly
// as it always has. The file stays under the restore limit: recordings that would push it over
// are left out, and the save says how many.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportBackup, backupSaveOutcome, restoreBackup } from '../../src/core/backup.js';
import { exportProgress, importProgress } from '../../src/core/progress-file.js';
import { memoryStore } from '../../src/song/library.js';
import { createBackingStore } from '../../src/song/backing-store.js';

const en = { 'backup.err.songsNotStored': 'x', 'backup.err.notSaved': 'y' };
const lib = () => ({ exportAll: async () => [], importAll: async () => ({ failed: 0 }) });
const bytes = (n, v) => new Uint8Array(n).fill(v).buffer;

async function storeWith(entries) {
  const s = createBackingStore(memoryStore());
  for (const [id, n, v] of entries) {
    await s.put(id, { bytes: bytes(n, v), name: id + '.mp3', type: 'audio/mpeg', durationSec: 30 });
    await s.setAlignment(id, { beats: [0, 0.5, 1], downbeats: [0], anchors: [{ bar: 0, sec: 0.01 }] });
  }
  return s;
}
const restoreDeps = (backings) => ({ en, library: lib, importProgressFile: importProgress, snapshot: () => 'B', applyProfile: () => {}, writeDB: () => true, backings: () => backings });

test('ticked: recordings go into the file and come back under their songs', async () => {
  const from = await storeWith([['song-a', 300, 1], ['song-b', 200, 2]]);
  const env = await exportBackup({ library: lib, exportProgressFile: exportProgress, db: { v: 1 }, appVersion: 't', now: 1, backings: () => from, includeBackings: true });
  assert.equal(env.backings.length, 2);
  const text = JSON.stringify(env);
  const to = createBackingStore(memoryStore());
  const r = await restoreBackup(text, restoreDeps(to));
  assert.deepEqual(r.say, { id: 'backup.restored' });
  const a = await to.get('song-a');
  assert.equal(a.name, 'song-a.mp3');
  assert.equal(new Uint8Array(a.bytes)[299], 1);
  assert.equal(a.hash, (await from.get('song-a')).hash);
  assert.deepEqual(a.alignment.anchors, [{ bar: 0, sec: 0.01 }]);
});

test('not ticked: the file has no recordings, exactly as before', async () => {
  const from = await storeWith([['song-a', 300, 1]]);
  const env = await exportBackup({ library: lib, exportProgressFile: exportProgress, db: { v: 1 }, appVersion: 't', now: 1, backings: () => from, includeBackings: false });
  assert.equal('backings' in env, false);
});

test('an older backup (no recordings) restores as it always has and touches no recording', async () => {
  const to = await storeWith([['song-a', 10, 9]]);
  const old = JSON.stringify(exportProgress({ v: 1 }, { appVersion: 'old', now: 1, songs: [] }));
  assert.deepEqual(importProgress(old).backings, []);
  const r = await restoreBackup(old, restoreDeps(to));
  assert.deepEqual(r.say, { id: 'backup.restored' });
  assert.equal(new Uint8Array((await to.get('song-a')).bytes)[0], 9);
});

test('a recording whose bytes no longer match its hash is refused; the rest restore', async () => {
  const from = await storeWith([['song-a', 300, 1], ['song-b', 200, 2]]);
  const env = await exportBackup({ library: lib, exportProgressFile: exportProgress, db: { v: 1 }, appVersion: 't', now: 1, backings: () => from, includeBackings: true });
  env.backings[0].data = env.backings[0].data.replace(/^A/, 'B');
  const to = createBackingStore(memoryStore());
  const r = await restoreBackup(JSON.stringify(env), restoreDeps(to));
  assert.deepEqual(r.say, { id: 'backup.restoredBackingsRefused', params: { count: 1 } });
  assert.equal(await to.get(env.backings[0].songId), null);
  assert.ok(await to.get(env.backings[1].songId));
});

test('recordings that would push the file past the restore limit are left out, and the save says so', async () => {
  const from = await storeWith([['song-a', 3000, 1], ['song-b', 3000, 2]]);
  const env = await exportBackup({ library: lib, exportProgressFile: exportProgress, db: { v: 1 }, appVersion: 't', now: 1, backings: () => from, includeBackings: true, maxBytes: 5000 });
  assert.equal(env.backings.length, 1);
  assert.equal(env.backingsLeftOut, 1);
  assert.deepEqual(backupSaveOutcome(env, 4500, 5000), { counted: true, messageId: 'backup.savedBackingsLeftOut', params: { count: 1 } });
});

test('a damaged recording entry refuses the whole file, so nothing changes', () => {
  const env = exportProgress({ v: 1 }, { appVersion: 't', now: 1, songs: [] });
  env.backings = ['not an object'];
  assert.equal(importProgress(JSON.stringify(env)).errorId, 'backup.err.damagedBacking');
});
