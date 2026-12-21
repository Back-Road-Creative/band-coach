// eraseAll (src/core/erase-all.js): removes everything the app keeps on this
// device and nothing else, and never throws when a store is missing or broken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eraseAll, APP_DATABASES } from '../../src/core/erase-all.js';

function fakeStorage(seed, { enumerable = true } = {}) {
  const data = { ...seed };
  const s = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: (k) => { delete data[k]; }, _data: data };
  if (enumerable) { Object.defineProperty(s, 'length', { get: () => Object.keys(data).length }); s.key = (i) => Object.keys(data)[i] ?? null; }
  return s;
}
const SEED = { 'bandcoach.v1': '{}', 'bandcoach.v1.corrupt': '{"mods":', 'bandcoach.v1.backupAt': '5', 'bandcoach.v1.tuneAsked': '[]', 'bandcoach.v2.future': 'x', other: 'keep' };

test('removes every app key including the corrupt copy, keeps unrelated keys', async () => {
  const storage = fakeStorage(SEED);
  const r = await eraseAll({ storage });
  assert.deepEqual(Object.keys(storage._data), ['other']);
  assert.equal(r.ok, true);
});

test('still removes the known keys when the store cannot be enumerated', async () => {
  const storage = fakeStorage(SEED, { enumerable: false });
  await eraseAll({ storage });
  assert.equal(storage.getItem('bandcoach.v1'), null);
  assert.equal(storage.getItem('bandcoach.v1.corrupt'), null);
  assert.equal(storage.getItem('other'), 'keep');
});

test('deletes each app database and reports a blocked one as not ok', async () => {
  const asked = [];
  const indexedDB = { deleteDatabase: (name) => { const req = {}; asked.push(name); setTimeout(() => req.onsuccess(), 0); return req; } };
  const r = await eraseAll({ indexedDB });
  assert.deepEqual(asked.sort(), [...APP_DATABASES].sort());
  assert.ok(APP_DATABASES.includes('bandcoach-songs') && APP_DATABASES.includes('band-coach-model-packs'));
  assert.equal(r.ok, true);
  const bad = { deleteDatabase: () => { const req = {}; setTimeout(() => req.onerror(), 0); return req; } };
  assert.equal((await eraseAll({ indexedDB: bad })).ok, false);
});

test('a blocked delete is not done: it counts once it succeeds, and one that stays blocked (another tab) is not ok', async () => {
  const unblocks = { deleteDatabase: () => { const req = {}; setTimeout(() => req.onblocked && req.onblocked(), 0); setTimeout(() => req.onsuccess(), 5); return req; } };
  assert.equal((await eraseAll({ indexedDB: unblocks }, { timeoutMs: 200 })).ok, true);
  const stays = { deleteDatabase: () => { const req = {}; setTimeout(() => req.onblocked && req.onblocked(), 0); return req; } };
  assert.equal((await eraseAll({ indexedDB: stays }, { timeoutMs: 20 })).ok, false);
});

test('a database delete that never answers does not hang the erase', async () => {
  const r = await eraseAll({ indexedDB: { deleteDatabase: () => ({}) } }, { timeoutMs: 20 });
  assert.equal(r.ok, false);
});

test('clears only this app\'s caches', async () => {
  const deleted = [];
  const caches = { keys: async () => ['band-coach-pages-v1.2.3', 'someone-else'], delete: async (k) => { deleted.push(k); return true; } };
  await eraseAll({ caches });
  assert.deepEqual(deleted, ['band-coach-pages-v1.2.3']);
});

test('works with every store undefined, null or throwing', async () => {
  assert.equal((await eraseAll({})).ok, true);
  assert.equal((await eraseAll()).ok, true);
  const boom = () => { throw new Error('no'); };
  const r = await eraseAll({ storage: { getItem: boom, setItem: boom, removeItem: boom, length: 1, key: boom }, indexedDB: { deleteDatabase: boom }, caches: { keys: boom, delete: boom } });
  assert.equal(r.ok, false);
});

// The preview of main shares the live copy's origin (src/core/app-names.js). Its Erase all is
// eraseAll with the preview's names: it must take the preview's data and leave every live key,
// database and cache in place.
test("the preview's Erase all removes only the preview's keys, databases and caches", async () => {
  const { appNames } = await import('../../src/core/app-names.js');
  const names = appNames(true);
  const storage = fakeStorage({ ...SEED, 'bcpreview.v1': '{}', 'bcpreview.v1.backupAt': '5', 'bcpreview.v1.tuneAsked': '[]' });
  const session = fakeStorage({ 'bandcoach.v1.errors': '[]', 'bcpreview.v1.errors': '[]' });
  const askedDb = [];
  const indexedDB = { deleteDatabase: (name) => { const req = {}; askedDb.push(name); setTimeout(() => req.onsuccess(), 0); return req; } };
  const deleted = [];
  const caches = { keys: async () => ['band-coach-pages-v1.12.4', 'bcpreview-pages-abc123'], delete: async (k) => { deleted.push(k); return true; } };
  const r = await eraseAll({ storage, session, indexedDB, caches }, { names });
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(storage._data).sort(), Object.keys(SEED).sort(), 'every live key (and the unrelated one) is still there');
  assert.deepEqual(Object.keys(session._data), ['bandcoach.v1.errors']);
  assert.deepEqual(askedDb.sort(), ['bcpreview-backings', 'bcpreview-songs']);
  assert.deepEqual(deleted, ['bcpreview-pages-abc123']);
});

test('the live Erase all leaves the preview alone', async () => {
  const storage = fakeStorage({ 'bandcoach.v1': '{}', 'bcpreview.v1': '{}' });
  const deleted = [];
  const caches = { keys: async () => ['band-coach-pages-v1.12.4', 'bcpreview-pages-abc123'], delete: async (k) => { deleted.push(k); return true; } };
  await eraseAll({ storage, caches });
  assert.deepEqual(Object.keys(storage._data), ['bcpreview.v1']);
  assert.deepEqual(deleted, ['band-coach-pages-v1.12.4']);
});
