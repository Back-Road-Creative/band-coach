// Checks run before a song lesson plays a backing recording (Gap 2). Pure: every reading is a
// parameter, so these run under plain `node --test`.
import { tickToRecordingSec } from '../song/backing-align.js';

// The backing starts at a conservative level (headphones, hearing safety) and fades in.
export const BACKING_DEFAULT_LEVEL = 0.4;
export const BACKING_FADE_SEC = 0.03;

// A stable key for the output device sound is going to, so timing calibration is asked for
// again when the learner switches from speakers to Bluetooth headphones (and back).
// devices: navigator.mediaDevices.enumerateDevices(); sinkId: AudioContext.sinkId ('' = default).
export function outputDeviceKey(devices, sinkId) {
  const id = sinkId || 'default';
  const out = (Array.isArray(devices) ? devices : []).find((d) => d && d.kind === 'audiooutput' && d.deviceId === id);
  if (!out) return 'default';
  return out.groupId || out.label || (id === 'default' ? 'default' : id);
}

export function needsCalibration(saved, deviceKey) {
  return !(saved && Number.isFinite(saved[deviceKey]));
}

function median(xs) {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// quiet: mic RMS readings with nothing playing; during: readings while the backing plays;
// judgingGate: the level the mic judge listens from (api.gates().pitch). Bleed = the mic hears
// the track above what it would judge, and clearly above the room.
export function bleedVerdict({ quiet, during, judgingGate }) {
  const q = median(quiet || []);
  const d = median(during || []);
  if (!Number.isFinite(q) || !Number.isFinite(d)) {
    return { ok: false, message: 'Band Coach could not check whether the microphone hears the track. Connect the microphone and try again.' };
  }
  if (d >= judgingGate && d > q * 2) {
    return { ok: false, message: 'The microphone can hear the track, so it would be scored as your playing. Use headphones, or turn the track down and check again.' };
  }
  return { ok: true, message: null };
}

// Which stretch of the recording a step plays: from the step's origin to its end tick, at the
// step's speed (1 = full, 0.55 = the slow step).
export function backingSegment({ alignment, originTick, endTick, scale, ppq = 480 }) {
  return {
    fromSec: tickToRecordingSec(alignment, originTick, ppq),
    toSec: tickToRecordingSec(alignment, endTick, ppq),
    rate: scale,
  };
}

// Slider position (0..1) to gain: a squared curve, so the low end moves gently.
export function levelToGain(level) {
  const l = Math.max(0, Math.min(1, Number(level) || 0));
  return l * l;
}
