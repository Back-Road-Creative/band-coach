// The preview of main (/band-coach/preview/) and the live copy (/band-coach/) are served from one
// origin, so they share localStorage, IndexedDB and Cache Storage. This serves both builds from one
// loopback server, the way GitHub Pages serves them, and drives them in one browser profile:
// each saves progress (a setting, written to the app's saved record) and a song (Songs, "Save a
// copy") through its own UI, then each one's "Erase all my data" runs, and the other's data must
// still be there. It also checks the preview says it is one and offers no update.
//
// The live side here is this commit's release build, not v1.12.4: the released names are frozen in
// tests/unit/app-names.test.mjs, which also proves no released Erase all or worker matches a
// preview name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { createServer } from 'node:http';
import { buildPages } from '../../build/pages.mjs';
import { launchPage } from '../helpers/browser.mjs';

const PKG = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const LIVE_CACHE = 'band-coach-pages-v' + (process.env.BAND_COACH_PREVIEW_SITE
  ? JSON.parse(readFileSync(join(process.env.BAND_COACH_PREVIEW_SITE, 'version.json'), 'utf8')).version
  : PKG.version);
const TYPES = { '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };

// 127.0.0.1 only. "/" is the live copy, "/preview/" the preview, as on Pages.
function serve(liveDir, previewDir) {
  const server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    let dir = liveDir;
    if (p === '/preview') { res.writeHead(301, { Location: '/preview/' }); res.end(); return; }
    if (p.startsWith('/preview/')) { dir = previewDir; p = p.slice('/preview'.length); }
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(dir, p));
    if (!file.startsWith(dir)) { res.writeHead(403); res.end(); return; }
    try {
      const data = readFileSync(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(server)); });
}

const state = (page) => page.evaluate(`(async () => ({
  keys: Object.keys(localStorage).sort(),
  live: localStorage.getItem('bandcoach.v1'),
  preview: localStorage.getItem('bcpreview.v1'),
  dbs: (await indexedDB.databases()).map((d) => d.name).sort(),
  caches: (await caches.keys()).sort(),
}))()`);

// The saved songs in one database, by title; [] when the database does not exist (opening it would create it).
const songsIn = (page, db) => page.evaluate(`(async () => {
  if (!(await indexedDB.databases()).some((d) => d.name === ${JSON.stringify(db)})) return [];
  const conn = await new Promise((res, rej) => { const q = indexedDB.open(${JSON.stringify(db)}); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  if (!conn.objectStoreNames.contains('kv')) { conn.close(); return []; }
  const st = conn.transaction('kv', 'readonly').objectStore('kv');
  const keys = await new Promise((res) => { const q = st.getAllKeys(); q.onsuccess = () => res(q.result); });
  const out = [];
  for (const k of keys) if (String(k).startsWith('song:')) out.push((await new Promise((res) => { const q = st.get(k); q.onsuccess = () => res(q.result); })).title);
  conn.close();
  return out.sort();
})()`);

async function setTheme(page, value, key) {
  await page.evaluate(`(() => { const s = document.getElementById('optTheme'); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await page.waitFor(`(localStorage.getItem(${JSON.stringify(key)}) || '').includes('"theme":"${value}"')`, 10000);
}

const COPY = 'Hot Cross Buns (copy)';
const rows = "Array.from(document.querySelectorAll('.panel-songs-row button')).map((b) => b.textContent)";
async function openSongs(page) {
  await page.evaluate('document.querySelector(\'#mainNav button[data-route="songs"]\').click()');
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0", 15000);
}
async function saveSongCopy(page) {
  await openSongs(page);
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-row button')).find((b) => b.textContent === 'Hot Cross Buns').click()");
  await page.waitFor("Array.from(document.querySelectorAll('.panel-songs-song-actions button')).some((b) => b.textContent === 'Save a copy')", 15000);
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-song-actions button')).find((b) => b.textContent === 'Save a copy').click()");
  await page.waitFor(`${rows}.includes(${JSON.stringify(COPY)})`, 15000);
}

// Waits for one database to be gone after an Erase all; on a timeout says what was left and whether
// the app reported a partial erase, so a failure names its cause.
async function waitGone(page, db) {
  try {
    await page.waitFor(`indexedDB.databases().then((l) => { window.__gone = !l.some((d) => d.name === ${JSON.stringify(db)}); }) && window.__gone === true`, 20000);
  } catch (e) {
    const s = await state(page).catch(() => null);
    const partial = await page.evaluate("document.body.textContent.includes('could not be erased')").catch(() => null);
    throw new Error(`${db} was not erased: ${e.message}; partial erase reported: ${partial}; state: ${JSON.stringify(s)}`);
  }
}

// Presses Erase all (confirm is answered yes by the init script). The keys go synchronously inside
// the click, so they are read in the same document, before the page reloads.
const pressErase = (page) => page.evaluate("(() => { document.getElementById('eraseAllBtn').click(); return Object.keys(localStorage).sort(); })()");

test('the preview and the live copy on one origin never read, write or erase each other\'s data', { timeout: 240000 }, async (t) => {
  const tmp = (p) => { const d = mkdtempSync(join(tmpdir(), p)); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
  // BAND_COACH_PREVIEW_SITE: an assembled site (as pages.yml uploads it: live at the root,
  // preview/ inside) to drive instead, e.g. the real released live part beside this preview.
  const site = process.env.BAND_COACH_PREVIEW_SITE;
  const liveDir = site || await buildPages({ outDir: tmp('bc-iso-live-'), buildDir: tmp('bc-iso-live-build-') });
  const previewDir = site ? join(site, 'preview') : await buildPages({ outDir: tmp('bc-iso-preview-'), buildDir: tmp('bc-iso-preview-build-'), preview: { commit: 'abc1234' } });
  const server = await serve(liveDir, previewDir);
  t.after(() => new Promise((r) => { server.closeAllConnections(); server.close(r); }));
  const base = `http://127.0.0.1:${server.address().port}`;

  const page = await launchPage(`${base}/`, { initScript: 'window.confirm = () => true;' });
  t.after(() => page.close());

  // 1. The live copy saves its progress and a song.
  assert.equal(await page.evaluate('document.title'), 'Band Coach');
  assert.equal(await page.evaluate("!!document.getElementById('previewBadge')"), false, 'the live copy carries no preview label');
  await setTheme(page, 'dark', 'bandcoach.v1');
  await saveSongCopy(page);
  await page.waitFor(`caches.keys().then((k) => { window.__k = k; }) && (window.__k || []).includes(${JSON.stringify(LIVE_CACHE)})`, 15000);

  // 2. The preview starts empty (it cannot see the live data), says what it is, and offers no update.
  await page.goto(`${base}/preview/`);
  assert.equal(await page.evaluate('document.title'), 'Band Coach Preview');
  const badge = await page.evaluate("(() => { const b = document.getElementById('previewBadge'); if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent, w: r.width, h: r.height, pos: getComputedStyle(b).position }; })()");
  assert.ok(badge && /preview/i.test(badge.text) && badge.w > 0 && badge.h > 0, 'a visible Preview label: ' + JSON.stringify(badge));
  assert.equal(badge.pos, 'fixed', 'it stays on screen whatever screen is open');
  assert.equal(await page.evaluate("document.getElementById('updateCheckBtn').hidden"), true, 'no update check in the preview');
  assert.notEqual(await page.evaluate("document.getElementById('optTheme').value"), 'dark', 'the preview did not read the live setting');
  await openSongs(page);
  assert.ok(!(await page.evaluate(rows)).includes(COPY), 'the preview does not list the live copy\'s song');
  await setTheme(page, 'light', 'bcpreview.v1');
  await saveSongCopy(page);
  await page.waitFor("caches.keys().then((k) => { window.__k = k; }) && (window.__k || []).some((n) => n.startsWith('bcpreview-pages-'))", 15000);

  const before = await state(page);
  assert.match(before.live, /"theme":"dark"/, 'the live record is still the live one after the preview saved');
  assert.match(before.preview, /"theme":"light"/);
  assert.ok(before.dbs.includes('bandcoach-songs') && before.dbs.includes('bcpreview-songs'), JSON.stringify(before.dbs));
  assert.deepEqual(await songsIn(page, 'bandcoach-songs'), [COPY]);
  assert.deepEqual(await songsIn(page, 'bcpreview-songs'), [COPY]);
  assert.ok(before.caches.includes(LIVE_CACHE), 'the preview worker left the live cache: ' + before.caches.join(', '));

  // 3. The preview's Erase all takes only the preview's data.
  const leftByPreview = await pressErase(page);
  assert.deepEqual(leftByPreview.filter((k) => k.startsWith('bcpreview')), [], 'every preview key is gone');
  assert.ok(leftByPreview.includes('bandcoach.v1'), 'the live record is still there: ' + leftByPreview.join(', '));
  await waitGone(page, 'bcpreview-songs');
  const afterPreviewErase = await state(page);
  assert.equal(afterPreviewErase.live, before.live, 'the live record is byte for byte what it was');
  assert.deepEqual(await songsIn(page, 'bandcoach-songs'), [COPY], 'the live song is still saved');
  assert.ok(afterPreviewErase.caches.includes(LIVE_CACHE), 'the live cache is still there');

  // The live copy still shows its own progress and song.
  await page.goto(`${base}/`);
  assert.equal(await page.evaluate("document.getElementById('optTheme').value"), 'dark');
  await openSongs(page);
  await page.waitFor(`${rows}.includes(${JSON.stringify(COPY)})`, 15000);

  // 4. And the other way: the live Erase all leaves the preview's data alone.
  await page.goto(`${base}/preview/`);
  await setTheme(page, 'light', 'bcpreview.v1');
  await saveSongCopy(page);
  await page.goto(`${base}/`);
  // Read here: leaving the preview flushes its last pending save.
  const previewRecord = await page.evaluate("localStorage.getItem('bcpreview.v1')");
  assert.match(previewRecord, /"theme":"light"/);
  const leftByLive = await pressErase(page);
  assert.deepEqual(leftByLive.filter((k) => k.startsWith('bandcoach')), [], 'every live key is gone');
  assert.ok(leftByLive.includes('bcpreview.v1'), 'the preview record is still there: ' + leftByLive.join(', '));
  await waitGone(page, 'bandcoach-songs');
  assert.equal(await page.evaluate("localStorage.getItem('bcpreview.v1')"), previewRecord);
  assert.deepEqual(await songsIn(page, 'bcpreview-songs'), [COPY], 'the preview song is still saved');
  assert.deepEqual(page.exceptions, []);
  assert.deepEqual(page.consoleErrors.filter((e) => /Content Security Policy|Refused to/i.test(e)), [], 'both copies run under their own CSP');
});
