import { collectBackings, restoreBackings } from './backup-backings.js';

// Backup save/restore decisions, with no DOM: the caller does the Blob/anchor download, the FileReader and
// the confirm(), and hands in the stores and callbacks; these functions return what to say.

// The song store opens lazily, so a blocked or broken IndexedDB surfaces here, not when the library is made:
// the progress is still exported, and `songsMissing` lets backupSaveOutcome say the songs are not in the file.
//
// includeBackings ("Include backing recordings (larger file)"): the songs' backing recordings from
// backings() go in too, as many as keep the file under maxBytes (the restore limit); `backingsLeftOut`
// counts the rest so backupSaveOutcome can say so. Without it the file is exactly as before.
export async function exportBackup({ library, exportProgressFile, db, appVersion, now, backings, includeBackings = false, maxBytes = Infinity }) {
  let songs = [], songsMissing = false;
  try { songs = await library().exportAll(); } catch (e) { songsMissing = true; }
  const env = exportProgressFile(db, { appVersion, now, songs });
  if (songsMissing) Object.defineProperty(env, 'songsMissing', { value: true });
  if (includeBackings && backings) {
    let picked = { items: [], leftOut: 0 };
    // Room left once the rest of the file is written, less a margin for the field itself.
    try { picked = await collectBackings(backings(), maxBytes - JSON.stringify(env).length - 64); } catch (e) { picked = { items: [], leftOut: 0 }; }
    env.backings = picked.items;
    if (picked.leftOut) Object.defineProperty(env, 'backingsLeftOut', { value: picked.leftOut });
  }
  return env;
}

// What a finished save means. A file over maxBytes would be refused by restore, so it must not count as a backup made.
export function backupSaveOutcome(env, size, maxBytes) {
  const tooLarge = size > maxBytes;
  if (!tooLarge && !env.songsMissing && env.backingsLeftOut) return { counted: true, messageId: 'backup.savedBackingsLeftOut', params: { count: env.backingsLeftOut } };
  return { counted: !tooLarge, messageId: tooLarge ? 'backup.savedTooLarge' : env.songsMissing ? 'backup.savedNoSongs' : 'backup.saved' };
}

// Restores a parsed backup (or text, parsed here). Returns { ret, say, undo }: ret is what the caller returns,
// say = { id, params? } the line to speak, undo = the profile to put back on Undo (null unless the restore landed).
// snapshot() must return the live profile as it is now, current instrument included; applyProfile/writeDB act on it.
// backings() is the song recordings store; recordings in the file go back under their songs first
// (a copy whose bytes no longer match its hash is refused and counted), then the profile.
export async function restoreBackup(textOrChecked, { library, importProgressFile, snapshot, applyProfile, writeDB, en, backings }) {
  const result = typeof textOrChecked === 'string' ? importProgressFile(textOrChecked) : textOrChecked; // a pre-checked result: parsed once
  if (!result.ok) return { ret: result, say: { id: result.errorId }, undo: null };
  // The songs go first because that is the store that can fail (e.g.
  // IndexedDB unavailable): if it does, nothing about the live profile
  // has changed yet, so there is nothing to roll back. Only once the
  // songs are safely in does this replace DB, prefs, theme and mod.
  let songsFailed = 0;
  if (Array.isArray(result.songs) && result.songs.length) {
    try { songsFailed = (await library().importAll(result.songs)).failed; }
    catch (e) { return { ret: { ok: false, error: en['backup.err.songsNotStored'] }, say: { id: 'backup.err.songsNotStored' }, undo: null }; }
  }
  let backingsRefused = 0;
  if (Array.isArray(result.backings) && result.backings.length && backings) {
    try { backingsRefused = (await restoreBackings(backings(), result.backings)).refused; } catch (e) { backingsRefused = result.backings.length; }
  }
  const before = snapshot();
  applyProfile(result.db);
  if (!writeDB()) return { ret: { ok: false, error: en['backup.err.notSaved'] }, say: { id: 'backup.err.notSaved' }, undo: null };
  const say = songsFailed ? { id: 'backup.restoredSongsFailed', params: { count: songsFailed } }
    : backingsRefused ? { id: 'backup.restoredBackingsRefused', params: { count: backingsRefused } }
    : { id: 'backup.restored' };
  return { ret: result, say, undo: before };
}
