// A song's backing recording (Gap 2): the original file's bytes, kept on this device in its own
// IndexedDB database, keyed by song id. Never part of the Song itself, so a song's JSON, its
// content hash, backups and older copies of the app are untouched by it. Erase all my data
// removes this database too (src/core/erase-all.js APP_DATABASES).
//
// `store` is the same get/put/delete/keys store src/song/library.js uses
// (indexedDbStore(indexedDB, BACKING_DB) in the browser, memoryStore() in tests).
// Pure apart from that store: no DOM, no clock reads.

import { APP_NAMES } from '../core/app-names.js';
export const BACKING_DB = APP_NAMES.backingsDb;
export const MAX_BACKING_BYTES = 60 * 1024 * 1024;
export const MAX_BACKING_SECONDS = 12 * 60;
const KEY_PREFIX = 'backing:';
const AUDIO_TYPE = /^audio\//;
const AUDIO_EXT = /\.(mp3|wav|wave|ogg|oga|opus|flac|m4a|aac|webm)$/i;

function mb(n) { return Math.round(n / (1024 * 1024)); }

// Checks a picked file before anything is decoded or stored. durationSec is passed once the
// file has been decoded, for the length cap.
export function checkBackingFile(file, { maxBytes = MAX_BACKING_BYTES, maxSeconds = MAX_BACKING_SECONDS } = {}) {
  if (!file || typeof file.size !== 'number') return { ok: false, reasonKey: 'songs.backing.noFile', params: {}, reason: 'No file was picked.' };
  const name = String(file.name || '');
  if (!(AUDIO_TYPE.test(file.type || '') || AUDIO_EXT.test(name))) {
    return { ok: false, reasonKey: 'songs.backing.notAudio', params: { name }, reason: '"' + name + '" is not a recording Band Coach can play. Pick an MP3, WAV, M4A, OGG or FLAC file.' };
  }
  if (file.size <= 0) return { ok: false, reasonKey: 'songs.backing.empty', params: { name }, reason: '"' + name + '" is empty.' };
  if (file.size > maxBytes) return { ok: false, reasonKey: 'songs.backing.tooBig', params: { name, mb: mb(file.size), max: mb(maxBytes) }, reason: '"' + name + '" is too large (' + mb(file.size) + ' MB). The limit is ' + mb(maxBytes) + ' MB.' };
  if (typeof file.durationSec === 'number' && file.durationSec > maxSeconds) {
    return { ok: false, reasonKey: 'songs.backing.tooLong', params: { name, minutes: Math.round(maxSeconds / 60) }, reason: '"' + name + '" is longer than ' + Math.round(maxSeconds / 60) + ' minutes.' };
  }
  return { ok: true };
}

// FNV-1a over the bytes: enough to tell two files apart, never used for security.
export function hashBytes(buf) {
  const u8 = new Uint8Array(buf);
  let h = 0x811c9dc5;
  for (let i = 0; i < u8.length; i++) { h ^= u8[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0') + ':' + u8.length;
}

export function createBackingStore(store) {
  const key = (songId) => KEY_PREFIX + songId;
  return {
    async put(songId, { bytes, name, type, durationSec }) {
      const record = { songId, bytes, name: String(name || 'recording'), type: String(type || ''), durationSec: Number(durationSec) || 0, hash: hashBytes(bytes), alignment: null };
      await store.put(key(songId), record);
      return record;
    },
    async get(songId) {
      const r = await store.get(key(songId));
      return r || null;
    },
    async setAlignment(songId, alignment) {
      const r = await store.get(key(songId));
      if (!r) throw new Error('This song has no backing track.');
      await store.put(key(songId), { ...r, alignment });
    },
    async remove(songId) {
      await store.delete(key(songId));
    },
    async ids() {
      return (await store.keys()).filter((k) => String(k).startsWith(KEY_PREFIX)).map((k) => String(k).slice(KEY_PREFIX.length));
    },
  };
}
