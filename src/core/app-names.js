// The names Band Coach keeps its data under on this device: localStorage and
// sessionStorage keys, IndexedDB databases and the hosted copy's Cache Storage.
//
// One build flag picks the set. The preview of main (build/build.mjs
// --preview, published at /band-coach/preview/) is served from the same origin
// as the live phone copy, so it shares that origin's storage. Released copies
// erase every key starting with 'bandcoach', their databases by name and every
// cache starting with 'band-coach-pages-v' (src/core/erase-all.js), so the
// preview's names share none of those starts: neither copy can read, overwrite
// or erase the other's data. tests/unit/app-names.test.mjs pins both sets.
//
// __PREVIEW__ is replaced at build time (esbuild define); a unit test that
// imports this file unbuilt has no such global and gets the live names.
/* global __PREVIEW__ */
export const PREVIEW = typeof __PREVIEW__ !== 'undefined' && __PREVIEW__ === true;

// Written out in full, so each name can be found by searching for it.
const LIVE_NAMES = {
  keyPrefix: 'bandcoach',
  progressKey: 'bandcoach.v1',
  backupAtKey: 'bandcoach.v1.backupAt',
  tuneAskedKey: 'bandcoach.v1.tuneAsked',
  errorsKey: 'bandcoach.v1.errors',
  songsDb: 'bandcoach-songs',
  backingsDb: 'bandcoach-backings',
  cachePrefix: 'band-coach-pages-v',
  // Removed by name even if the store cannot list its keys (written before the app could enumerate them).
  eraseKeys: ['bandcoach.v1', 'bandcoach.v1.corrupt', 'bandcoach.v1.backupAt', 'bandcoach.v1.tuneAsked', 'bandcoach.v1.errors'],
  // band-coach-model-packs: a removed feature; a copy that had it may still hold the empty database.
  eraseDatabases: ['bandcoach-songs', 'band-coach-model-packs', 'bandcoach-backings'],
};
const PREVIEW_NAMES = {
  keyPrefix: 'bcpreview',
  progressKey: 'bcpreview.v1',
  backupAtKey: 'bcpreview.v1.backupAt',
  tuneAskedKey: 'bcpreview.v1.tuneAsked',
  errorsKey: 'bcpreview.v1.errors',
  songsDb: 'bcpreview-songs',
  backingsDb: 'bcpreview-backings',
  cachePrefix: 'bcpreview-pages-',
  eraseKeys: ['bcpreview.v1', 'bcpreview.v1.corrupt', 'bcpreview.v1.backupAt', 'bcpreview.v1.tuneAsked', 'bcpreview.v1.errors'],
  eraseDatabases: ['bcpreview-songs', 'bcpreview-backings'],
};

export function appNames(preview) {
  return preview ? PREVIEW_NAMES : LIVE_NAMES;
}

export const APP_NAMES = appNames(PREVIEW);
