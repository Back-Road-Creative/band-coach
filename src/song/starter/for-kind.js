// The built-in songs an instrument lists, in Songs' order: the drum kit gets the practice grooves;
// any other instrument the tunes that fit it, the chord charts, then the rest with notAll set.
// Shared by Songs' song list (src/ui/songs.js refreshList) and Play Along's backing-track picker.
import { starterSongs, starterGrooves, startersFor } from './index.js';

export function startersForKind(kind, instruments) {
  if (kind === 'drum-kit') return starterGrooves.map((song) => ({ song, notAll: false }));
  const inst = instruments.find((i) => i.id === kind);
  if (!inst) return starterSongs.map((song) => ({ song, notAll: false }));
  const r = startersFor(inst);
  return [
    ...r.fits.map((song) => ({ song, notAll: false })),
    ...r.chords.map((song) => ({ song, notAll: false })),
    ...r.others.map((song) => ({ song, notAll: true })),
  ];
}
