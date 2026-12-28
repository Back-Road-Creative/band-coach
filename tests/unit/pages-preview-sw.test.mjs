// The preview copy's service worker (build/pages.mjs buildPreviewServiceWorkerSource), served at
// /band-coach/preview/sw.js on the same origin as the live copy's /band-coach/sw.js.
//
// Three things matter, each run against the generated source with a fake worker scope:
//   - it never deletes a live cache: the live worker keeps 'band-coach-pages-v<version>' and the
//     preview's activate must leave every name outside its own prefix alone;
//   - it serves a fresh preview while online: main changes without a version bump, so a cache-first
//     worker keyed on the version would keep serving an old build. It asks the network first and
//     falls back to its cache only when the network fails (offline);
//   - it serves nothing outside its own scope and its own files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPreviewServiceWorkerSource, PRECACHE_FILES } from '../../build/pages.mjs';
import { appNames } from '../../src/core/app-names.js';

const PREVIEW = appNames(true);
const LIVE_CACHE = 'band-coach-pages-v1.12.4';

function scopeWith(existing, { network } = {}) {
  const listeners = {};
  const stores = new Map(existing.map((n) => [n, new Map()]));
  const deleted = [];
  const fetched = [];
  const cacheOf = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      addAll: async (list) => { for (const f of list) m.set(f, 'cached:' + f); },
      match: async (k) => m.get(k),
      put: async (k, v) => { m.set(k, v); },
    };
  };
  const caches = {
    open: async (n) => cacheOf(n),
    keys: async () => [...stores.keys()],
    delete: async (n) => { deleted.push(n); return stores.delete(n); },
  };
  const self = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    registration: { scope: 'https://example.test/band-coach/preview/' },
    location: { origin: 'https://example.test' },
  };
  const fetchImpl = async (url, init) => {
    fetched.push({ url: String(url), init });
    if (network === 'down') throw new TypeError('offline');
    return { ok: true, clone() { return 'network-copy:' + url; }, body: 'network:' + url };
  };
  return { listeners, stores, deleted, fetched, caches, self, fetchImpl };
}

function load(cacheName, existing, opts) {
  const s = scopeWith(existing, opts);
  new Function('self', 'caches', 'fetch', buildPreviewServiceWorkerSource(cacheName))(s.self, s.caches, s.fetchImpl);
  return s;
}

const wait = (listener, self) => new Promise((resolve, reject) => {
  listener.call(self, { waitUntil: (p) => Promise.resolve(p).then(resolve, reject) });
});

function fetchEvent(s, url) {
  let answered = null;
  s.listeners.fetch.call(s.self, { request: { url }, respondWith: (p) => { answered = Promise.resolve(p); } });
  return answered;
}

test('activate deletes only older preview caches, never a live one or anything else', async () => {
  const name = PREVIEW.cachePrefix + 'new';
  const s = load(name, [LIVE_CACHE, PREVIEW.cachePrefix + 'old', 'someone-else', name]);
  await wait(s.listeners.activate, s.self);
  assert.deepEqual(s.deleted, [PREVIEW.cachePrefix + 'old']);
  assert.ok(s.stores.has(LIVE_CACHE), 'the live cache survives the preview worker');
});

test('the cache name must be under the preview prefix', () => {
  assert.throws(() => buildPreviewServiceWorkerSource('band-coach-pages-v9.9.9'), /bcpreview/);
});

test('online: the preview page and its files come from the network, and the cache is refreshed', async () => {
  const s = load(PREVIEW.cachePrefix + 'x', []);
  await wait(s.listeners.install, s.self);
  const res = await fetchEvent(s, 'https://example.test/band-coach/preview/');
  assert.equal(res.body, 'network:https://example.test/band-coach/preview/');
  assert.equal(s.fetched[0].init.cache, 'no-cache', 'revalidate with the server, never a stale HTTP-cached copy');
  assert.equal(await s.stores.get(PREVIEW.cachePrefix + 'x').get('index.html'), 'network-copy:https://example.test/band-coach/preview/');
});

test('offline: the cached copy is served', async () => {
  const s = load(PREVIEW.cachePrefix + 'x', [], { network: 'down' });
  await wait(s.listeners.install, s.self);
  assert.equal(await fetchEvent(s, 'https://example.test/band-coach/preview/manifest.webmanifest'), 'cached:manifest.webmanifest');
});

test('nothing outside the preview scope, and nothing it did not precache, is answered', () => {
  const s = load(PREVIEW.cachePrefix + 'x', []);
  assert.equal(fetchEvent(s, 'https://example.test/band-coach/'), null, 'the live page is not the preview worker\'s');
  assert.equal(fetchEvent(s, 'https://example.test/band-coach/version.json'), null);
  assert.equal(fetchEvent(s, 'https://example.test/band-coach/preview/other.json'), null);
  assert.equal(fetchEvent(s, 'https://elsewhere.test/band-coach/preview/'), null);
  assert.ok(PRECACHE_FILES.includes('index.html'));
});

// The Run sheet's test song is published beside the preview page (build/test-song.mjs), about
// 7 MB. The worker neither stores it nor stands between the page and it: the page's own fetch
// reaches the network, and the song is never part of the offline copy.
test('the test song beside the preview is left to the page: not precached, not answered by the worker', () => {
  assert.ok(!PRECACHE_FILES.some((f) => f.startsWith('test-song')));
  const s = load(PREVIEW.cachePrefix + 'x', []);
  assert.equal(fetchEvent(s, 'https://example.test/band-coach/preview/test-song/song.json'), null);
  assert.equal(fetchEvent(s, 'https://example.test/band-coach/preview/test-song/extraordinary.wav'), null);
  assert.deepEqual(s.fetched, []);
});
