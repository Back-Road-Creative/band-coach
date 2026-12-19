// Backing recordings in a backup file (opt-in, "Include backing recordings"). Each recording from
// the bandcoach-backings database (src/song/backing-store.js) is written as base64 with its name,
// type, length, hash and line-up; restoring checks the bytes against that hash before keeping
// them, so a damaged copy is refused rather than kept. No DOM: the store is handed in.
import { hashBytes } from '../song/backing-store.js';

function toBase64(buf) {
  const u8 = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(text) {
  const s = atob(text);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8.buffer;
}

// Every recording that fits in budgetBytes (counted as written into the file), in song-id order.
export async function collectBackings(store, budgetBytes) {
  const items = [];
  let used = 0;
  let leftOut = 0;
  for (const songId of (await store.ids()).sort()) {
    const r = await store.get(songId);
    if (!r || !r.bytes) continue;
    const item = { songId, name: r.name, type: r.type, durationSec: r.durationSec, hash: r.hash, alignment: r.alignment || null, data: toBase64(r.bytes) };
    const size = JSON.stringify(item).length + 1;
    if (used + size > budgetBytes) { leftOut++; continue; }
    used += size;
    items.push(item);
  }
  return { items, leftOut };
}

// Puts each recording back under its song when its bytes match its hash. Returns how many were refused.
export async function restoreBackings(store, items) {
  let refused = 0;
  for (const item of items) {
    let bytes;
    try { bytes = fromBase64(String(item.data || '')); } catch (e) { refused++; continue; }
    if (!item.songId || hashBytes(bytes) !== item.hash) { refused++; continue; }
    await store.put(item.songId, { bytes, name: item.name, type: item.type, durationSec: item.durationSec });
    if (item.alignment && typeof item.alignment === 'object') await store.setAlignment(item.songId, item.alignment);
  }
  return { refused };
}
