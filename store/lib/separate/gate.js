// What the main process accepts from the page before a separation starts.
// The page is never trusted: audio arrives only as raw samples (equal-length
// Float32Arrays at 44100 Hz, at most 12 minutes), never as a path or URL; the
// request has exactly the documented keys; one job runs at a time. Pure: no
// Electron.
'use strict';

const { STEMS } = require('./pipeline.js');

const SAMPLE_RATE = 44100;
const MAX_SAMPLES = 12 * 60 * SAMPLE_RATE;
const KEYS = ['left', 'right', 'sampleRate', 'mute', 'wantMuted'];

// IPC hands main a Float32Array from its own realm, but the tag check also
// holds across realms and cannot be faked by a plain object with a length.
function isFloat32Array(x) {
  return ArrayBuffer.isView(x) && Object.prototype.toString.call(x) === '[object Float32Array]';
}

function isPlainObject(x) {
  if (x === null || typeof x !== 'object' || Array.isArray(x)) return false;
  const proto = Object.getPrototypeOf(x);
  // Object.prototype of any realm (IPC may deliver from another) has a null
  // prototype; a class instance's prototype does not.
  return proto === null || Object.getPrototypeOf(proto) === null;
}

function allFinite(a) {
  for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false;
  return true;
}

const BAD = Object.freeze({ ok: false, code: 'bad-input' });
const TOO_LONG = Object.freeze({ ok: false, code: 'too-long' });

function validateStartRequest(req) {
  if (!isPlainObject(req)) return { ...BAD };
  const keys = Object.keys(req);
  if (keys.length !== KEYS.length || !KEYS.every((k) => keys.includes(k))) return { ...BAD };
  const { left, right, sampleRate, mute, wantMuted } = req;
  if (!isFloat32Array(left) || !isFloat32Array(right)) return { ...BAD };
  if (left.length !== right.length || left.length < 1) return { ...BAD };
  if (sampleRate !== SAMPLE_RATE) return { ...BAD };
  if (!Array.isArray(mute) || mute.length < 1 || mute.length > STEMS.length - 1) return { ...BAD };
  if (!mute.every((s) => typeof s === 'string' && STEMS.includes(s))) return { ...BAD };
  if (new Set(mute).size !== mute.length) return { ...BAD };
  if (typeof wantMuted !== 'boolean') return { ...BAD };
  if (left.length > MAX_SAMPLES) return { ...TOO_LONG };
  if (!allFinite(left) || !allFinite(right)) return { ...BAD };
  return { ok: true, value: { left, right, mute: [...mute], wantMuted } };
}

function createJobLock() {
  let running = false;
  return {
    get busy() { return running; },
    acquire() {
      if (running) return false;
      running = true;
      return true;
    },
    release() { running = false; },
  };
}

module.exports = { validateStartRequest, createJobLock, SAMPLE_RATE, MAX_SAMPLES, KEYS };
