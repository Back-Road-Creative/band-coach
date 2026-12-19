// The verdict for `--smoke-test` launches (see main.js and the "launch the
// packaged app" step in .github/workflows/store-package.yml). Pure and
// Electron-free so it is unit-tested without a Windows box
// (tests/unit/store-launch-smoke.test.mjs).
'use strict';

const SMOKE_FLAG = '--smoke-test';

// Run in the loaded page with a user gesture: the same call the app's Connect
// button makes, so the shell's permission handlers answer it for real.
const MIDI_PROBE = `Promise.race([
  navigator.requestMIDIAccess().then((a) => 'ok, inputs ' + a.inputs.size, (e) => e.name + ': ' + e.message),
  new Promise((resolve) => setTimeout(() => resolve('no answer'), 15000)),
])`;

// Run in the loaded page: 5 s of synthetic stereo (two tones each side plus a
// burst of noise twice a second) through window.bandCoachSeparator, the same
// bridge the page uses, so preload, IPC, the main-process gate, the utility
// process, onnxruntime-node and the four real models all take part. Answers
// the null test: kept + muted against the input, in dB.
const SEPARATION_PROBE = `(async () => {
  const api = window.bandCoachSeparator;
  if (!api) return { ok: false, code: 'no bridge' };
  const sr = 44100, n = 5 * sr;
  const left = new Float32Array(n), right = new Float32Array(n);
  let s = 1;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const burst = i % 22050 < 2000 ? 0.5 * (s / 4294967296 - 0.5) : 0;
    const t = i / sr;
    left[i] = 0.3 * Math.sin(2 * Math.PI * 110 * t) + 0.2 * Math.sin(2 * Math.PI * 440 * t) + burst;
    right[i] = 0.3 * Math.sin(2 * Math.PI * 165 * t) + 0.15 * Math.sin(2 * Math.PI * 660 * t) + burst;
  }
  let progress = 0;
  const off = api.onProgress(() => { progress++; });
  const t0 = Date.now();
  let res;
  try {
    res = await api.start({ left, right, sampleRate: sr, mute: ['drums'], wantMuted: true });
  } finally {
    off();
  }
  if (!res || !res.ok) return { ok: false, code: res && res.code };
  let num = 0, den = 0;
  const parts = [[res.left, res.muted.left, left], [res.right, res.muted.right, right]];
  for (const [kept, muted, input] of parts) {
    for (let i = 0; i < n; i++) {
      const d = kept[i] + muted[i] - input[i];
      num += d * d;
      den += input[i] * input[i];
    }
  }
  return { ok: true, nullDb: 10 * Math.log10(num / den + 1e-30), progress, seconds: (Date.now() - t0) / 1000 };
})()`;

// Run in the loaded page after SEPARATION_PROBE: the longest song the gate
// allows (12 minutes of 44.1 kHz stereo) through the same bridge, muting the
// drums. Proves a full-length job completes on Windows and comes back at full
// length; main.js samples the memory of every app process while it runs
// (peakMB), so a song that would exhaust a PC's memory fails here first.
const LONG_PROBE = `(async () => {
  const api = window.bandCoachSeparator;
  if (!api) return { ok: false, code: 'no bridge' };
  const sr = 44100, n = 12 * 60 * sr;
  const left = new Float32Array(n), right = new Float32Array(n);
  let s = 7;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const burst = i % 22050 < 2000 ? 0.4 * (s / 4294967296 - 0.5) : 0;
    left[i] = 0.25 * Math.sin(i * 0.0157) + burst;
    right[i] = 0.25 * Math.sin(i * 0.0235) + burst;
  }
  const t0 = Date.now();
  const res = await api.start({ left, right, sampleRate: sr, mute: ['drums'], wantMuted: false });
  if (!res || !res.ok) return { ok: false, code: res && res.code };
  const samples = res.left.length === res.right.length ? res.left.length : -1;
  return { ok: true, seconds: (Date.now() - t0) / 1000, samples, expected: n };
})()`;

// Peak memory (MB, all app processes together, working set) the 12-minute run
// may use. First Windows measurement (2026-12-19, GitHub windows runner, store-
// package run 50531808703): 3,183 MB peak, 28.5 s. The ceiling is that plus
// about half; a change that needs more fails the package job.
const LONG_PEAK_MB_CEILING = 4800;

function longPassed(long) {
  return Boolean(
    long &&
      typeof long === 'object' &&
      long.ok === true &&
      long.samples === long.expected &&
      typeof long.peakMB === 'number' &&
      Number.isFinite(long.peakMB) &&
      long.peakMB <= LONG_PEAK_MB_CEILING
  );
}

// S1 (real song): when BC_SMOKE_SONG names a WAV, main.js separates it through
// the separator service and writes what was kept and what was muted next to
// the report. It must finish and come back at full length; how good it is is
// scored outside the app (scripts/s1-score.mjs).
function songPassed(song) {
  return Boolean(song && typeof song === 'object' && song.ok === true && song.samples === song.expected && song.expected > 0);
}

// The separation ran, reported progress, and its parts sum back to the input
// below -90 dB.
function separationPassed(separation) {
  return Boolean(
    separation &&
      typeof separation === 'object' &&
      separation.ok === true &&
      typeof separation.nullDb === 'number' &&
      Number.isFinite(separation.nullDb) &&
      separation.nullDb < -90 &&
      separation.progress >= 1
  );
}

// Permission was granted when the request resolved, or when it got past the
// permission stage and found no MIDI service (InvalidStateError: a machine's
// problem, not the shell's). A refusal, no answer, or a probe that never ran is
// a failure.
function midiWasGranted(midi) {
  return typeof midi === 'string' && /^(ok\b|InvalidStateError\b)/.test(midi);
}

// 0 only when the page finished loading, nothing failed to load, the
// renderer never went away, the page logged no errors, the shell granted MIDI,
// a separation through the real models passed its null test, and the 12-minute
// run completed at full length under the memory ceiling.
function smokeExitCode({ loaded, failedLoad, rendererGone, pageErrors, midi, separation, long, songRequested, song }) {
  if (rendererGone) return 3;
  if (failedLoad) return 2;
  if (!loaded) return 4;
  if (pageErrors && pageErrors.length) return 5;
  if (!midiWasGranted(midi)) return 6;
  if (!separationPassed(separation)) return 7;
  if (!longPassed(long)) return 8;
  if (songRequested && !songPassed(song)) return 9;
  return 0;
}

module.exports = { SMOKE_FLAG, MIDI_PROBE, SEPARATION_PROBE, LONG_PROBE, LONG_PEAK_MB_CEILING, separationPassed, longPassed, songPassed, smokeExitCode };
