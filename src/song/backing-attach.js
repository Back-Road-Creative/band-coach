// The one path that keeps a recording as a song's backing track (Gap 2), shared by Songs
// ("Add backing track", src/ui/songs/backing-ui.js) and Play Along ("Use as a song's backing
// track", src/ui/playalong.js). Every check runs before anything is stored -- the file
// (type, size, length) and whether the chart lines up with the recording -- and a refusal stores
// nothing. The caller has already decoded the recording and found its beats.
import { checkBackingFile } from './backing-store.js';
import { alignChartToRecording } from './backing-align.js';

export async function attachBacking(backings, song, { bytes, name, type, durationSec, beats, downbeats }) {
  const file = checkBackingFile({ name, type, size: bytes ? bytes.byteLength : 0, durationSec });
  if (!file.ok) return file;
  const alignment = alignChartToRecording({ song, beats, downbeats, anchors: [] });
  if (!alignment.ok) return alignment;
  await backings.put(song.id, { bytes, name, type, durationSec });
  await backings.setAlignment(song.id, { beats, downbeats, anchors: [] });
  return { ok: true, alignment };
}
