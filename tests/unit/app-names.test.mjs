// The names Band Coach keeps its data under (src/core/app-names.js).
//
// The preview copy at /band-coach/preview/ is served from the same origin as
// the live phone copy, so both see the same localStorage, sessionStorage,
// IndexedDB and Cache Storage. The released build's "Erase all" removes every
// key starting with 'bandcoach', three databases by name and every cache
// starting with 'band-coach-pages-v', and its service worker deletes every
// cache with that prefix but its own when it activates. Those released names
// are frozen below (they are what v1.12.4, live on 2026-12-21, ships); a
// preview name that any of them would match is a preview that the live app
// can wipe, or that can wipe the live app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appNames, APP_NAMES, PREVIEW } from '../../src/core/app-names.js';

const RELEASED = {
  keyPrefix: 'bandcoach',
  keys: ['bandcoach.v1', 'bandcoach.v1.corrupt', 'bandcoach.v1.backupAt', 'bandcoach.v1.tuneAsked', 'bandcoach.v1.errors'],
  databases: ['bandcoach-songs', 'band-coach-model-packs', 'bandcoach-backings'],
  cachePrefix: 'band-coach-pages-v',
};

test('the live names are exactly the ones every released copy already stores under', () => {
  const live = appNames(false);
  assert.equal(live.progressKey, 'bandcoach.v1');
  assert.equal(live.backupAtKey, 'bandcoach.v1.backupAt');
  assert.equal(live.tuneAskedKey, 'bandcoach.v1.tuneAsked');
  assert.equal(live.errorsKey, 'bandcoach.v1.errors');
  assert.equal(live.songsDb, 'bandcoach-songs');
  assert.equal(live.backingsDb, 'bandcoach-backings');
  assert.equal(live.keyPrefix, RELEASED.keyPrefix);
  assert.equal(live.cachePrefix, RELEASED.cachePrefix);
  assert.deepEqual(live.eraseKeys, RELEASED.keys);
  assert.deepEqual(live.eraseDatabases, RELEASED.databases);
});

test('outside a preview build the module hands out the live names', () => {
  assert.equal(PREVIEW, false, 'unit tests import src/ unbuilt, where __PREVIEW__ is not defined');
  assert.deepEqual(APP_NAMES, appNames(false));
});

test('no preview name can be matched by the released Erase all or service worker', () => {
  const p = appNames(true);
  const every = [p.progressKey, p.backupAtKey, p.tuneAskedKey, p.errorsKey, ...p.eraseKeys];
  for (const k of every) {
    assert.ok(!k.startsWith(RELEASED.keyPrefix), `${k} starts with ${RELEASED.keyPrefix}: the live Erase all would delete it`);
    assert.ok(k.startsWith(p.keyPrefix), `${k} must start with the preview's own prefix, so the preview's Erase all finds it`);
  }
  for (const db of [p.songsDb, p.backingsDb, ...p.eraseDatabases]) {
    assert.ok(!RELEASED.databases.includes(db), `${db} is a live database name`);
    assert.ok(!db.startsWith('bandcoach') && !db.startsWith('band-coach'), `${db} reads as a live name`);
  }
  assert.ok(!p.cachePrefix.startsWith(RELEASED.cachePrefix), 'the live service worker deletes every cache under band-coach-pages-v');
  assert.ok(!RELEASED.cachePrefix.startsWith(p.cachePrefix), "the preview's Erase all and service worker must not match a live cache");
});

test("the preview's own Erase all list covers what the preview writes, and nothing live", () => {
  const p = appNames(true);
  assert.ok(p.eraseKeys.includes(p.progressKey) && p.eraseKeys.includes(p.backupAtKey) && p.eraseKeys.includes(p.tuneAskedKey) && p.eraseKeys.includes(p.errorsKey));
  assert.ok(p.eraseKeys.includes(p.progressKey + '.corrupt'));
  assert.deepEqual([...p.eraseDatabases].sort(), [p.songsDb, p.backingsDb].sort());
  for (const k of RELEASED.keys) assert.ok(!p.eraseKeys.includes(k));
});

// A storage name written out anywhere else would keep its live value in a preview build, and the
// preview would then read and write the live copy's data.
test('no source file but app-names.js spells out a storage key or database name', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = new URL('../../src/', import.meta.url).pathname;
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
  walk(root);
  const bad = [];
  for (const f of files) {
    if (f.endsWith('/core/app-names.js')) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '');
      if (/['"`](bandcoach[.-]|band-coach-pages-v|band-coach-model-packs)/.test(code)) bad.push(`${f.slice(root.length)}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(bad, [], 'use src/core/app-names.js for these:\n' + bad.join('\n'));
});
