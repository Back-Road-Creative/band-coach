// Erase everything Band Coach keeps on this device. Pure: the caller hands in
// the stores (`storage`, `indexedDB`, `caches`, any of them absent) so a unit
// test needs no browser. Each store is tried on its own and a throw in one
// never stops the others; the result says honestly whether all of it went.
import { APP_NAMES } from './app-names.js';

// The names come from src/core/app-names.js: the live set, or the preview's own set in a preview
// build, which shares no prefix with the live one, so neither copy's Erase all touches the other's
// data. `names` is a parameter so a unit test can try either set.
// bandcoach-backings: songs' backing recordings (src/song/backing-store.js BACKING_DB).
export const APP_DATABASES = APP_NAMES.eraseDatabases;

function eraseKeys(storage, appNames) {
  if (!storage) return true;
  let ok = true; const names = new Set(appNames.eraseKeys);
  try { for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (typeof k === 'string' && k.indexOf(appNames.keyPrefix) === 0) names.add(k); } } catch (e) { ok = false; }
  for (const k of names) { try { storage.removeItem(k); } catch (e) { ok = false; } }
  return ok;
}
function eraseDatabase(indexedDB, name, timeoutMs) {
  return new Promise((resolve) => {
    let req; const timer = setTimeout(() => resolve(false), timeoutMs);
    const done = (v) => { clearTimeout(timer); resolve(v); };
    try { req = indexedDB.deleteDatabase(name); } catch (e) { done(false); return; }
    if (!req) { done(false); return; }
    req.onsuccess = () => done(true); req.onerror = () => done(false);
    // 'blocked' is not done: the app's own connections close when asked, so one still open belongs to another tab, and the timeout reports it.
  });
}
async function eraseCaches(caches, prefix) {
  try { const keys = await caches.keys(); const mine = keys.filter(k => typeof k === 'string' && k.indexOf(prefix) === 0); const r = await Promise.all(mine.map(k => caches.delete(k).then(() => true, () => false))); return r.every(Boolean); } catch (e) { return false; }
}
export async function eraseAll({ storage, session, indexedDB, caches } = {}, { timeoutMs = 3000, names = APP_NAMES } = {}) {
  const parts = [eraseKeys(storage, names), eraseKeys(session, names)];
  if (indexedDB) parts.push(...await Promise.all(names.eraseDatabases.map(n => eraseDatabase(indexedDB, n, timeoutMs))));
  if (caches) parts.push(await eraseCaches(caches, names.cachePrefix));
  return { ok: parts.every(Boolean) };
}
