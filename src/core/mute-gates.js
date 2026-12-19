// Gap 1 "Mute a part": pure checks around the Windows app's separator (window.bandCoachSeparator).
export const MUTE_PARTS = ['drums', 'bass', 'vocals', 'other'];
export const MUTE_RATE = 44100;
const MAX_SEC = 12 * 60;

// 'mute' (controls), 'elsewhere' (a line pointing at the Windows app) or null (switched off).
export function muteOffer(on, bridge) {
  if (!on) return null;
  return bridge && typeof bridge.start === 'function' ? 'mute' : 'elsewhere';
}

const ERR = { 'model-missing': 'model', 'model-hash': 'model', busy: 'busy' };
export function muteErrorKey(code) {
  if (code === 'too-long') return 'songs.backing.tooLong';
  if (code === 'cancelled') return 'songs.mute.cancelled';
  return 'songs.mute.err.' + (ERR[code] || 'failed');
}

// null when the run may start; else { key, params }. freeBytes NaN = the browser gave no estimate.
export function muteProblem({ parts, durationSec, freeBytes, needBytes }) {
  if (!parts.length) return { key: 'songs.mute.pickPart', params: {} };
  if (parts.length >= MUTE_PARTS.length) return { key: 'songs.mute.keepOne', params: {} };
  if (durationSec > MAX_SEC) return { key: 'songs.backing.tooLong', params: { minutes: MAX_SEC / 60 } };
  if (freeBytes < needBytes) return { key: 'songs.mute.noRoom', params: { mb: Math.ceil(needBytes / 1048576) } };
  return null;
}

// The kept stereo as mono for the WAV encoder; at half rate if 44.1 kHz would pass maxBytes.
export function keptMono(left, right, rate, maxBytes) {
  const half = 44 + left.length * 2 > maxBytes;
  const step = half ? 2 : 1;
  const pcm = new Float32Array(Math.floor(left.length / step));
  for (let i = 0; i < pcm.length; i++) {
    let s = 0;
    for (let k = 0; k < step; k++) s += left[i * step + k] + right[i * step + k];
    pcm[i] = s / (2 * step);
  }
  return { pcm, rate: rate / step };
}
