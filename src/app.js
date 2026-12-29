import { judgePitch, OCTAVE_POLICY } from './core/judge.js';
import { beatTimes, beatAt, sweepAt, drumRings, clicksThrough, cueClock } from './core/beat-cues.js';
import { createDeafWindow } from './audio/deaf-window.js';
import { exportProgress as exportProgressFile, importProgress as importProgressFile, migrate as migrateDB, MAX_IMPORT_BYTES } from './core/progress-file.js';
import { checkFileSize } from './ui/songs/import-route.js';
import { safeSet, safeGet, getStorage, crossTabCheck, readRaw } from './core/storage.js';
import { sanitizeDB as sanitizeDBCore } from './core/sanitize-db.js';
import { startCapture, captureNote, fitToRange, rangeKeys, sanitizeRanges } from './core/midi-range.js';
import { createLibrary, indexedDbStore, memoryStore } from './song/library.js';
import { captureToSong } from './song/capture.js';
import { toAudioTime, judgeTap, medianLatency } from './core/timing.js';
import { tuneDrift } from './core/tune-drift.js';
import { DEFAULT_STABILITY_DAYS, MIN_STABILITY_DAYS, MAX_STABILITY_DAYS, GRADE, retrievability, review, due, migrateItem, mastered } from './core/srs.js';
import { handsTogetherById, handsModeFromId, fingeringLabel, bothUnlocked, effectiveHands, prepLine, HANDS_TOGETHER_EXERCISES, isTimedPairId, PAIR_ONSET_TOL_MS, PAIR_RELEASE_TOL_MS, isStagedPairId, handsStageFromId, heldBassMelody, SPLIT_MID_TOL_RATIO, POSITION_SHIFT_SEMITONES, HANDS_POSITION_EXERCISES, positionPrepLine } from './core/hands-together.js';
import { step as stepHandsTogether } from './core/hands-together-stage.js';
import { createMidiParser, createHitGuard, describeOutputs, scheduleSong, playOnOutput } from './core/midi.js';
import { createMidiOutPlayer } from './core/midi-out-player.js';
import { exportBackup, backupSaveOutcome, restoreBackup } from './core/backup.js';
import { createBackingStore, BACKING_DB } from './song/backing-store.js';
import { createNoteState } from './core/note-state.js';
import { PCKEYS } from './core/pckeys.js';
import { createTeardown } from './core/session-teardown.js';
// Merge slots: a unit in flight adds its imports by replacing ONLY its own
// slot line, so parallel branches never edit adjacent lines.
import { recordError, getErrors, persistErrors } from './core/error-log.js';
import { resolveAppVersion, DEV_VERSION } from './core/version.js';
import { eraseAll } from './core/erase-all.js';
import { APP_NAMES, PREVIEW } from './core/app-names.js';
import { checkForUpdate, FALLBACK_DOWNLOAD_URL } from './core/update-check.js';
import { requestKeep, readKeep } from './core/storage-keep.js';
import { copyAgeDays } from './core/copy-age.js';
import { watchForInstall } from './core/install-offer.js';
import { setNoteNaming, name as noteNameFor } from './core/note-names.js';
import { freqToMidi, midiToFreq, sanitizeA4, setReferencePitch, referencePitch } from './core/pitch.js';
import { t, t as tl, en, setLocale, LOCALES } from './core/i18n.js';
import { micErrorMessage } from './core/mic-error.js';
import { CLEF_PATHS } from './notation/glyphs.js';
import { yin } from './audio/yin.js';
import { createPitchNode } from './audio/pitch-worklet.js';
//
import { PLUCK_RISE, PLUCK_RISE_FRAMES, PLUCK_RISE_MAX_DT, PITCH_GAP_SEC, gatesFor, meterLevel, releaseFloor, classifyRoomCheck, ROOM_CHECK_VERSION, MIN_FLOOR, QUIET_RELEASE_SEC, ringBefore } from './audio/levels.js';
import { diagnoseInput, stepDiagnosis, heardNote } from './audio/input-diagnosis.js';
import { createOnsetDetector } from './audio/onset.js';
import { createDrumClassifier } from './audio/drum-classify.js';
//
import { chroma, judgeChord } from './audio/chords.js';
//
import { makeGrid, scoreTake, tempoLadder, noteMark } from './core/groove.js';
import { stepTuner } from './core/tuner.js';
import { wrongNoteHint, writtenMidi, midiShift, midiShiftHint, SHIFT_RUN } from './core/wrong-note.js';
import { shouldReveal, promptFor, hintFor as coreHintFor } from './core/reveal.js';
import { gradeOutcome } from './core/grade-outcome.js';
import { makeEvent, validateEvent, boundEvents } from './core/learning-events.js';
import { planSession, describePlan, describeWhy, nextPlanStep } from './core/curriculum.js';
import { sanitizeReviewQueue } from './core/teaching.js';
//
import * as RHY from './core/rhythm.js';
//
import { forInstrument } from './notation/for-instrument.js';
import { drawPrimitives } from './notation/draw-canvas.js';
import { byId as instrumentById } from './instruments/index.js';
import { capabilityFor, capabilityChipKeys } from './instruments/capability.js';
import { rangeForInstrument, FALLBACK_RANGE, frameSizeForInstrument } from './audio/range.js';
import { renderVoice } from './audio/voices.js';
import { layoutFor as harpLayoutFor } from './instruments/how/harmonica.js';
import { pieceForMidi, padBleeds, kitRepeatStep, kitRepeatFor, KIT_MAX_TRIES } from './instruments/drum-kit.js';
import { DRUM, DRUMS, MIC_KINDS } from './core/drum-table.js';
import { judgeKitBar, kitOnsetVerdict } from './core/kit-judge.js';
import { stringIndexOf, stringItemTarget, rowFromTop, stringLabel, flipX } from './core/strings.js';
import { HIT_MS, HIT_MS_TIGHT, timingVerdict } from './core/timing-windows.js';
import { VERDICTS } from './core/verdicts.js';
import { renderKitSetup, LEARN_QUIET_MS } from './ui/kit-setup.js';
import { kitNoteFor, deviceKey, hatSharedNote, hatPartner, pedalCc4Only, isMidiKit, sanitizeKitPrefs, kitLearned } from './instruments/how/kit-presets.js';
import { kitFrame, kitRegions, kitLayout, kitLines, pieceIcon, pieceAt, THRONE } from './instruments/how/drum-kit.js';
import { layoutPercussionMeasure } from './notation/percussion.js';
import { songFor, KBD_SONG_SKILL_MAP } from './instruments/kbd-songs.js';
import { buildMods } from './instruments/mods.js';
import { tunerTunings, howKindFor } from './instruments/how-kind.js';
import { itemReview, contentRev } from './instruments/review-ledger.js';
import { isReviewCurrent } from './instruments/review.js';
import { starterSongs } from './song/starter/index.js';
import { pathwayState } from './core/pathway.js';
import { reviewItems as kbdPathwayOutcomes, outcomeReviewed } from './instruments/kbd-pathway.js';
import { firstWeekFor } from './instruments/first-week.js';
// slot:import:notation-wire
//
// slot:import:a11y
import { describeTask } from './ui/describe.js';
import { createWakeLock } from './ui/wake-lock.js';
import { createFocusTrap } from './ui/dialog-focus.js';
import { createPanels, sanitizePanelData } from './ui/panels.js';
import { estimateRange, classify, exerciseRangeFor, tonicFromRange } from './instruments/how/voice-range.js';
//
//
// slot:import:w-songs
import { register as registerSongs, forwardNote as forwardSongNote, forwardNoteAt as forwardSongNoteAt, requestOpenSong, recordStartSec as songsRecordStartSec, practisingKit as songsPractisingKit, handsFree as songsHandsFree, forwardStrumAt as songsStrumAt, kitChanged as songsKitChanged } from './ui/songs.js';
import { itemIdForMidi } from './ui/songs/mastery.js';
import { __setDebugFrames as __editorSetDebugFrames, __isRecording as __editorIsRecording } from './ui/songs/record-door.js';
import { register as registerEditor, __getDebugSong } from './ui/editor.js';
//
//
import { registerEar, __earTestHook } from './ui/ear.js';
import { registerMetronome } from './ui/metronome.js';
//
//
import { register as registerTheory, currentLessonQuestion as theoryCurrentQuestion } from './ui/theory.js';
//
//
import { registerHistory } from './ui/history.js';
import { createNoticeGate, buildDiagnostics } from './core/diagnostics.js';
import { watchForUpdate } from './core/update-watch.js';
//
import { registerFingerings, renderHowInline } from './ui/fingerings.js';
import { instrumentSetup } from './ui/fingerings/setup.js';
import { barLayout, barRows } from './instruments/how/mallet.js';
import { keyLayout } from './instruments/how/keyboard.js';
//
//
import { register as registerPlayalong } from './ui/playalong.js';
import { register as registerPathway } from './ui/pathway.js';
// Last on purpose: every module the Run sheet uses is already imported above, so adding it moves nothing in a release build.
import { mountRunSheet } from './ui/run-sheet.js';
//
//
// slot:import:w-fixes
//
//

(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const errorGate = createNoticeGate();
  // Same-tab only: the error notice asks for a reload, and Copy diagnostics after it must still list what went wrong.
  try { persistErrors(window.sessionStorage, APP_NAMES.errorsKey); } catch (e) {}
  function noteFault(where, err) { try {
    recordError(where, err); if (!errorGate.allow(Date.now()) || $('errorNotice')) return;
    document.body.insertAdjacentHTML('afterbegin', '<div id="errorNotice" class="backup-nudge" role="alert"><span>' + t('error.generic') + '</span><button class="small">' + t('side.backupDismiss') + '</button></div>');
    $('errorNotice').lastChild.onclick = () => $('errorNotice').remove();
  } catch (e) {} }
  ['error', 'unhandledrejection'].forEach(k => window.addEventListener(k, ev => noteFault(k, ev.error || ev.reason || ev.message)));
  // Static page labels: every element src/index.html marks with data-i18n="id"
  // gets its textContent set from t(id) once at startup, so the shipped copy
  // comes from the same English table as the strings app.js writes itself
  // (see src/core/i18n.js). i18n.js stays DOM-free by design, so the walk
  // lives here; the English text is left in the HTML too as the pre-JS/no-JS
  // fallback, and this only overwrites it with the identical string today.
  function applyStaticLabels(root) { root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.getAttribute('data-i18n')); }); }
  // The language (DB.prefs.locale; English is the only one, src/core/i18n.js LOCALES) is applied at start-up and after a restore: t(), <html lang>, the static labels and the nav landmark name.
  function applyLocale(code) { setLocale(code); document.documentElement.lang = code; applyStaticLabels(document); $('mainNav').setAttribute('aria-label', t('nav.label')); $('playBtn').textContent = t(!sess ? 'stage.start' : paused ? 'stage.resume' : 'stage.pause'); if (!$('settingsView').hidden) { refreshKeepStatus(); refreshCopyAge(); } }
  const deafWindow = createDeafWindow({ now: () => performance.now() });
  // ---------- accessibility: wake lock, dialog focus, reduced motion ----------
  const wakeLock = createWakeLock();
  let reducedMotion = false;
  try {
    const rmQuery = matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion = rmQuery.matches;
    rmQuery.addEventListener('change', (ev) => { reducedMotion = ev.matches; });
  } catch (e) {}
  // ---------- music helpers ----------
  const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const SOLFA = { 0: 'Do', 2: 'Re', 4: 'Mi', 5: 'Fa', 7: 'Sol', 9: 'La', 11: 'Ti', 12: 'high Do' };
  const pc = m => ((Math.round(m) % 12) + 12) % 12;
  const nname = (m, oct) => noteNameFor(m, oct);
  const mfreq = m => midiToFreq(m, referencePitch());
  const fmidi = f => freqToMidi(f, referencePitch());
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const c01 = x => clamp(x, 0, 1);
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
  const median = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
  const CHORDS = { C: [0, 4, 7], F: [5, 9, 0], G: [7, 11, 2], Am: [9, 0, 4], Dm: [2, 5, 9], Em: [4, 7, 11], D: [2, 6, 9], A: [9, 1, 4], E: [4, 8, 11], G7: [7, 11, 2, 5] };
  const CHORD_NAMES = { C: 'C major', F: 'F major', G: 'G major', Am: 'A minor', Dm: 'D minor', Em: 'E minor', D: 'D major', A: 'A major', E: 'E major', G7: 'G seventh' };
  const INTERVALS = { 1: 'Minor second', 2: 'Major second', 3: 'Minor third', 4: 'Major third', 5: 'Perfect fourth', 6: 'Tritone', 7: 'Perfect fifth', 8: 'Minor sixth', 9: 'Major sixth', 10: 'Minor seventh', 11: 'Major seventh', 12: 'Octave' };
  const QUALS = { maj: ['Major chord', [0, 4, 7]], min: ['Minor chord', [0, 3, 7]], dim: ['Diminished chord', [0, 3, 6]], aug: ['Augmented chord', [0, 4, 8]], dom7: ['Dominant seventh', [0, 4, 7, 10]], maj7: ['Major seventh chord', [0, 4, 7, 11]], min7: ['Minor seventh chord', [0, 3, 7, 10]] };
  const CELLS = { q: { b: 1, on: [0], say: 'quarter note' }, ee: { b: 1, on: [0, 0.5], say: 'two eighths' }, h: { b: 2, on: [0], say: 'half note' }, qr: { b: 1, on: [], say: 'quarter rest' }, ssss: { b: 1, on: [0, 0.25, 0.5, 0.75], say: 'four sixteenths' }, dqe: { b: 2, on: [0, 1.5], say: 'dotted quarter, eighth' }, ree: { b: 1, on: [0.5], say: 'eighth rest, eighth' }, ess: { b: 1, on: [0, 0.5, 0.75], say: 'eighth, two sixteenths' }, sse: { b: 1, on: [0, 0.25, 0.5], say: 'two sixteenths, eighth' }, eqe: { b: 2, on: [0, 0.5, 1.5], say: 'eighth, quarter, eighth' } };

  // ---------- audio ----------
  let actx = null, micStream = null, anTime = null, anFreq = null, micReady = false, micHideReleased = false, testNodes = [];
  let gates = gatesFor(null), micDevices = [];
  // Counts ticks of the pitch-analysis setInterval (below) where the buffer
  // it read actually carried signal, not silence or a freshly-connected
  // AnalyserNode's zero-padding. micReady flips true (and #ioBtn.hidden with
  // it) synchronously, BEFORE any synthetic audio has flowed through the
  // analyser (testSource() wires it and sets micReady, then only afterwards
  // starts the oscillators) -- so a test that starts asserting on pitch the
  // moment #ioBtn hides can land inside that ~85ms (fftSize/sampleRate)
  // window and see a corrupted/zero yin() result. This counter is the
  // evidence a test can wait on instead: exposed read-only via __coach.
  let audioHeardTicks = 0;
  // AUDIO_HEARD_RMS_FLOOR: silence/zero-padding reads as rms === 0 exactly
  // (a zeroed Float32Array), and the default uncalibrated pitch gate
  // (DEFAULT_GATES.pitch, src/audio/levels.js) is 0.008 -- 0.02 sits clearly
  // above both, while testSource()'s synthetic tones (oscillator plus
  // 1/h^2 harmonics, summed and only mildly attenuated) read far louder
  // than that in practice, so real test audio never fails this floor.
  const AUDIO_HEARD_RMS_FLOOR = 0.02;
  // Diagnostic snapshot of monoSum()'s routing decision (RMS + gains), read-only, exposed on the debug hook.
  let lastMonoRoute = null;
  // E3: pitch tracking moved off the main thread onto an AudioWorklet
  // (src/audio/pitch-worklet.js) when available; pitchWorkletNode stays null
  // (and listen() below keeps running its setInterval sampling unchanged) on
  // any browser/context where AudioWorklet is missing or fails to load.
  let pitchWorkletNode = null, lastAudioSource = null, lastWorkletPitchAt = 0, pitchWorkletPromise = null, lastWorkletRangeSent = null, lastWorkletFrameSize = null, lastWorkletGateSent = null, lastWorkletMessageAt = 0;
  // VERIFIED DEFECT 1 (mic-gate-and-capture): setting `gates` on the main
  // thread (calibrateNoiseFloor below) used to never reach the worklet's own
  // rmsGate, which was fixed forever at whatever gates.pitch was when
  // ensurePitchWorklet() first built it. This is the ONE place `gates` is
  // reassigned and the worklet told about it, mirroring setMod's existing
  // range/frameSize re-send (see below) -- same port-message shape, same
  // applyGateMessage handler in src/audio/pitch-worklet.js.
  function applyGates(newGates) {
    gates = newGates;
    if (pitchWorkletNode && gates.pitch !== lastWorkletGateSent) { lastWorkletGateSent = gates.pitch; pitchWorkletNode.port.postMessage({ type: 'gate', rmsGate: gates.pitch }); }
  }
  // Returns a promise that resolves once the worklet is wired (or has
  // failed) so a caller that needs the real pipeline settled first — the
  // testPluck() debug hook below, so its synthetic timings are not a race
  // against addModule()'s async load — can await it. Real usage (openMic)
  // fires it without awaiting: nothing about live play depends on the
  // worklet winning the race against the setInterval fallback.
  function ensurePitchWorklet() {
    if (pitchWorkletPromise) return pitchWorkletPromise;
    if (!actx) return Promise.resolve(null);
    const M0 = MODS[mod], range0 = { fmin: (M0 && M0.fmin) || FALLBACK_RANGE.fmin, fmax: (M0 && M0.fmax) || FALLBACK_RANGE.fmax };
    const frameSize0 = frameSizeForInstrument(instrumentById[mod], actx.sampleRate);
    const gate0 = gates.pitch;
    pitchWorkletPromise = createPitchNode(actx, { fmin: range0.fmin, fmax: range0.fmax, rmsGate: gate0, frameSize: frameSize0 }).then(node => {
      pitchWorkletNode = node; lastWorkletRangeSent = range0; lastWorkletFrameSize = frameSize0; lastWorkletGateSent = gate0; lastWorkletMessageAt = now();
      // calibrateNoiseFloor() can finish (or run again) while addModule() was
      // still loading -- gates.pitch may already have moved past what this
      // node was built with by the time the promise settles, in which case
      // applyGates() above found no worklet yet to post to. Catch up here.
      if (gates.pitch !== gate0) { lastWorkletGateSent = gates.pitch; node.port.postMessage({ type: 'gate', rmsGate: gates.pitch }); }
      if (lastAudioSource) lastAudioSource.connect(node);
      const mute = actx.createGain(); mute.gain.value = 0; node.connect(mute); mute.connect(actx.destination); // keeps the worklet in the live render graph without making sound
      node.port.onmessage = ev => {
        lastWorkletMessageAt = now(); // watchdog liveness signal below -- updated regardless of `mod`, so the watchdog reflects the worklet actually running, not whether its output happens to be used right now
        const d = ev.data, M = MODS[mod]; if (!M || !(M.input === 'pluck' || M.input === 'sustain')) return;
        if (!micReady) return; // the mic was released (tab hidden, device unplugged): the source still streams zeros, which diagnoseInput would call a muted mic
        const fr = { rms: d.rms, freq: d.freq && d.clarity > 0.8 ? d.freq : 0, onset: d.onset, clarity: d.clarity }; if (fr.freq) fr.midi = fmidi(fr.freq);
        if (task && cur() && cur().info.kind === 'chord') { const db = new Float32Array(anFreq.frequencyBinCount); anFreq.getFloatFrequencyData(db); fr.chroma = chroma(db, actx.sampleRate); }
        meterUpdate(fr.rms);
        const t = now(), dt = Math.min(0.2, t - (lastWorkletPitchAt || t)); lastWorkletPitchAt = t;
        try { onPitch(fr, dt); } catch (e) { errCount++; recordError('onPitch', e); }
      };
      return node;
    }).catch(() => null);
    return pitchWorkletPromise;
  }
  // WORKLET WATCHDOG (VERIFIED DEFECT 2, mic-gate-and-capture): a processor
  // whose constructor throws surfaces asynchronously -- addModule() still
  // resolves and `new AudioWorkletNode(...)` still succeeds (createPitchNode
  // above), so pitchWorkletNode looks healthy while process() never ran and
  // no message ever arrives. Because pitchWorkletNode is then non-null,
  // listen() below stands down forever -- the fallback is switched off by
  // exactly the failure it exists to cover. A 'processorerror' event is not
  // a usable signal here either (measured against the actual broken build:
  // it never reached the page). The only trustworthy signal is whether
  // frames are actually ARRIVING.
  //
  // Grace period arithmetic: the worklet's process() (src/audio/
  // pitch-worklet.js) posts nothing until its ring buffer fills
  // (this.filled >= this.frameSize), then one message per hop. The largest
  // frameSize any instrument needs (frameSizeForInstrument, src/audio/
  // range.js) is 4096 -- the 5-string bass's open B0 (30.87Hz, ~1785-sample
  // period at 44.1kHz once FRAME_SIZE_MARGIN is applied) is the first note
  // whose period clears 2048's (2048>>1)-1 = 1023-sample search cap, so it
  // doubles to 4096 ((4096>>1)-1 = 2047). Worst-case initial fill is
  // therefore 4096 / 44100 ~= 92.9ms; hop stays 512 regardless of frameSize,
  // so every message after that first one is ~512/44100 ~= 11.6ms apart. 5x
  // the worst-case fill (~465ms) covers a dropped render quantum plus
  // ordinary scheduling jitter without ever tripping on a genuinely live
  // worklet, so the grace period below is 500ms.
  const WORKLET_WATCHDOG_GRACE_S = 0.5;
  const WORKLET_WATCHDOG_POLL_MS = 100;
  function checkWorkletWatchdog() {
    if (!pitchWorkletNode) return;
    if (now() - lastWorkletMessageAt < WORKLET_WATCHDOG_GRACE_S) return;
    const dead = pitchWorkletNode; pitchWorkletNode = null; // listen() below picks up the very next tick of its own setInterval
    try { dead.disconnect(); } catch (e) {} // takes it out of the render graph so a late/queued message can never reach onmessage after this
    recordError('worklet-watchdog', new Error('The pitch worklet produced no frames for ' + WORKLET_WATCHDOG_GRACE_S + 's; switched to the main-thread listener.'));
  }
  setInterval(checkWorkletWatchdog, WORKLET_WATCHDOG_POLL_MS);
  // ensureAudio() CREATES the context, so it belongs on gesture paths only
  // (clicks, key presses, taps): Chrome logs "The AudioContext was not
  // allowed to start" for a context created anywhere else. Handlers that
  // merely bring a learner back (visibilitychange, bfcache pageshow) call
  // resumeAudio(), which wakes a suspended context and never makes one.
  // The OS or browser can stop a context on its own (iOS: a phone call, Siri or
  // an AirPods route change sets 'interrupted' with no visibilitychange), and
  // now() is actx.currentTime, so the exercise would sit frozen and silent.
  // onAudioState says so and pauses; the Resume button (a tap) wakes it.
  // audioParked marks the app's OWN hide/pagehide suspend (teardown above),
  // which is not an interruption and must not raise the pause card.
  let audioParked = false;
  // A closed context can never run again: forget everything built on it (and
  // the mic source wired into it) so the next gesture's ensureAudio() rebuilds.
  // The pitch timers hold the DEAD context's currentTime and the new clock
  // starts near 0, so they are zeroed too: a stale one makes the first mic
  // frame's dt hugely negative, and a silent frame then banks a huge holdFor.
  // (holdFor/wrongFor need no reset: the break nulls the task, and a new task zeroes them.)
  function dropAudio() {
    if (lastAudioSource) { if (lastAudioSource.__monoRouteInterval) clearInterval(lastAudioSource.__monoRouteInterval); try { lastAudioSource.disconnect(); } catch (e) {} }
    if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; micGen++; micHideReleased = true; const pm = $('practiceMeter'); if (pm) pm.hidden = true; }
    lastPitchAt = lastWorkletPitchAt = 0; actx = anTime = anFreq = lastAudioSource = pitchWorkletNode = pitchWorkletPromise = null; micReady = false; ioRefresh();
  }
  function onAudioState(ctx) {
    if (ctx !== actx) return; const st = ctx.state; if (st === 'closed') dropAudio();
    if (st === 'running' || audioParked || document.hidden || !playing) return;
    BREAKS.audio = [t('audio.stoppedTitle'), t('audio.stoppedWhy'), 0]; takeBreak('audio'); coach(t('audio.tapToResume'));
  }
  function ensureAudio() { if (actx && actx.state === 'closed') dropAudio(); if (!actx) { try { const c = actx = new (window.AudioContext || window.webkitAudioContext)(); c.onstatechange = () => onAudioState(c); } catch (e) { actx = null; } } resumeAudio(); return actx; }
  // A resume that is refused, or settles with the context still not running (iOS keeps 'interrupted' through a call), fires no further statechange: say so again rather than leave the learner frozen after their tap.
  function resumeAudio() { const c = actx; if (!c) return; if (c.state === 'closed') { dropAudio(); return; } if (c.state !== 'running') { const again = () => onAudioState(c); try { Promise.resolve(c.resume()).then(again, e => { recordError('audio-resume', e); again(); }); } catch (e) { recordError('audio-resume', e); again(); } } }
  const now = () => actx ? actx.currentTime : performance.now() / 1000;
  // Instrument-family-shaped reference tone (src/audio/voices.js): a
  // pre-rendered buffer, computed by pure JS synthesis, never an embedded
  // recording. `mod` (the active instrument id) selects the family via
  // instrumentById; an instrument this build does not recognise falls back
  // to a plain sustained tone rather than throwing or staying silent. The
  // deaf window is opened for the BUFFER'S OWN length, so it always covers
  // exactly what will actually play, however long that family's tail runs.
  const toneSrcs = new Set(); // reference tones scheduled and not yet ended, so ending a session can cancel the ones still queued
  const toneTrail = []; // a short debug trail of what was scheduled (see the __DEBUG_HOOK__ below), never read by the app
  function tone(m, at, dur, vol) {
    if (!actx) return;
    toneTrail.push({ midi: m, at: at }); if (toneTrail.length > 200) toneTrail.shift();
    const family = instrumentById[mod] && instrumentById[mod].family;
    const samples = renderVoice(family, mfreq(m), actx.sampleRate, dur, vol || 0.22);
    const buffer = actx.createBuffer(1, samples.length, actx.sampleRate);
    buffer.getChannelData(0).set(samples);
    const src = actx.createBufferSource(), v = actx.createGain();
    src.buffer = buffer; v.gain.value = 1; src.connect(v); v.connect(actx.destination);
    src.start(at); toneSrcs.add(src); src.onended = () => toneSrcs.delete(src);
    const seconds = samples.length / actx.sampleRate;
    deafWindow.open(Math.max(0, (at + seconds - now()) * 1000));
  }
  // A synthesized drum for a kit key or click (no samples): kick a 150->50 Hz sine sweep, snare
  // noise plus a 200 Hz body, hi-hats highpassed noise (40 ms closed/pedal, 200 ms open), toms a
  // falling sine, crash and ride long noise. Opens the deaf window for its own length, like click().
  const DRUM_LEN = { kick: 0.12, snare: 0.15, 'hihat-closed': 0.04, 'hihat-pedal': 0.04, 'hihat-open': 0.2, 'tom-high': 0.2, 'tom-mid': 0.2, 'tom-floor': 0.2, crash: 0.8, ride: 0.8 }, TOM_HZ = { 'tom-high': 200, 'tom-mid': 160, 'tom-floor': 110 };
  function drumHit(piece, at) {
    if (!actx || !DRUM_LEN[piece]) return; const len = DRUM_LEN[piece];
    const env = (node, peak) => { const v = actx.createGain(); v.gain.setValueAtTime(peak, at); v.gain.exponentialRampToValueAtTime(0.0001, at + len); node.connect(v); v.connect(actx.destination); };
    const sine = (f0, f1, peak) => { const o = actx.createOscillator(); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); env(o, peak); o.start(at); o.stop(at + len + 0.02); };
    const noise = (peak, hp) => { const n = Math.ceil(actx.sampleRate * len), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const src = actx.createBufferSource(); src.buffer = b; let node = src; if (hp) { node = actx.createBiquadFilter(); node.type = 'highpass'; node.frequency.value = hp; src.connect(node); } env(node, peak); src.start(at); };
    if (piece === 'kick') sine(150, 50, 0.6); else if (piece === 'snare') { noise(0.3); sine(200, 180, 0.2); } else if (TOM_HZ[piece]) sine(TOM_HZ[piece], TOM_HZ[piece] * 0.8, 0.45); else noise(piece === 'crash' || piece === 'ride' ? 0.12 : 0.2, piece === 'crash' || piece === 'ride' ? 5000 : 7000);
    deafWindow.open(Math.max(0, (at + len - now()) * 1000));
  }
  function click(at, accent) { if (!actx) return; const o = actx.createOscillator(), v = actx.createGain(); o.type = 'square'; o.frequency.value = accent ? 1500 : 1000; v.gain.setValueAtTime(0.0001, at); v.gain.exponentialRampToValueAtTime(0.16, at + 0.002); v.gain.exponentialRampToValueAtTime(0.0001, at + 0.05); o.connect(v); v.connect(actx.destination); o.start(at); o.stop(at + 0.06); deafWindow.open(Math.max(0, (at + 0.06 - now()) * 1000)); }

  // ---------- listening: pitch (YIN, src/audio/yin.js) and chord colour (chroma) ----------
  // chroma() moved to src/audio/chords.js (imported above) — it now peels
  // harmonics of a strong peak out of the spectrum before folding to
  // pitch classes, fixing flaw F6 (a single note's own harmonics reading
  // as another note). See that module for detail.
  // VERIFIED DEFECT 3 (mic-gate-and-capture): a guitar/instrument plugged
  // into only one side of a 2-channel audio interface used to be handed to
  // the browser's own default stereo->mono downmix, whatever that happens to
  // be -- measured (headless Chromium, fake device, no channelCount
  // constraint) to SILENCE a signal that exists only on the right channel
  // entirely, not merely halve it. `channelCount: { ideal: 2 }` is an ideal,
  // never `exact`, so no mono-only device is rejected; monoSum() below then
  // sums L+R explicitly in the graph so the app's own behaviour never
  // depends on the browser's implicit downmix.
  //
  // Adaptive mono sum: two hardware behaviours are both real and in tension
  // here -- a genuinely one-sided interface (signal on exactly one channel,
  // silence on the other) and an interface that duplicates one mono
  // capsule's signal onto both channels identically. A FIXED 0.5/0.5 sum
  // fixes the second case perfectly but leaves the first at half a true
  // mono capture's level -- half level on an already-quiet instrument can
  // still sit under the gate, so that "fix" is a defect of its own, not a
  // tradeoff. This routes each case correctly instead of guessing: a brief
  // per-channel RMS reading, taken after a short settle window and then
  // re-checked periodically (a cable can be re-patched mid-session), decides
  // whether one channel is carrying the whole signal (route it alone, at
  // unity gain -- the same level a true mono capture of it would read) or
  // both are carrying comparable energy (average them 0.5/0.5, exactly
  // today's duplicated-mono behaviour, never doubled).
  function monoSum(src) {
    if (!src.channelCount || src.channelCount < 2) return src;
    const splitter = actx.createChannelSplitter(2), sum = actx.createGain(), gL = actx.createGain(), gR = actx.createGain();
    gL.gain.value = 0.5; gR.gain.value = 0.5; // starting point until the first measurement below routes it
    const anL = actx.createAnalyser(), anR = actx.createAnalyser();
    anL.fftSize = 1024; anR.fftSize = 1024;
    src.connect(splitter); splitter.connect(gL, 0); splitter.connect(gR, 1); splitter.connect(anL, 0); splitter.connect(anR, 1);
    gL.connect(sum); gR.connect(sum);
    const bufL = new Float32Array(anL.fftSize), bufR = new Float32Array(anR.fftSize);
    const chanRms = (an, buf) => { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); };
    // A channel routes out entirely when its RMS is under this fraction of
    // the other's -- above ordinary channel-separation crosstalk, below a
    // genuinely live channel's level.
    const SILENT_RATIO = 0.1;
    // Below this absolute RMS, both channels read as "nobody playing yet" --
    // under levels.js's quietest calibrated gate (gatesFor(MIN_FLOOR) == 0.0045).
    const MIN_MEASURABLE_RMS = 0.001;
    function route() {
      const rL = chanRms(anL, bufL), rR = chanRms(anR, bufR);
      if (rL < MIN_MEASURABLE_RMS && rR < MIN_MEASURABLE_RMS) { lastMonoRoute = { rL, rR, gL: gL.gain.value, gR: gR.gain.value, t: actx.currentTime, skipped: true }; return; } // nothing playing yet -- keep the current routing rather than guess off noise
      const at = actx.currentTime;
      if (rL <= rR * SILENT_RATIO) { gL.gain.setTargetAtTime(0, at, 0.02); gR.gain.setTargetAtTime(1, at, 0.02); }
      else if (rR <= rL * SILENT_RATIO) { gL.gain.setTargetAtTime(1, at, 0.02); gR.gain.setTargetAtTime(0, at, 0.02); }
      else { gL.gain.setTargetAtTime(0.5, at, 0.02); gR.gain.setTargetAtTime(0.5, at, 0.02); }
      lastMonoRoute = { rL, rR, gLTarget: gL.gain.value, gRTarget: gR.gain.value, t: at };
    }
    // Settle window, then periodic re-check; wireAnalysers below clears this on source swap.
    setTimeout(route, 150);
    sum.__monoRouteInterval = setInterval(route, 300);
    return sum;
  }
  // #ioBtn stays visible (ioRefresh) until micReady flips true, so an
  // impatient double-click -- easy while waiting on the permission prompt --
  // used to fire getUserMedia() twice concurrently: the loser's MediaStream
  // was dropped with its tracks never stopped, leaving the OS mic indicator
  // lit until the tab closed. Sharing one in-flight promise across
  // concurrent callers means only one getUserMedia() call is ever made.
  let openMicPromise = null;
  // micGen advances when the input device changes and when the mic is torn down; a room check that finishes for an older stream discards its result. roomSeq numbers room checks so only the newest one writes (a manual check supersedes the background one).
  let micGen = 0, roomSeq = 0, manualSeq = 0;
  async function openMic() {
    ensureAudio(); if (micReady) return true;
    if (openMicPromise) return openMicPromise;
    const base = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } };
    const wanted = DB.prefs.inputDeviceId ? { ...base, deviceId: { exact: DB.prefs.inputDeviceId } } : base;
    openMicPromise = (async () => {
      // No AudioContext: fail before the browser's prompt; never open a stream nothing can listen to.
      if (!actx) throw new DOMException('no AudioContext', 'NoAudioContext');
      let st;
      try { st = await navigator.mediaDevices.getUserMedia({ audio: wanted }); }
      catch (e) { if (!DB.prefs.inputDeviceId) throw e; st = await navigator.mediaDevices.getUserMedia({ audio: base }); }
      micHideReleased = false;
      // Wiring can throw with the stream live: stop it, or the OS mic light stays on. micStream is only set once wired, so a failure leaves nothing to undo.
      try { wireAnalysers(monoSum(actx.createMediaStreamSource(st))); micStream = st; micReady = true; }
      catch (e) { st.getTracks().forEach(tr => tr.stop()); throw e; }
      // A successful Connect clears the 'blocked' sentence calibrateNoiseFloor wrote (its catch below: keep the two texts identical), so it does not sit beside 'Listening through your microphone.'. Any other result text is left alone.
      { const cr = $('calibrateResult'); if (cr && cr.textContent === 'The microphone was blocked, so it could not be checked.') cr.textContent = ''; }
      // A track that ends (device unplugged, permission revoked) leaves the mic as the teardown 'mic' stopper does, then the status and Connect button follow. Only the CURRENT stream counts: a switched-away stream ending later must not close its replacement. micGen++ makes a room check still running for it discard its result.
      st.getAudioTracks().forEach(tr => tr.addEventListener('ended', () => { if (micStream !== st) return; const pm = $('practiceMeter'); if (pm) pm.hidden = true; st.getTracks().forEach(t => t.stop()); micStream = null; micReady = false; micGen++; ioRefresh(); }));
      ensurePitchWorklet(); refreshMicDevices();
      // First Connect (or first after a device change) with no stored floor: listen to the room for ~1.5 s so the gates follow this mic, not the fixed defaults. It abstains when it hears playing.
      if (DB.prefs.noiseFloor == null) checkRoomInBackground();
      return true;
    })();
    try { return await openMicPromise; } finally { openMicPromise = null; }
  }
  // Session teardown (E10): the tab going hidden used to only pause the
  // exercise (takeBreak/flushSave/releaseNotes, see the visibilitychange
  // listener below) -- the mic stream and the AudioContext kept running,
  // leaving the OS mic indicator lit and audio nodes ticking in a
  // backgrounded/closed tab. `teardown` is a small ordered registry (pure,
  // src/core/session-teardown.js) so both call sites that need this
  // (visibilitychange->hidden and pagehide) run the exact same stoppers
  // rather than duplicating stop logic. Each stopper only touches what it
  // owns, and a stopper that finds nothing to do (mic already stopped from a
  // device switch, actx never created) is a safe no-op -- runTeardown() is
  // called from both sites and needs to be idempotent either way.
  const teardown = createTeardown();
  let teardownRunCount = 0;
  teardown.add('mic', (reason) => { const pm = $('practiceMeter'); if (pm) pm.hidden = true; if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; micReady = false; micGen++; if (reason === 'hidden') micHideReleased = true; } }); // micHideReleased: only a hide that really released an open mic lets resume() say so
  teardown.add('audioContext', () => { if (actx && actx.state === 'running') actx.suspend(); });
  // "Play it for me" (see midiOutPlay below): a hidden/closed tab must not leave a keyboard sounding.
  teardown.add('midiOut', () => midiOutStop());
  function runTeardown(reason) { teardownRunCount++; teardown.run(reason); }
  async function refreshMicDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    let list = []; try { list = await navigator.mediaDevices.enumerateDevices(); } catch (e) { return; }
    micDevices = list.filter(d => d.kind === 'audioinput');
    const sel = $('micDeviceSelect'); if (!sel) return;
    const wanted = DB.prefs.inputDeviceId || '';
    sel.innerHTML = '';
    const def = document.createElement('option'); def.value = ''; def.textContent = t('setup.defaultMic'); sel.appendChild(def);
    micDevices.forEach((d, i) => { const o = document.createElement('option'); o.value = d.deviceId; o.textContent = d.label || ('Microphone ' + (i + 1)); sel.appendChild(o); });
    sel.value = micDevices.some(d => d.deviceId === wanted) ? wanted : '';
  }
  function meterUpdate(rms) { const pct = meterLevel(rms) * 100; ['micLevelFill', 'practiceLevelFill'].forEach(id => { const el = $(id); if (!el) return; el.style.width = pct + '%'; const box = el.closest('[role="progressbar"]'); if (box) box.setAttribute('aria-valuenow', String(Math.round(pct))); }); const pm = $('practiceMeter'); if (pm && pm.hidden && micReady) pm.hidden = false; }
  // Samples the analyser every 50 ms for `ms`: each frame's RMS and whether yin hears a pitch in it (the pitch search is skipped below MIN_FLOOR). `fresh` is false when the input device changed or the mic was torn down meanwhile: the reading is then partly or wholly another stream's. The window opens at the first frame with any signal: a stream that has not started delivering yet reads exactly 0 (a real microphone never does), and a window of those is not the room. If nothing arrives within ROOM_AUDIO_WAIT_MS the result has no frames, which the classifier calls unusable.
  const ROOM_AUDIO_WAIT_MS = 3000;
  async function listenRoom(ms) {
    const frames = [], gen = micGen, tWait = performance.now(); let t0 = null;
    await new Promise((resolve, reject) => {
      const iv = setInterval(() => {
        try {
          const buf = new Float32Array(anTime.fftSize); anTime.getFloatTimeDomainData(buf);
          // RMS over the whole window; the pitch search only for audible frames and only on the newest 2048 samples (the full 4096 costs ~5 ms of main thread per 50 ms frame, this about a third of that).
          let sq = 0; for (let i = 0; i < buf.length; i++) sq += buf[i] * buf[i]; const rms = Math.sqrt(sq / buf.length);
          if (t0 === null) { if (rms > 0) t0 = performance.now(); else { if (performance.now() - tWait > ROOM_AUDIO_WAIT_MS) { clearInterval(iv); resolve(); } return; } }
          const r = rms >= MIN_FLOOR ? yin(buf.subarray(buf.length - 2048), actx.sampleRate, 50, 1000, 0) : null; frames.push({ rms, pitched: !!(r && r.freq && r.clarity > 0.8) });
        } catch (e) { clearInterval(iv); reject(e); return; }
        if (performance.now() - t0 > ms) { clearInterval(iv); resolve(); }
      }, 50);
    });
    return { frames, fresh: gen === micGen };
  }
  const ROOM_QUIET_BELOW = 0.003, roomQuietOrNoisy = f => f < ROOM_QUIET_BELOW ? 'Your room is quiet.' : 'There\'s a lot of background noise — move closer to the mic.';
  const ROOM_NO_READING = 'Could not get a reading from the microphone, so the standard settings are in use. Press "Check my microphone" to try again.';
  const ROOM_ERROR = 'Something went wrong while listening to the microphone, so the standard settings are in use. Press "Check my microphone" to try again.'; // a throw inside listenRoom: kept apart from "no audio arrived" so the two can be told apart
  function storeRoomFloor(f) { DB.prefs.noiseFloor = f; DB.prefs.noiseFloorV = ROOM_CHECK_VERSION; applyGates(gatesFor(f)); save(); }
  // Connect's automatic check. Visible in #calibrateResult; on abstain nothing is stored (gates stay at the defaults, the next Connect tries again).
  async function checkRoomInBackground() {
    const my = ++roomSeq, el = $('calibrateResult'), say = s => { if (el) el.textContent = s; };
    say('Checking the room — stay quiet for a moment…');
    let r; try { r = await listenRoom(1500); } catch (e) { if (my === roomSeq) say(ROOM_ERROR); return; }
    if (my !== roomSeq) return; // a newer check owns the message now
    if (!r.fresh || DB.prefs.noiseFloor != null) { say(''); return; }
    const v = classifyRoomCheck(r.frames, { manual: false });
    if ('floor' in v) { storeRoomFloor(v.floor); say(roomQuietOrNoisy(v.floor)); }
    else say(v.abstain === 'unusable' ? ROOM_NO_READING : 'Heard sound while checking the room, so the standard settings are in use. For a custom check, press "Check my microphone" and stay quiet.');
  }
  async function calibrateNoiseFloor() {
    const resultEl = $('calibrateResult'), say = s => { if (resultEl) resultEl.textContent = s; };
    try { await openMic(); } catch (e) { say('The microphone was blocked, so it could not be checked.'); return; }
    const my = ++roomSeq, mine = ++manualSeq; // after openMic: the background check it may just have started is superseded
    say('Listening for 3 seconds — stay quiet…');
    let r; try { r = await listenRoom(3000); } catch (e) { if (mine === manualSeq) say(ROOM_ERROR); return; } // a stale check that threw must not overwrite a newer check's message
    if (mine !== manualSeq) return; // a newer manual check owns the message; never write 'interrupted' over it
    if (!r.fresh) { say('The check was interrupted because the microphone changed or stopped. Press "Check my microphone" to try again.'); return; }
    if (my !== roomSeq) return; // a newer manual check owns the message now
    const v = classifyRoomCheck(r.frames, { manual: true });
    if ('floor' in v) { storeRoomFloor(v.floor); say(roomQuietOrNoisy(v.floor)); }
    else say(v.abstain === 'unusable' ? ROOM_NO_READING : 'I heard playing during the check, so nothing was changed. Try again in silence.');
  }
  // VERIFIED DEFECT 4 (mic-gate-and-capture): the micDeviceSelect change
  // handler re-opened the mic and called wireAnalysers(src) again without
  // ever disconnecting the PREVIOUS source node -- switching input devices
  // left the old (now-stopped) stream's source node still wired into
  // anTime/anFreq/the worklet, piling up dead graph edges on every switch.
  // This is the one place every caller (openMic, testSource, testPluck)
  // routes a new source through, so disconnecting the old one here covers
  // all of them.
  function wireAnalysers(src) {
    if (lastAudioSource && lastAudioSource !== src) { if (lastAudioSource.__monoRouteInterval) clearInterval(lastAudioSource.__monoRouteInterval); try { lastAudioSource.disconnect(); } catch (e) {} }
    if (!anTime) { anTime = actx.createAnalyser(); anTime.fftSize = 4096; anFreq = actx.createAnalyser(); anFreq.fftSize = 8192; anFreq.smoothingTimeConstant = 0.5; }
    src.connect(anTime); src.connect(anFreq); lastAudioSource = src; if (pitchWorkletNode) src.connect(pitchWorkletNode);
  }
  // test hook: feed synthetic notes through the same listening chain
  function testSource(freqs) { ensureAudio(); testNodes.forEach(o => { try { o.stop(); } catch (e) {} }); testNodes = []; if (!freqs || !freqs.length) return; const mix = actx.createGain(); mix.gain.value = 0.5 / freqs.length; wireAnalysers(mix); micReady = true; ensurePitchWorklet(); freqs.forEach(f => [1, 2, 3].forEach(h => { const o = actx.createOscillator(), gg = actx.createGain(); o.frequency.value = f * h; gg.gain.value = 1 / (h * h); o.connect(gg); gg.connect(mix); o.start(); testNodes.push(o); })); }
  // test hook (F8): testSource() has no decay envelope, so it cannot express
  // a real pluck ringing out. testPluck(freq, attacksMs) schedules one real
  // exponentially-decaying attack per entry in attacksMs (offsets in ms from
  // now), through the same analyser/worklet chain as testSource, so a
  // characterization test can prove a same-pitch re-pluck re-fires while the
  // first attack is still ringing above the RMS 0.006 release floor.
  async function testPluck(freq, attacksMs) {
    ensureAudio(); testNodes.forEach(o => { try { o.stop(); } catch (e) {} }); testNodes = [];
    const mix = actx.createGain(); mix.gain.value = 1; wireAnalysers(mix); micReady = true;
    await ensurePitchWorklet(); // settle the worklet-vs-fallback race before scheduling test audio, not during it
    const startAt = now() + 0.05;
    (attacksMs && attacksMs.length ? attacksMs : [0]).forEach(ms => {
      const at = startAt + ms / 1000;
      [1, 2, 3].forEach(h => {
        const o = actx.createOscillator(), gg = actx.createGain();
        o.frequency.value = freq * h;
        gg.gain.setValueAtTime(0.0001, at);
        gg.gain.exponentialRampToValueAtTime(0.5 / (h * h), at + 0.005);
        gg.gain.exponentialRampToValueAtTime(0.0001, at + 3);
        o.connect(gg); gg.connect(mix); o.start(at); o.stop(at + 3.05); testNodes.push(o);
      });
    });
    return startAt;
  }
  // test hook: synthetic hits through the SAME analyser chain openMic()
  // uses (not drumHit()'s speaker-only synth, which never reaches the
  // classifier), so a characterization test can drive listenDrums() without
  // a real kit or a fixture WAV. hits is [{ kind, atMs }, ...]; kind is
  // 'kick' (low sine sweep, matching drum-classify.js's measured
  // low-dominant shape) or 'hihat' (highpassed noise, high-dominant). All
  // hits are scheduled in one call -- unlike testPluck/testSource, this does
  // NOT stop previously scheduled nodes first, so a whole bar's worth of
  // future hits can be queued without cutting off an earlier one still
  // waiting to fire. Returns each hit's audio-clock start time.
  async function testDrumHit(hits) {
    ensureAudio(); const mix = actx.createGain(); mix.gain.value = 1; wireAnalysers(mix); micReady = true;
    return hits.map(h => {
      const at = now() + (h.atMs || 0) / 1000, len = 0.05;
      if (h.kind === 'kick') { const o = actx.createOscillator(), v = actx.createGain(); o.frequency.setValueAtTime(120, at); o.frequency.exponentialRampToValueAtTime(50, at + len); v.gain.setValueAtTime(0.8, at); v.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(v); v.connect(mix); o.start(at); o.stop(at + len + 0.02); testNodes.push(o); }
      else { const n = Math.ceil(actx.sampleRate * len), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const src = actx.createBufferSource(); src.buffer = b; const hp = actx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000; const v = actx.createGain(); v.gain.setValueAtTime(0.8, at); v.gain.exponentialRampToValueAtTime(0.0001, at + len); src.connect(hp); hp.connect(v); v.connect(mix); src.start(at); testNodes.push(src); }
      return at;
    });
  }

  // ---------- instruments: each is a curriculum plus a way of hearing you ----------
  // MODS (the trainer table) is built by src/instruments/mods.js; MODS.harp is added below.
  const MODS = buildMods();
  const MOD_IDS = Object.keys(MODS);
  // Instruments the notation engine (src/notation/) is wired into. Wind
  // already draws its own hand-built staff (drawStaff below); it is not
  // equivalent to the engine's output (task-row layout, live tuning gauge,
  // hold timer) so it is left alone rather than swapped.
  const NOTATE_MOD_IDS = ['kbd', 'gtr', 'bass', 'uke', 'voice', 'mallet-percussion'];
  const WIND_KINDS = { c: ['Concert pitch: flute, oboe, violin', 0, 'treble'], bb: ['B flat: trumpet, clarinet, soprano sax', -2, 'treble'], bbt: ['B flat, octave lower: tenor sax', -14, 'treble'], eb: ['E flat: alto sax', -9, 'treble'], ebb: ['E flat, octave lower: baritone sax', -21, 'treble'], f: ['F: French horn', -7, 'treble'], bc: ['Bass clef: trombone, euphonium, tuba', -19, 'bass'] };
  const VOICE_KINDS = { low: ['Lower voice (Do = C3)', 48], mid: ['Middle voice (Do = G3)', 55], high: ['Higher voice (Do = C4)', 60] };

  // K4: "Everything, faster (k)" anchors on the last level WITHOUT a `stage`
  // (level 15/16 carry one) so appending a staged level never re-anchors it.
  // A level's name is the English name in its record; its number reads "Level N".
  const lvName = n => n, lvNum = n => 'Level ' + n;
  function levelDef(mod, L) { const T = MODS[mod].levels; if (L <= T.length) return T[L - 1]; const k = L - T.length, unstaged = T.filter(x => !x.stage), last = unstaged.length ? unstaged[unstaged.length - 1] : T[T.length - 1]; return { name: 'Everything, faster (' + k + ')', task: 'mix', limit: Math.max(2.5, (last.limit || 8) - 0.75 * k), bpm: Math.min(120, (last.bpm || 72) + 6 * k), fast: true }; }
  function activeItems(mod, L) { const T = MODS[mod].levels, out = []; for (let i = 0; i < Math.min(L, T.length); i++) (T[i].add || []).forEach(id => out.push(id)); return out; }
  // The saved setup a string item is played on, the one Songs arranges for (instrumentSetup): the tuning (an alternate
  // one if chosen), the capo (a fretted-guitar idea only, never on a fretless board) and the hand. A string item's fret
  // counts from the capo, as the tab does (src/core/strings.js stringItemTarget).
  function stringSetup(m) { const M = MODS[m], inst = instrumentById[m], st = instrumentSetup(inst, { fingeringsStore: (DB && DB.panels && DB.panels.fingerings) || null, prefs: DB && DB.prefs }); return { tuning: st.tuningMidi || M.tuning, capo: !M.fretless && howKindFor(inst) === 'fretboard' ? Math.min(st.capo, M.frets) : 0, leftHanded: !!st.leftHanded }; }
  // what an item id means
  let info = function (mod, id, prefs) {
    const M = MODS[mod], k = id[0], rest = id.slice(1);
    if (k === 'n') { const m = +rest; return { kind: 'note', midi: m, exact: true, label: nname(m) + (m < 60 ? ' (low)' : m >= 72 ? ' (high)' : ''), short: nname(m) }; }
    if (k === 'w') { const w = +rest, kind = WIND_KINDS[(M.windKind || prefs.wind || 'bb')] || WIND_KINDS.bb, wm = kind[2] === 'bass' ? w - 19 : w; return { kind: 'note', written: wm, midi: kind[2] === 'bass' ? wm : w + kind[1], clef: kind[2], label: nname(wm, true), short: nname(wm, true) }; }
    if (k === 's') { const { tuning, capo } = stringSetup(mod), x = stringItemTarget(id, tuning, capo), s = x.string, f = x.fret, m = x.midi; // shortcut: only open strings get Low/High, a fretted note at two octaves still reads by name alone; add it when a level asks for one.
      const same = f ? [] : tuning.map(o => o + capo).filter(o => pc(o) === pc(m)), name = (same.length > 1 ? (m === Math.min(...same) ? 'Low ' : 'High ') : '') + nname(m); return { kind: 'note', midi: m, string: s, fret: f, label: name + ': string ' + s + (f ? ', fret ' + f : ', open'), short: nname(m) + ' (string ' + s + ')' }; }
    if (k === 'p') { const p = +rest; return { kind: 'note', midi: 60 + p, anywhere: true, label: NAMES[p] + ', anywhere', short: NAMES[p] + ' by name' }; }
    if (k === 'c') return { kind: 'chord', pcs: CHORDS[rest], label: CHORD_NAMES[rest], short: CHORD_NAMES[rest], sym: rest };
    if (k === 'v') { const d = +rest, VKv = Object.assign({}, VOICE_KINDS, prefs.voiceRange ? { mine: ['My range (found by test)', tonicFromRange(exerciseRangeFor(prefs.voiceRange)).tonic] } : {}), base = (VKv[prefs.voice || 'low'] || VKv.low)[1]; return { kind: 'note', midi: base + d, degree: d, tonic: base, label: (SOLFA[d] || nname(base + d)) + ' (' + nname(base + d) + ')', short: SOLFA[d] || nname(base + d) }; }
    if (k === 'i') { const mm = /^(\d+)([adh])$/.exec(rest), semi = +mm[1], dir = mm[2]; return { kind: 'interval', semi: semi, dir: dir, label: INTERVALS[semi], short: INTERVALS[semi] + (dir === 'd' ? ' down' : dir === 'h' ? ' together' : '') }; }
    if (k === 'q') return { kind: 'quality', pcs: QUALS[rest][1], label: QUALS[rest][0], short: QUALS[rest][0] };
    if (k === 'r') return { kind: 'cell', cell: rest, beats: CELLS[rest].b, on: CELLS[rest].on, label: CELLS[rest].say, short: CELLS[rest].say };
    return { kind: 'note', midi: 60, label: id, short: id };
  };
  let validId = function (mod, id) { try { if (typeof id !== 'string' || id.length > 10) return false; if (id === 'bar2' || id === 'kit') return true; const k = id[0], r = id.slice(1); if (k === 'n' || k === 'w' || k === 'p' || k === 'v') return /^\d{1,3}$/.test(r); if (k === 's') return /^\d+f\d+$/.test(r) && MODS[mod].tuning && +r.split('f')[0] <= MODS[mod].tuning.length && +r.split('f')[0] >= 1; if (k === 'c') return !!CHORDS[r]; if (k === 'i') return /^\d{1,2}[adh]$/.test(r) && !!INTERVALS[parseInt(r, 10)]; if (k === 'q') return !!QUALS[r]; if (k === 'r') return !!CELLS[r]; return false; } catch (e) { return false; } };

  // ---------- harmonica (10-hole diatonic, any of the 12 keys) and the two tools ----------
  const H = (...xs) => xs.map(x => 'h' + x);
  // Bend ids: 'y' + hole + 'x' + semitonesBent, e.g. 'y3x2' = hole 3 bent down
  // two semitones. Bend availability (which holes bend, how deep) is
  // key-invariant -- transposing the whole harp preserves the blow/draw gap
  // in every hole -- so it is computed once from the C layout and reused by
  // validId() for any key the learner picks.
  const HY = (...xs) => xs.map(x => 'y' + x);
  const HARP_BEND_DEPTHS = harpLayoutFor(0).map(hole => hole.bends.map(b => b.semitonesBent));
  // The 12 key choices for the selector, in schema.js tonic order (0 = C).
  const HARP_KEY_OPTS = NAMES.reduce((o, n, i) => { o[i] = [n + ' harmonica']; return o; }, {});
  // fmin/fmax are getters, not fixed numbers: a harmonica in a low or high
  // key sounds a different absolute pitch range than a C harp, and a stale
  // C-only search window would make the microphone mishear (or miss
  // entirely) a real hole on any other key. Computed from the CHOSEN key's
  // own layout (src/audio/range.js's margin/rounding), so the window is
  // always honest about what this harp, in this key, actually sounds.
  const harpRangeFor = key => { const holes = harpLayoutFor(key); let lo = holes[0].blow, hi = holes[0].blow; holes.forEach(hole => { lo = Math.min(lo, hole.blow, hole.draw); hi = Math.max(hi, hole.blow, hole.draw); }); return rangeForInstrument({ range: { low: lo, high: hi } }); };
  MODS.harp = { name: 'Harmonica', tag: 'microphone', color: '#ff8fb8', input: 'sustain', exactPitch: true,
    get fmin() { return harpRangeFor((DB && DB.prefs && DB.prefs.harpKey) || 0).fmin; },
    get fmax() { return harpRangeFor((DB && DB.prefs && DB.prefs.harpKey) || 0).fmax; },
    help: 'Harmonica: for a 10-hole diatonic harmonica in any of the 12 keys -- pick your harmonica’s key below to match the one printed on it. Press Connect to let the page listen. Arrows pointing up mean blow, arrows pointing down mean draw. Aim for one clean hole at a time; if two holes sound together the page may not recognise the note. Later levels ask for bends: a draw or blow reed pulled down in pitch with your breath.',
    levels: [
      { name: 'Blow holes 4, 5 and 6', add: H('b4', 'b5', 'b6'), limit: 12 }, { name: 'Draw holes 4, 5 and 6', add: H('d4', 'd5', 'd6'), limit: 12 }, { name: 'Moves: blow to draw', task: 'seq', len: 2, limit: 10 },
      { name: 'Hole 7 completes the scale', add: H('d7', 'b7'), limit: 12 }, { name: 'Scale runs of three', task: 'seq', len: 3, limit: 9 }, { name: 'The low end: holes 1 to 3', add: H('b1', 'd1', 'b2', 'd2', 'b3', 'd3'), limit: 12 },
      { name: 'The top end: holes 8 to 10', add: H('b8', 'd8', 'b9', 'd9', 'b10', 'd10'), limit: 12 }, { name: 'Long tones: two steady seconds', task: 'hold', limit: 14 }, { name: 'Runs of four', task: 'seq', len: 4, limit: 8 },
      { name: 'Easy bends: one semitone down', add: HY('1x1', '2x1', '3x1', '4x1', '6x1', '8x1', '9x1', '10x1'), limit: 16 }, { name: 'Moderate bends: two semitones down', add: HY('2x2', '3x2', '10x2'), limit: 12 }, { name: 'The deepest bend: hole 3, three semitones down', add: HY('3x3'), limit: 8 }
    ] };
  MOD_IDS.push('harp');
  const TOOLS = {
    tuner: { name: 'Tuner', tag: 'tool', color: '#93a0bd', help: 'Tuner: press Connect microphone, pick your instrument, and play one open string at a time. The needle shows how far off you are; the string turns green when it has been in tune for a moment. Click a string to hear the note it should be.' },
    capture: { name: 'Capture a melody', tag: 'tool', color: '#93a0bd', help: 'Capture: press Listen (it asks for your microphone the first time), and play, sing, hum or whistle a tune, or hold the microphone to a recording of one instrument playing one note at a time. It writes down the notes it hears, and you can turn them into a lesson on any instrument here. It hears one note at a time: it cannot pull separate parts out of a full band recording.' }
  };
  // 'ear' and 'rhy' are the two pseudo-mods declared above alongside MODS
  // (see the comment at MODS.ear/MODS.rhy) -- they run through the same
  // session/level machinery as a real instrument, so they stay in MODS/
  // MOD_IDS untouched, but the picker groups them with TOOLS below because
  // to a learner they read as "a tool", not "an instrument to pick up".
  const TOOL_MOD_IDS = ['ear', 'rhy'];
  // P2b-3: the three feature panels (src/ui/panels.js) that read as small
  // reference/quick-drill tools rather than a whole practice screen of their
  // own -- Ear training (the eight-exercise panel, not MODS.ear above),
  // How to play it, Music theory -- get their plain home in the SAME
  // instrument-sheet Tools group as Tuner/Capture a melody/Interval drill/
  // Rhythm, via buildPanelToolButton() in buildPicker() below, rather than a
  // second disclosure of their own.
  const PANEL_TOOL_IDS = ['ear', 'fingerings', 'theory', 'metronome'];
  // U2/U-parent: keyed variant id -> parent id, for the same-instrument
  // groupings the picker collapses under one parent (buildPicker()/setMod()
  // below). Two sources feed it: a hand-declared pair for the two families
  // that predate the `parent` field (bass-5-string/ukulele-low-g/baritone --
  // nothing else in the codebase records "is a variant of": MODS' own
  // 'name'/'tag' fields and the instruments registry's 'family' field,
  // src/instruments/*.js, both describe a broader instrument category, e.g.
  // 'fretted', not this), and any MODS entry that names its own parent with
  // a `parent: '<mod id>'` field, so a newly-added instrument joins an
  // existing family by adding that one field to its own MODS entry rather
  // than a second edit here. A `parent` naming a mod id that does not exist,
  // or naming itself, is ignored (falls back to top-level) rather than
  // corrupting the picker. Every id, hand-declared or `parent`-derived,
  // keeps its own MODS entry and its own DB.mods[id] progress untouched --
  // grouping is purely visual.
  function variantParentsFrom(mods, staticPairs) { const out = Object.assign({}, staticPairs); Object.keys(mods).forEach(id => { const p = mods[id] && mods[id].parent; if (p && p !== id && mods[p]) out[id] = p; }); return out; }
  const VARIANT_PARENTS = variantParentsFrom(MODS, { 'bass-5-string': 'bass', 'ukulele-low-g': 'uke', 'ukulele-baritone': 'uke' });
  const TUNINGS = tunerTunings(Object.values(instrumentById)); // every string record, keyed by its own id; the tuner opens on the instrument the learner already chose, until they pick a tuning themselves
  const _info = info, _valid = validId;
  info = function (m, id, prefs) { const hk = (prefs && Number.isInteger(prefs.harpKey) && prefs.harpKey >= 0 && prefs.harpKey <= 11) ? prefs.harpKey : 0; if (id[0] === 'h') { const mm = /^h([bd])(\d+)$/.exec(id), dir = mm[1], hole = +mm[2], layout = harpLayoutFor(hk), midi = layout[hole - 1][dir === 'b' ? 'blow' : 'draw']; return { kind: 'note', midi: midi, hole: hole, dir: dir, note: nname(midi), label: (dir === 'b' ? 'Blow ' : 'Draw ') + hole + ' (' + nname(midi) + ')', short: (dir === 'b' ? 'Blow ' : 'Draw ') + hole }; } if (id[0] === 'y') { const mm = /^y(\d+)x(\d)$/.exec(id), hole = +mm[1], depth = +mm[2], layout = harpLayoutFor(hk), b = layout[hole - 1].bends.find(x => x.semitonesBent === depth), dir = b.action === 'draw' ? 'd' : 'b'; return { kind: 'note', midi: b.pitch, hole: hole, dir: dir, bend: depth, note: nname(b.pitch), label: (dir === 'b' ? 'Blow ' : 'Draw ') + hole + ' bent ' + depth + (depth === 1 ? ' semitone' : ' semitones') + ' (' + nname(b.pitch) + ')', short: (dir === 'b' ? 'Blow ' : 'Draw ') + hole + ' ↓' + depth }; } return _info(m, id, prefs); };
  validId = function (m, id) { if (typeof id === 'string' && id[0] === 'h') return /^h[bd]([1-9]|10)$/.test(id); if (typeof id === 'string' && id[0] === 'y') { const mm = /^y([1-9]|10)x([1-3])$/.exec(id); return !!mm && HARP_BEND_DEPTHS[+mm[1] - 1].indexOf(+mm[2]) >= 0; } return _valid(m, id); };
  const _info2 = info, _valid2 = validId;
  info = function (m, id, prefs) { if (typeof id === 'string' && id[0] === 'j' && handsTogetherById(id)) { const ex0 = handsTogetherById(id), nm = nname(ex0.oldRh ? ex0.oldRh.midi : ex0.rh.midi), ex = Object.assign({}, ex0, { name: nm, label: nm + ex0.label.slice(ex0.name.length), short: nm + ex0.short.slice(ex0.name.length) }); // names follow Settings > Note names; the start note, each exercise keeps its own suffix
    const timed = isTimedPairId(id), stage = handsStageFromId(id); const label = stage === 'held' ? ex.label + ', bass held' : stage === 'split' ? ex.label + ', different rhythms' : stage === 'position' ? ex.label : ex.label + (timed ? ', in time' : ''); const short = stage === 'held' ? ex.name + ' (left hand holds)' : stage === 'split' ? ex.name + ' (different rhythms)' : stage === 'position' ? ex.short : timed ? ex.name + ' (both hands, in time)' : ex.short; return { kind: 'hands-together', ex: ex, label: label, short: short, timed: timed }; } return _info2(m, id, prefs); };
  validId = function (m, id) { if (typeof id === 'string' && id[0] === 'j') return !!handsTogetherById(id); return _valid2(m, id); };
  // Bowed instruments (violin, viola, cello, double-bass) reuse the 's'
  // string+fret item id scheme (stringLevels above) so the fingerings panel
  // and drawFret's dot placement keep working unchanged, but they have no
  // frets: the label the base info() built at :502 ("string 1, fret 3")
  // would be a false claim of a fret the player cannot feel. Rewrites the
  // label/short for any MODS[m].fretless mod's 's' item to name a plain
  // position (semitones above the open string) instead -- see the honest
  // wording in hintFor and the "time's up" text below for the same reason.
  const _info3 = info, _valid3 = validId;
  info = function (m, id, prefs) { const r = _info3(m, id, prefs); if (r && r.kind === 'note' && r.string !== undefined && MODS[m] && MODS[m].fretless) { const pos = r.fret ? r.fret + ' semitone' + (r.fret > 1 ? 's' : '') + ' up' : 'open'; return Object.assign({}, r, { label: nname(r.midi) + ': string ' + r.string + ', ' + pos, short: nname(r.midi) + ' (string ' + r.string + ')' }); } return r; };
  validId = _valid3;
  // turn a heard note into an item this instrument can practise. Delegates
  // to src/ui/songs/mastery.js's itemIdForMidi -- the "capture a melody"
  // path and a song's mastery crediting must credit the identical item id
  // for the same (instrument, midi, prefs), so there is one source of
  // truth for the mapping rather than two hand-typed copies of it (see
  // tests/unit/w-songs-mastery.test.mjs's "customItem agrees with
  // itemIdForMidi" check).
  function customItem(m, midi, prefs) {
    return itemIdForMidi(m, midi, prefs);
  }
  // Whether a captured melody can be practised on mod `m` at all: probes
  // customItem() with a real note from the instrument's own registry range
  // (falling back to 60 for the two pseudo-mods, 'ear' and 'rhy', that have
  // no registry record and no capture scheme) instead of hand-typing a
  // second copy of the ready-instrument id list next to customItem's own.
  // A mod this returns true for gets an id for every note in its range
  // (see tests/unit/w-songs-mastery.test.mjs's "every ready record maps"
  // check) except harp, which is diatonic and still maps plenty of notes.
  function hasMasteryScheme(mod) {
    if (MODS[mod] && MODS[mod].kit) return false; // a captured melody has no drums in it
    const probe = instrumentById[mod] ? instrumentById[mod].range.low : 60;
    return customItem(mod, probe, DB.prefs) !== null;
  }

  // F5: a song review is due once it was queued before this page load -- the
  // same "an earlier session" rule src/ui/songs.js applies with its own
  // sessionStartedAt (src/core/teaching.js dueReviews).
  const APP_STARTED_AT = Date.now();
  // ---------- saved state: one learner model per instrument, shared session log ----------
  const KEY = APP_NAMES.progressKey;
  // Read once at startup, not on every export: the build (build/build.mjs)
  // stamps the real package.json version into this meta tag's content
  // attribute; an unbuilt dev page leaves it empty, and resolveAppVersion()
  // turns that into DEV_VERSION so an exported progress file never claims a
  // release version it isn't.
  const versionMeta = document.querySelector('meta[name="band-coach-version"]');
  const APP_VERSION = resolveAppVersion(versionMeta && versionMeta.content);
  const BACKUP_AT_KEY = APP_NAMES.backupAtKey;
  let lastBackupAt = 0; try { lastBackupAt = +localStorage.getItem(BACKUP_AT_KEY) || 0; } catch (e) {}
  // F2: string instruments whose tune-first offer was answered on this device (per device, like the backup date).
  const TUNE_ASKED_KEY = APP_NAMES.tuneAskedKey;
  let tuneAsked = []; try { const a = JSON.parse(localStorage.getItem(TUNE_ASKED_KEY)); if (Array.isArray(a)) tuneAsked = a.filter(x => typeof x === 'string'); } catch (e) {}
  let DB, mod = 'kbd', S = null;
  // U5: whether a REAL prior choice exists, sampled from the raw saved
  // prefs in loadDB() before sanitizeDB's 'kbd' default papers over "nothing
  // saved yet" -- sanitizeDB always writes SOME mod, so reading DB.prefs.mod
  // after it runs can never tell a genuine returning learner apart from a
  // brand-new profile. A saved TOOL id (Tuner, Ear training, ...) does not
  // count: this only tracks whether an INSTRUMENT was ever chosen. Drives
  // whether #picker (now the nav Instrument button's chooser sheet, see
  // pickerAsSheet below) starts shut or open.
  // A saved VARIANT id (e.g. 'ukulele-low-g') does not count either: U2
  // already gives a saved variant its own always-open family disclosure so
  // it stays directly reachable, and shutting the whole sheet on top of
  // that would hide it two levels deep behind two different controls.
  let hasSavedMod = false;
  // One question first: true once the learner has answered "which instrument?" (a saved choice at boot, a pick, or a test's setMod). Until then no instrument is written to storage (a changed setting still is) and Start, the level name and the coach line stay hidden. `booting` marks the boot-time setMod(mod) as the default, not an answer.
  let instrumentChosen = false, booting = true;
  function revealStage() { ['playBtn', 'levelName', 'coach'].forEach(id => { const el = $(id); if (el) el.hidden = false; }); document.body.classList.add('chosen'); } // body.chosen: an instrument has been picked, so a phone drops the tagline (styles.css)
  // P2b-1: once true, #picker behaves as a sheet that shuts itself after
  // every instrument pick, not just the always-visible first-run list. It
  // starts equal to hasSavedMod (a returning learner's sheet is already
  // shut) and flips permanently true the moment a first-time visitor makes
  // their first choice -- from then on picking an instrument always closes
  // the sheet again, same as any returning learner reopening it to switch.
  let pickerAsSheet = false;
  // Frozen once per page load (loadDB()) / import, never re-sampled during
  // play: every retrievability/review computation for the life of this tab
  // uses this single value, so choice never depends on how much real wall
  // time a script takes to run (see tests/characterization/determinism.test.mjs).
  // A page that stays open for days only sees fresh decay on its next load,
  // matching the old flat model's forget()-at-load-only behaviour exactly.
  let modelNow = Date.now();
  // Moves modelNow forward to the real current time, WITHOUT re-sanitizing
  // DB (loadDB() already did that once, at boot, and re-running it here
  // would be wasted work every session start). Called at two moments the
  // page can have sat idle since modelNow was last set: the top of
  // startSession(), so pressing Start after the tab has been open a while
  // picks up items that became due meanwhile; and on visibilitychange
  // becoming visible, so a backgrounded-then-resumed tab does not need a
  // reload either. See the comment on modelNow above for why every `now`
  // the SRS sees otherwise stays frozen per page load.
  function refreshModelClock() { modelNow = Date.now(); }
  const num = (x, d, lo, hi) => { x = +x; if (!isFinite(x)) x = d; return clamp(x, lo, hi); };
  const freshModel = () => ({ level: 1, ready: 0.2, item: {}, trans: {}, conf: {}, gain: 0.05, gate: 0.6, offset: 0, acc: {}, cr: {}, tick: 0, judged: 0, promo: { at: -999, level: 0 }, fast: 0, grooveBpm: 80 });
  // Converts a raw stored record (either the OLD flat-mastery shape
  // { m, n, last } or an already-new-shape { stability, difficulty,
  // lastSeen, reps, lapses }) into the new shape, via migrateItem() when it
  // is still the old shape (or corrupt/partial, which migrateItem is
  // already defensive against). `defaultM` lets a transition ('trans')
  // record keep its own old default (0.5) distinct from an item's (0.4)
  // when the stored `.m` itself is missing.
  function toNewItem(raw, defaultM, modelNow) {
    if (raw && typeof raw.stability === 'number') return raw;
    const o = raw || {};
    return migrateItem({ m: typeof o.m === 'number' ? o.m : defaultM, n: o.n, last: o.last }, modelNow);
  }
  function sanitizeModel(m, v, modelNow) {
    const s = freshModel(); if (!v || typeof v !== 'object') return s;
    s.level = Math.floor(num(v.level, 1, 1, 80)); s.ready = num(v.ready, 0.2, 0, 1); s.gain = num(v.gain, 0.05, 0.025, 0.09); s.gate = num(v.gate, 0.6, 0.6, 0.75); s.offset = num(v.offset, 0, -0.15, 0.15);
    s.tick = Math.floor(num(v.tick, 0, 0, 1e9)); s.judged = Math.floor(num(v.judged, 0, 0, 1e9)); s.fast = Math.floor(num(v.fast, 0, 0, 3)); if (v.promo) s.promo = { at: num(v.promo.at, -999, -999, 1e9), level: num(v.promo.level, 0, 0, 99) };
    s.grooveBpm = Math.round(num(v.grooveBpm, 80, 50, 168));
    Object.keys(v.item || {}).forEach(id => { const raw = v.item[id]; if (validId(m, id) && raw) { const base = toNewItem(raw, 0.4, modelNow); s.item[id] = { stability: num(base.stability, DEFAULT_STABILITY_DAYS, MIN_STABILITY_DAYS, MAX_STABILITY_DAYS), difficulty: num(base.difficulty, 0.3, 0, 1), lastSeen: num(base.lastSeen, modelNow, 0, 1e15), reps: Math.floor(num(base.reps, 0, 0, 1e7)), lapses: Math.floor(num(base.lapses, 0, 0, 1e7)), seen: Math.floor(num(raw.seen, 0, 0, 1e9)) }; } });
    Object.keys(v.trans || {}).forEach(k => { const ab = k.split('>'), raw = v.trans[k]; if (ab.length === 2 && validId(m, ab[0]) && validId(m, ab[1]) && raw) { const base = toNewItem(raw, 0.5, modelNow); s.trans[k] = { stability: num(base.stability, DEFAULT_STABILITY_DAYS, MIN_STABILITY_DAYS, MAX_STABILITY_DAYS), difficulty: num(base.difficulty, 0.3, 0, 1), lastSeen: num(base.lastSeen, modelNow, 0, 1e15), reps: Math.floor(num(base.reps, 0, 0, 1e7)), lapses: Math.floor(num(base.lapses, 0, 0, 1e7)) }; } });
    Object.keys(v.conf || {}).forEach(k => { if (k.length < 40) s.conf[k] = Math.floor(num(v.conf[k], 0, 0, 1e6)); });
    Object.keys(v.acc || {}).forEach(k => { s.acc[k] = num(v.acc[k], 0, 0, 3); }); Object.keys(v.cr || {}).forEach(k => { if (validId(m, k)) s.cr[k] = num(v.cr[k], 0, -80, 80); });
    return s;
  }
  // sanitizeDB (src/core/sanitize-db.js, with repairEventClocks): the pure gate between a stored or restored profile and the app; the tables it checks against come in here.
  function sanitizeDB(v, defaultLatencyMs, modelNow) { const d = sanitizeDBCore(v, defaultLatencyMs, modelNow, { MODS, MOD_IDS, WIND_KINDS, VOICE_KINDS, LOCALES, NOTATE_MOD_IDS, sanitizeModel, sanitizePanelData, skillMap: KBD_SONG_SKILL_MAP }); d.prefs.midiRange = sanitizeRanges(v && v.prefs && v.prefs.midiRange); return d; } // F13: per-keyboard lowest/highest key (src/core/midi-range.js); kept here, in the one gate every load and restore runs through, so it rides in the backup
  // The exact raw string this page last read from or wrote to storage (corrupt text included, never a re-serialised copy). flushSave()
  // compares against it so a page going away never clobbers a newer write made
  // by someone else in the meantime (another tab, a restored backup).
  let lastStored = null;
  // True when this page's boot found stored text it could not parse (safeGet kept it under KEY+'.corrupt'); boot says so once.
  let loadedCorrupt = false;
  // A missing/never-saved key is safeGet's ok:true, value:null -- migrateDB
  // handles null the same as it always has. `corrupt` (JSON.parse failed on
  // something that WAS there) also falls back to a fresh profile: the raw
  // text safeGet already preserved under KEY+'.corrupt' is this app's only
  // shot at ever recovering it, but that recovery is future work -- today
  // this is no worse than the old behaviour (sanitizeDB always papered over
  // a corrupt record with a fresh one), except the evidence now survives and
  // boot tells the learner so (side.dataUnreadable) instead of starting over in silence.
  // Resolved once: reading window.localStorage can itself throw (see getStorage), so no other line may touch the bare global to reach the DB.
  const store = getStorage(window);
  function loadDB() { modelNow = Date.now(); const got = safeGet(store.storage, KEY); lastStored = got.ok ? readRaw(store.storage, KEY) : null; loadedCorrupt = !!(got.ok && got.corrupt); const v = (got.ok && !got.corrupt) ? migrateDB(got.value) : null; hasSavedMod = !!(v && v.prefs && MODS[v.prefs.mod] && TOOL_MOD_IDS.indexOf(v.prefs.mod) < 0); DB = sanitizeDB(v, actx ? (actx.outputLatency || actx.baseLatency || 0) * 1000 : 0, modelNow); mod = DB.prefs.mod; S = DB.mods[mod]; gates = gatesFor(DB.prefs.noiseFloor); setNoteNaming(DB.prefs.noteNaming); setReferencePitch(DB.prefs.a4); }
  let saveTimer = null;
  // Tracks only whether #settingsSay currently shows OUR failed-save
  // message, so a successful save clears exactly that message and never an
  // unrelated one coach() (src/app.js) put there moments earlier (e.g. a
  // "Backup saved" line while Settings happens to be open).
  let saveFailedShown = false;
  // Verified: setItem not throwing is not proof of a save, since a store can
  // also accept the call and silently keep something else -- safeSet reads
  // its own write back before reporting ok:true (see src/core/storage.js).
  // A failure surfaces as a persistent, plain-language line in the existing
  // #settingsSay role="status" region AND in #mainSay, the twin region on
  // the main practice screen (src/index.html) -- Settings is a panel a
  // learner may never open, so #settingsSay alone left anyone practising on
  // the main screen believing an unsaved answer was kept. Both are cleared
  // the moment a later save actually lands. lastStored (flushSave's "did
  // someone else change storage under us" guard) is only advanced on a
  // VERIFIED write -- advancing it on a failed attempt would make flushSave
  // believe a write it never made had already landed, and silently skip
  // every retry after it.
  // Set once another tab has written the DB key under us. Nothing in this page saves again: the learner reloads (the notice's button) and the new page loads the other tab's data.
  let otherTabChanged = false;
  function markOtherTab() {
    if (otherTabChanged) return; otherTabChanged = true; saveFailedShown = false; if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    ['settingsSay', 'mainSay'].forEach(id => { const el = $(id); el.textContent = t('storage.otherTab') + ' '; const b = document.createElement('button'); b.type = 'button'; b.textContent = t('storage.reload'); b.addEventListener('click', () => location.reload()); el.appendChild(b); });
  }
  window.addEventListener('storage', e => { if (e.key === KEY && e.newValue !== null && e.newValue !== lastStored && (!e.storageArea || e.storageArea === store.storage)) markOtherTab(); });
  // Set while "Erase all my data" runs: nothing in this page may write the DB back before the reload.
  let erasing = false;
  function writeDB() {
    if (erasing) return false;
    if (MODS[mod]) DB.mods[mod] = S = sanitizeModel(mod, S, modelNow);
    // Before the instrument question is answered, a setting the learner changed is stored, but not the boot-time default instrument, so the next visit still asks.
    const candidate = JSON.stringify(instrumentChosen ? DB : Object.assign({}, DB, { prefs: Object.assign({}, DB.prefs, { mod: null }) }));
    // Another tab changed the stored data since this page last saw it: writing now would silently overwrite their newer progress, so stop and offer a reload. An unreadable store is no proof either, so it counts as a failed save.
    if (otherTabChanged) return false;
    const seen = crossTabCheck(store.storage, KEY, lastStored);
    if (seen === 'changed') { markOtherTab(); return false; }
    const result = (store.blocked || seen === 'unreadable') ? { ok: false } : safeSet(store.storage, KEY, candidate);
    if (result.ok) { lastStored = candidate; if (saveFailedShown) { saveFailedShown = false; $('settingsSay').textContent = ''; $('mainSay').textContent = ''; } }
    else { saveFailedShown = true; $('settingsSay').textContent = t('storage.saveFailed'); $('mainSay').textContent = t('storage.saveFailed'); }
    return result.ok;
  }
  function save() { if (saveTimer) return; saveTimer = setTimeout(() => { saveTimer = null; writeDB(); }, 1200); }
  // Closing or reloading within the 1200ms debounce window used to lose
  // whatever save() just queued -- nothing ever flushed it early. pagehide
  // fires on tab close, navigation and reload alike; visibilitychange with
  // document.hidden also catches a learner switching tabs/apps without
  // closing this one, which pagehide alone would miss.
  // Skipped when storage no longer holds what this page last saw: the newer
  // write wins, exactly as it would have had the debounce been cancelled.
  function flushSave() { if (!saveTimer) return; let cur; try { cur = store.storage.getItem(KEY); } catch (e) { return; } if (cur !== lastStored) return; clearTimeout(saveTimer); saveTimer = null; writeDB(); }
  window.addEventListener('pagehide', flushSave);
  // `now` is always the caller's `modelNow` (frozen per page load/import,
  // never Date.now() read live) — see the comment on `modelNow` above.
  const it = (id, now) => S.item[id] || (S.item[id] = Object.assign(migrateItem({ m: 0.4 }, now), { seen: 0 }));
  const tr = (a, b, now) => { const k = a + '>' + b; return S.trans[k] || (S.trans[k] = migrateItem({ m: 0.5 }, now)); };
  const GRADE_FOR_Q = q => !(q > 0) ? GRADE.LAPSE : q < 0.75 ? GRADE.HARD : q < 0.95 ? GRADE.GOOD : GRADE.EASY;
  const gate = (name, prob) => { const a = (S.acc[name] || 0) + prob; if (a >= 1) { S.acc[name] = a - 1; return true; } S.acc[name] = a; return false; };
  const D = () => levelDef(mod, S.level);
  const inf = id => info(mod, id, DB.prefs);

  // ---------- deterministic choice: smooth weighted round-robin over need scores ----------
  function poolFor(d) { const act = activeItems(mod, S.level); let p = d.pool; if (!p) { if (d.task === 'chord') p = 'c'; } let out = p ? act.filter(id => id[0] === p) : act.filter(id => id[0] !== 'c' && id[0] !== 'p'); if (d.sfx) out = out.filter(id => id.slice(-1) === d.sfx); if (!out.length) out = act; return out; }
  function weight(id, from, now) { const o = it(id, now), r = retrievability(o, now); let w = 0.15 + 0.6 * (1 - r) + 0.3 * Math.min(1, (S.tick - o.seen) / 40); if (from) w += 0.7 * (1 - retrievability(tr(from, id, now), now)); if (id === from) w *= 0.2; return w; }
  function pick(from, pool, now) { let tot = 0, best = null; pool.forEach(id => { const w = weight(id, from, now); tot += w; S.cr[id] = (S.cr[id] || 0) + w; if (best === null || S.cr[id] > S.cr[best] + 1e-9) best = id; }); S.cr[best] -= tot; return best; }
  const byStrength = (pool, now) => pool.slice().sort((a, c) => (retrievability(it(c, now), now) - retrievability(it(a, now), now)) || (a < c ? -1 : 1));

  // ---------- session monitor: fatigue, frustration, breaks ----------
  let kitRep = null, kitAgainShown = false, sess = null, playing = false, paused = false, pauseInfo = null, task = null, lastItem = null, recent = [], streak = 0, errCount = 0, lastInputAt = 0, nextTaskAt = 0, sessionPlan = [], planProgress = { review: 0, weak: 0, apply: 0, check: 0 };
  const newSession = () => ({ mod: mod, active: 0, sinceBreak: 0, judged: 0, ok: 0, first: [], last: [], w30: [], best30: 0, rts: [], bestRt: null, downs: 0, breaks: 0, failRun: 0, reliefIn: 0, warm: 0, tiredFor: 0, snoozeUntil: 0, from: S.level, bestStreak: 0, F: 0, m0: JSON.parse(JSON.stringify(S.item)), capWarned: false, target: 0, cal: [], idleBars: 0 });
  function fatigue() {
    const acc30 = sess.w30.length >= 24 ? mean(sess.w30) : null; if (acc30 !== null) sess.best30 = Math.max(sess.best30, acc30);
    const rt = sess.rts.length >= 10 ? median(sess.rts) : null; if (rt !== null) sess.bestRt = sess.bestRt === null ? rt : Math.min(sess.bestRt, rt);
    const drop = acc30 === null ? 0 : c01((sess.best30 - acc30) / 0.25), slow = (rt === null || !sess.bestRt) ? 0 : c01((rt / Math.max(0.4, sess.bestRt) - 1.15) / 0.6);
    sess.F = 0.45 * drop + 0.25 * slow + 0.2 * c01((sess.sinceBreak / 60 - 12) / 18) + 0.1 * c01(sess.downs / 3); return sess.F;
  }
  // K2: patches the Hands selector's Both option (and its lock note) open in
  // place, the instant bothUnlocked() actually flips inside credit() below
  // -- never a full renderOpts() rebuild, so a mid-change select never
  // steals its own focus.
  function flipBothUnlockIfNeeded() { const o = document.querySelector('#optKbdHands option[value="both"]'); if (o) o.disabled = false; const lk = $('kbdBothLock'); if (lk) lk.remove(); if (DB.prefs.kbdHands === 'both') $('optKbdHands').value = 'both'; }
  function credit(id, q, from, warm, rt, outcome) {
    // A warm-up task is told "does not count" (see the hint text set at task
    // render: `t.warm ? t('coach.warmPrefix') : ''`, and the startSession()
    // coach message coach.warmUpTail, "... it does not
    // count."), so it must not touch the spaced-repetition model either: no
    // S.item/S.trans write, and no S.judged/S.ready/session counters below.
    if (warm || exploring) return; // F4 exploring: nothing is scored
    const out = outcome || gradeOutcome({ helped: false, assistance: null, q: q });
    // A helped element (Show me) is not a test: no review, no streak, no
    // level move, no judged count -- only the session's help counter moves.
    // See src/core/grade-outcome.js. Neither does it advance bothUnlocked():
    // a Show me pass is not evidence the hand was actually played.
    if (!out.review) { sess.helped = (sess.helped || 0) + 1; return; }
    // K2: capture whether Both is still locked BEFORE this element's review
    // is written below -- bothUnlocked() now reads reps, which review() is
    // what actually sets, so this is the earliest point a level-13 hands
    // element's grading can flip it from locked to unlocked.
    const wasHandsLocked = mod === 'kbd' && D().task === 'hands' && !D().timed && !bothUnlocked(S);
    recent.push(q > 0 ? 1 : 0); if (recent.length > 20) recent.shift(); streak = q > 0 ? streak + 1 : 0;
    const grade = GRADE_FOR_Q(q), before = it(id, modelNow);
    S.item[id] = Object.assign({ seen: before.seen }, review(before, { grade, now: modelNow }));
    if (wasHandsLocked && bothUnlocked(S)) flipBothUnlockIfNeeded();
    if (from && from !== id) S.trans[from + '>' + id] = review(tr(from, id, modelNow), { grade, now: modelNow });
    S.judged++; if (out.level) S.ready = clamp(S.ready + (q > 0 ? S.gain * q : -0.08), 0, 1);
    sess.judged++; if (q > 0) sess.ok++; if (sess.first.length < 30) sess.first.push(q > 0 ? 1 : 0); sess.last.push(q > 0 ? 1 : 0); if (sess.last.length > 30) sess.last.shift();
    sess.w30.push(q > 0 ? 1 : 0); if (sess.w30.length > 30) sess.w30.shift(); sess.bestStreak = Math.max(sess.bestStreak, streak);
    if (q > 0 && rt) { sess.rts.push(rt); if (sess.rts.length > 14) sess.rts.shift(); }
    sess.failRun = q > 0 ? 0 : sess.failRun + 1; if (sess.reliefIn > 0) sess.reliefIn--;
    if (sess.failRun >= 5 && sess.reliefIn === 0) { sess.failRun = 0; sess.reliefIn = 40; sess.warm = 4; coach('Rough patch. The next four are ones you know well, to reset. They do not count against you.'); }
    const F = fatigue(); sess.tiredFor = F >= 0.6 ? sess.tiredFor + 1 : Math.max(0, sess.tiredFor - 1);
    if (F >= 0.6) S.ready = Math.max(S.ready, 0.05);
    evaluate();
    if (sess.tiredFor >= 12 && sess.active > 240 && Date.now() > sess.snoozeUntil) takeBreak('tired');
  }
  function evaluate() {
    if (S.ready >= 1) {
      let hold = null, holdR = 1; poolFor(D()).forEach(id => { const o = it(id, modelNow), r = retrievability(o, modelNow); if ((o.reps < 2 || r < S.gate) && (!hold || r < holdR)) { hold = id; holdR = r; } });
      if (hold) { S.ready = 1; coach('Holding at this level: ' + inf(hold).short + ' is at ' + Math.round(holdR * 100) + '%. It needs ' + Math.round(S.gate * 100) + '% before we move on, so expect more of it.'); }
      else {
        const clean = recent.length >= 12 && mean(recent) >= 0.95; S.fast = clean ? S.fast + 1 : 0; let note = '';
        if (S.fast >= 3) { S.gain = Math.min(0.09, S.gain * 1.15); S.fast = 0; note = t('coach.fastPace'); }
        S.promo = { at: S.judged, level: S.level + 1 }; S.level++; S.ready = 0.2; const d = D();
        coach(t('coach.levelUp', { name: lvName(d.name), added: d.add ? t('coach.levelUpNew', { list: d.add.map(id => inf(id).short).join(', ') }) : '', note: note }));
        // B(C11a): a level move can put the kbd hand-off button in or out of
        // view (songFor(S.level) reads the new level), and renderOpts is
        // otherwise only called from setMod/tool buttons -- without this a
        // player who levels up mid-session would not see it until their next
        // instrument switch or reload.
        if (mod === 'kbd') renderOpts();
      }
    } else if (S.ready <= 0 && S.level > 1) {
      const tooSoon = S.promo.level === S.level && S.judged - S.promo.at < 40 && sess.F < 0.5; S.level--; S.ready = 0.5; sess.downs++; S.fast = 0;
      if (tooSoon) { S.gain = Math.max(0.025, S.gain * 0.85); S.gate = Math.min(0.75, S.gate + 0.05); coach('I moved you up too soon, so that is on me. Back to level ' + S.level + ', and from now on I will ask for ' + Math.round(S.gate * 100) + '% on everything before moving up.'); }
      else coach('Stepping back to level ' + S.level + ' to rebuild. That is normal; it comes back faster the second time.');
      if (mod === 'kbd') renderOpts();
    }
  }

  // ---------- building the next exercise ----------
  function mixKind() { const kinds = []; MODS[mod].levels.forEach(l => { const t = l.task || 'one'; if (kinds.indexOf(t) < 0) kinds.push(t); }); S.acc.mix = ((S.acc.mix || 0) + 1) % kinds.length; return kinds[S.acc.mix]; }
  function resolveTaskKind(d) {
    let kind = d.task || 'one', warm = false, pool;
    if (kind === 'mix') { kind = mixKind(); }
    const dd = Object.assign({}, d, { task: kind }); if (d.task === 'mix') { if (kind === 'chord') dd.pool = 'c'; if (kind === 'hands') dd.pool = 'j'; if (kind === 'seq' && !dd.len) dd.len = 3; }
    pool = poolFor(dd);
    // B1(4): for a dedicated 'hands' task, suffix the pool to the current
    // mode ('j1r'/'j1l') so a right/left-only pass credits its own id, never
    // the shared 'j1' both-hands id. (Level 17+'s mixed 'seq'/'one' pools can
    // still hand out a plain 'j<n>' id here -- that element is always graded
    // as both-hands, by id, wherever it is graded; see handsModeFromId.) K2:
    // a dedicated 'hands' task also runs through effectiveHands(), which
    // gates a saved 'both' preference down to 'right' until bothUnlocked()
    // -- each hand alone actually PLAYED (a graded attempt) at least once --
    // says the level 13 drill may run both hands together; the raw
    // preference itself is never rewritten. The live flip itself now lives
    // in credit() (see flipBothUnlockIfNeeded), fired exactly when that
    // grading happens, not here at task-build time.
    // K3: level 14 (d.timed) is its own dedicated 'hands' task, but the
    // Hands selector's lock/gate is scoped to the untimed level-13 drill --
    // a timed pair always requires both hands, whatever the selector reads
    // -- so the gate skips a timed level entirely.
    const handsPref = d.task === 'hands' && !d.timed ? effectiveHands(DB.prefs.kbdHands, bothUnlocked(S)) : DB.prefs.kbdHands;
    // Only a PLAIN 'j<n>' id ever gets a hand suffix appended -- an already-
    // suffixed id (level 14's 'j<n>t', which a level 17+ mixed 'hands' task
    // can also hand out via dd.pool='j' with no sfx filter) must never come
    // out as 'j1tr': that matches no id parseId() recognises at all.
    if (kind === 'hands') { const handsSuf = handsPref === 'right' ? 'r' : handsPref === 'left' ? 'l' : ''; if (handsSuf) pool = pool.map(id => /^j\d+$/.test(id) ? id + handsSuf : id); }
    if (sess.warm > 0) { sess.warm--; warm = true; const base = kind === 'bar' || kind === 'kit' ? kind : kind === 'chord' ? 'chord' : 'one'; kind = base; pool = byStrength(pool, modelNow).slice(0, Math.max(2, Math.ceil(pool.length / 2))); }
    // F7: the one "end on a win" item is a single well-known element that does not count, whatever this level would hand out.
    if (sess && sess.winId) { warm = true; pool = [sess.winId]; kind = sess.winId[0] === 'c' ? 'chord' : 'one'; }
    return { kind: kind, warm: warm, pool: pool };
  }
  function applySessionPlan(d, M, warm, kind, pool) {
    // Today's plan (src/core/curriculum.js's planSession, ordered by
    // nextPlanStep) steers an ordinary (non-warm-up) level task through its
    // four blocks in turn -- review what came due, drill the weakest active
    // skill on its own, use it inside a short phrase, then check it blind --
    // before falling back to this level's usual chooser once nextPlanStep()
    // returns null. Warm-up keeps its existing precedence: while `warm` is
    // true above the plan is left untouched, so it resumes exactly where it
    // left off once the warm-up run ends.
    let planKind = null, planBlind = !!d.blind, seqLen = d.len || 2, planApplyId = null;
    // The plan only ever steers a pitched-item drill (one/chord/seq, or a
    // mix level that draws from those) with a real answer to give -- ear
    // training (M.input === 'answer') and the non-pitched level kinds
    // (hands, bar, kit, bar2, run, hold) build their own items/choices from
    // this level's own pool and must come out of buildLevelTask untouched,
    // never forced into a plan-shaped 'one'/'chord'/'seq' task.
    const planEligible = !warm && M.input !== 'answer' && (d.task === 'one' || d.task === 'chord' || d.task === 'seq' || d.task === 'mix' || !d.task);
    if (planEligible && sessionPlan && sessionPlan.length) {
      const step = nextPlanStep(sessionPlan, planProgress);
      if (step) {
        // Every plan step's ids are filtered to this level's OWN current
        // pool (poolFor(dd), computed above), never the wider activeItems
        // list -- an id the level itself would never hand out is not one
        // the plan may force on it either. An empty result after that
        // filter just means this step has nothing this level can use right
        // now: consume it (advance planProgress) and fall through to the
        // level's ordinary chooser for this one task, same as if no plan
        // were active.
        const stepIds = step.ids.filter(id => pool.indexOf(id) >= 0);
        if (!stepIds.length) { planProgress[step.kind] = (planProgress[step.kind] || 0) + 1; }
        else if (step.kind === 'apply') { planKind = step.kind; planBlind = !!step.blind; kind = 'seq'; seqLen = 3; planApplyId = stepIds[0]; }
        else {
          // The plan's very first task of the session landing on a single-id
          // pool that is exactly whatever task (warm-up, or none) just
          // finished would force mk() below to touch that S.item entry
          // twice back to back with no anti-repeat guard possible -- a
          // one-id pool gives pick() no other candidate. That is a
          // coincidence of the warm-up/session-start handoff, not one of
          // the plan's own intentional repeats (review handing straight to
          // weak on the SAME id, or weak's own three-in-a-row, are both
          // fine and left alone here since planProgress is no longer all
          // zero by the time those run). Leave the plan unconsumed just
          // this once; a normal task runs instead and moves lastItem on,
          // so the plan's next call always succeeds.
          const firstPlanTask = !planProgress.review && !planProgress.weak && !planProgress.apply && !planProgress.check;
          if (!(firstPlanTask && stepIds.length === 1 && stepIds[0] === lastItem)) {
            planKind = step.kind; planBlind = !!step.blind;
            pool = stepIds; kind = stepIds.every(id => id[0] === 'c') ? 'chord' : 'one';
          }
        }
      }
    }
    return { kind: kind, pool: pool, planKind: planKind, planBlind: planBlind, seqLen: seqLen, planApplyId: planApplyId };
  }
  // F13: single notes only (chords and hands-together are not a phrase to shift); ids stay put so progress is still counted per lesson note, only the pitch asked for moves by whole octaves.
  function fitKbdToRange(t) { const r = activeMidiRange(); if (!r || !t.els.length || !t.els.every(e => e.id[0] === 'n' && e.info.kind === 'note')) return; const f = fitToRange(t.els.map(e => e.info.midi), r.range); if (f.shift) t.els.forEach((e, i) => { e.info = inf('n' + f.notes[i]); }); }
  function fillTaskItems(t, kind, pool, d, M, seqLen, planApplyId, mk) {
    if (kind === 'one' || kind === 'chord' || kind === 'hold' || kind === 'hands') t.els.push(mk(pick(lastItem, pool, modelNow)));
    else if (kind === 'seq') {
      let from = lastItem; for (let i = 0; i < seqLen; i++) { const id = pick(from, pool, modelNow); t.els.push(mk(id)); from = id; }
      if (planApplyId && !t.els.some(e => e.id === planApplyId)) t.els[t.els.length - 1] = mk(planApplyId);
    }
    else if (kind === 'run') {
      const notes = pool.filter(id => id[0] === 'n' || id[0] === 'w'), start = pick(lastItem, notes, modelNow), pre = start[0], all = notes.map(id => +id.slice(1)).sort((a, b) => a - b), lo = all[0], hi = all[all.length - 1], white = [0, 2, 4, 5, 7, 9, 11];
      let m = +start.slice(1), dir = gate('runDir', 0.5) ? 1 : -1; if (white.indexOf(pc(m)) < 0) m++; const seq = [m];
      for (let i = 0; i < 4; i++) { let nx = m + dir; while (white.indexOf(pc(nx)) < 0) nx += dir; if (nx > hi || nx < lo) { dir = -dir; nx = m + dir; while (white.indexOf(pc(nx)) < 0) nx += dir; } m = nx; seq.push(m); }
      seq.forEach(x => t.els.push(mk(pre + x)));
    }
    else if (kind === 'ear') { /* no items yet: the answer post-step in buildLevelTask draws one */ }
    else if (kind === 'bar') {
      let left = 4, from = lastItem, guard = 0; while (left > 0 && guard++ < 12) { const fit = pool.filter(id => CELLS[id.slice(1)].b <= left); const id = pick(from, fit.length ? fit : ['rq'], modelNow); t.els.push(mk(id)); left -= CELLS[id.slice(1)].b; from = id; }
      if (!t.els.some(e => e.info.on.length)) { t.els[0] = mk('rq'); }
    }
    else if (kind === 'kit') {
      // a failed bar still owed a repeat replays the same level and bar (S.tick untouched, so the bar order is unchanged); otherwise pick as before
      const R = kitRepeatFor(kitRep, mod, S.level); kitRep = R;
      const L = R ? R.L : d.bars ? d : M.levels[S.tick % M.levels.length], b = R ? R.bar : L.bars[S.tick % L.bars.length]; if (!R) S.tick++;
      t.kit = { metre: L.metre, bpm: d.bars ? L.bpm : L.bpm + 6 * (S.level - M.levels.length), swing: L.swing || 0, bar: b, name: L.name, L: L, tryNo: R ? R.tries + 1 : 1 }; t.els = [{ id: 'kit', info: { label: lvName(L.name) }, failed: false, t0: 0, rt: 0, reveal: false }];
    }
    else if (kind === 'bar2') {
      const variants = d.bars || [[['qr']]], cells = variants[S.tick % variants.length]; S.tick++; t.rCells = cells; t.els = [{ id: 'bar2', info: { label: lvName(d.name) }, failed: false, t0: 0, rt: 0, reveal: false }];
    }
  }
  function buildLevelTask() {
    const d = D(), M = MODS[mod];
    const rk = resolveTaskKind(d), warm = rk.warm;
    const pl = applySessionPlan(d, M, warm, rk.kind, rk.pool), kind = pl.kind, pool = pl.pool, planKind = pl.planKind, planBlind = pl.planBlind;
    const t = { kind: kind, els: [], idx: 0, warm: warm, limit: d.limit || 8, ref: d.ref || 'none', blind: planBlind, t0: now(), done: false, revealed: false };
    // K3/K4: any element whose id isStagedPairId (a level 14/15/16 j<n>t /
    // j<n>h / j<n>d, however it was reached -- the dedicated level, warm-up,
    // or a level 17+ mix's 'one'/'seq' pool) gets its own e.pair scratchpad:
    // LEARN/CHECK phase, the per-pitch note-on/note-off timestamps
    // gradeTimedPair/gradeHeldBass read, `notes` (level 15's melody
    // note-ons), `rhOns`/`rhOffs` (level 16's right-hand onsets/releases)
    // and `last` (level 16's latest per-hand verdict, which survives a
    // reset -- see onNote's split branch below). Plain objects/arrays, not
    // Maps/Sets, so hook.cur() (a straight object copy across the debug-hook
    // boundary) serialises it whole for a test.
    const mk = id => { S.tick++; it(id, modelNow).seen = S.tick; const e = { id: id, info: inf(id), failed: false, t0: 0, rt: 0, reveal: shouldReveal({ exposures: it(id, modelNow).reps }) && !planBlind }; if (isStagedPairId(id)) e.pair = { phase: 'learn', on: {}, off: {}, learnOn: [], notes: [], rhOns: [], rhOffs: [], last: null }; return e; };
    fillTaskItems(t, kind, pool, d, M, pl.seqLen, pl.planApplyId, mk);
    if (mod === 'kbd') fitKbdToRange(t); // F13: a stored keyboard range keeps the target notes playable
    if (M.input === 'answer') { t.kind = 'ear'; if (!t.els.length) t.els.push(mk(pick(lastItem, pool, modelNow))); const e = t.els[0], fam = pool.filter(id => id[0] === e.id[0] && (e.id[0] !== 'i' || id.slice(-1) === e.id.slice(-1))); t.choices = fam.slice().sort((a, b) => (inf(a).semi || 0) - (inf(b).semi || 0) || (a < b ? -1 : 1)); t.root = 55 + ((S.tick * 5) % 12); }
    if (planKind) planProgress[planKind] = (planProgress[planKind] || 0) + 1;
    return t;
  }

  // ---------- talking to the player ----------
  // #feedback lives inside #mainArea, which is hidden while a panel is open,
  // so a panel's say() would be invisible. Mirror it into the panel's own
  // status line whenever one is open.
  const say = (t, cls) => { const f = $('feedback'); f.textContent = t; f.className = cls || ''; $('feedbackCard').hidden = !t; const p = $('panelSay'); if (p) { p.textContent = panels.current() ? t : ''; p.className = 'panel-say ' + (cls || ''); } };
  const coach = t => { $('coach').textContent = t; if (!$('settingsView').hidden) $('settingsSay').textContent = t; };
  const cur = () => task && task.els[task.idx];
  let pressed = {}, heard = null, held = [], holdFor = 0, holdCents = [], wrongFor = 0, lastFired = -1, stableN = 0, stableMidi = -1, released = true, flashBad = -1e12, flashGood = -1e12;
  let ringAgo = [], noPitchFor = 0; // a re-pluck is judged against the ring as it was a few frames back; a short gap in the pitch reading does not restart a pluck
  let ringEnv = 0; // Q10d-3: decaying loudest recent pluck level; an onset below it is the ring wobbling, not a new pluck
  let quietFor = 0, quietSeen = false; // Q10d-2: delivered quiet time (dt, not frames) toward releasing a ringing pluck; the first quiet frame starts the clock
  // Field report: a strummed chord on a single-note item clears no gate the
  // app judges (see src/audio/input-diagnosis.js), so onPitch's early
  // returns below used to leave the learner with no note, no message, no
  // explanation. diagInputFrames is a rolling window of recent {rms,
  // clarity} readings fed to diagnoseInput() so the coach line can say WHICH
  // of silent / too-quiet / unclear-chord is actually happening, instead of
  // saying nothing at all. diagLastState tracks the last state a message was
  // shown for so a held state doesn't re-say the same line every frame.
  let diagInputFrames = [], diagLastState = null, diagSince = null, diagShown = null, diagBefore = ''; // diagSince: when this run of listening began; diagShown/diagBefore: the warning on the coach line and the line it replaced
  const DIAG_WINDOW_SEC = 1.5;

  function playRef(t) {
    ensureAudio(); const at = now() + 0.05, e = t.els[0];
    if (t.kind === 'ear') { const i = e.info; if (i.kind === 'interval') { const a = t.root, b = i.dir === 'd' ? a - i.semi : a + i.semi; if (i.dir === 'h') { tone(a, at, 1.4); tone(b, at, 1.4); } else { tone(a, at, 0.8); tone(b, at + 0.75, 1.1); } t.played = [a, b]; } else { t.played = i.pcs.map(x => t.root + x); t.played.forEach(m => tone(m, at, 1.6, 0.16)); } return; }
    if (mod === 'voice') { const tonic = e.info.tonic; if (t.ref === 'target') t.els.forEach((el, k) => tone(el.info.midi, at + k * 0.8, 0.75)); else { tone(tonic, at, 0.9); } }
    else if (MODS[mod].staff && $('optRef') && $('optRef').checked) t.els.forEach((el, k) => tone(el.info.midi, at + k * 0.8, 0.75));
  }
    // t is the task in present(); tl is the i18n t() imported under another name for this function.
  // A hand needs a moment to find the next note, so its timer starts after this; a note played sooner still counts.
  // shortcut: plucked instruments only, extend when a player of another instrument asks for the same.
  const GET_READY_SEC = 1.5, NOW_CUE_SEC = 0.6;
  function stageCue() { const e = playing && task && !task.done ? cur() : null; if (!e || !e.readyUntil || e.failed) return ''; const el = now() - e.readyUntil; return el < 0 ? t('stage.getReady') : el < NOW_CUE_SEC ? t('stage.now') : ''; }
  function present() {
    const t = task, M = MODS[mod], e = cur(); t.t0 = now(); if (e) e.t0 = now(); held = []; holdFor = 0; holdCents = []; wrongFor = 0; if (!heard || (heard.rms !== 0 && heard.rms < releaseFloor(gates))) released = true; // an exact-0 frame is a capture dropout, not quiet (as in the quiet rule below)
    $('choices').hidden = t.kind !== 'ear'; $('replayBtn').hidden = !(t.kind === 'ear' || mod === 'voice'); $('showMeBtn').hidden = t.kind === 'ear' || t.kind === 'bar' || t.kind === 'bar2' || t.kind === 'kit';
    let p = '', h = '';
    if (t.kind === 'ear') { p = e.info.kind === 'interval' ? 'Which <b>interval</b>?' : 'Which <b>chord</b>?'; h = 'Listen, then choose. Number keys work too.'; const box = $('choices'); box.innerHTML = ''; t.choices.forEach((id, k) => { const b = document.createElement('button'); b.type = 'button'; b.id = 'ch-' + id; b.textContent = (k + 1) + '. ' + inf(id).label; b.addEventListener('click', () => { b.blur(); answer(id, 'screen-tap'); }); box.appendChild(b); }); playRef(t); }
    else if (t.kind === 'bar') { p = 'Read it, then <b>tap it</b>'; h = 'Four clicks to get ready, then tap the bar in time.'; startBar(); }
    else if (t.kind === 'bar2') { p = 'Read it, then <b>tap it</b>'; h = 'Listen for the count-in, then tap the bar (or bars) in time.'; startBar2(); }
    else if (t.kind === 'kit') { p = 'Read it, then <b>play it</b>'; h = (t.kit.bar.tip ? t.kit.bar.tip + ' ' : '') + 'Listen for the count-in, then play the bar on the drums it shows.'; if (t.kit.tryNo > 1) { const again = tl('kit.again', { n: t.kit.tryNo, max: KIT_MAX_TRIES }); coach(again); h = again + ' ' + h; kitAgainShown = true; } else if (kitAgainShown) { kitAgainShown = false; coach(''); } startKitBar(); }
    else if (t.kind === 'groove') { p = 'Play ' + t.els.map(el => promptFor(el.info, el.reveal)).join(' → ') + ' — <b>in time</b>'; h = 'Four clicks to count in, then play each note on the beat.'; startGroove(); }
    else { const verb = mod === 'voice' ? 'Sing' : 'Play'; p = verb + ' ' + t.els.map((el, k) => (k === t.idx ? '<b>' : '') + promptFor(el.info, el.reveal) + (k === t.idx ? '</b>' : '')).join(' → '); if (t.kind === 'hold') p = (mod === 'voice' ? 'Hold ' : 'Hold ') + '<b>' + e.info.label + '</b> for two seconds'; h = hintFor(e); playRef(t); if (M.input === 'pluck') e.t0 = e.readyUntil = now() + GET_READY_SEC; }
    $('prompt').innerHTML = p; $('hint').textContent = (t.warm ? tl('coach.warmPrefix') : '') + h; updateDesc(); updateHowPeek();
  }
  function hintFor(e) {
    const i = e.info;
    if (i.string && MODS[mod].fretless) return (e.reveal ? i.label + '. The dot shows the position.' : 'Find this pitch on the string.') + ' There is no fret to feel for — match the pitch, and the gauge shows sharp or flat.';
    if (i.string) return coreHintFor(i, e.reveal);
    if (i.anywhere) return 'Any string, any octave.';
    if (i.kind === 'chord') return 'All the notes together: ' + i.pcs.map(x => NAMES[x]).join(', ') + '.';
    if (i.kind === 'hands-together') {
      const stage = handsStageFromId(e.id);
      if (stage === 'held') {
        const mel = heldBassMelody(i.ex);
        return 'Left hand: finger ' + i.ex.lh.finger + ', ' + nname(i.ex.lh.midi) + ' — hold it down. Right hand plays ' + mel.map(n => nname(n.midi) + ' (finger ' + n.finger + ')').join(', ') + ' over it, while the left hand keeps holding. Screen taps: practice only — held notes need a MIDI keyboard or computer keys.';
      }
      if (stage === 'split') {
        return 'Right hand: two even notes, ' + nname(i.ex.rh.midi) + ' then ' + nname(i.ex.rh.midi) + ' again. Left hand: one long note, ' + nname(i.ex.lh.midi) + ', held under both. Screen taps: practice only -- held notes need a MIDI keyboard or computer keys.';
      }
      if (stage === 'position') {
        return 'Right hand: finger ' + i.ex.oldRh.finger + ', ' + nname(i.ex.oldRh.midi) + '. Left hand: finger ' + i.ex.lh.finger + ', ' + nname(i.ex.lh.midi) + ', held throughout. Partway through, without lifting the left hand, move the right hand up to ' + nname(i.ex.rh.midi) + ' and play the same shape there.';
      }
      if (isTimedPairId(e.id)) return 'Right hand: finger ' + i.ex.rh.finger + ', ' + nname(i.ex.rh.midi) + '. Left hand: finger ' + i.ex.lh.finger + ', ' + nname(i.ex.lh.midi) + '. First play them together at your own pace; then press both at the same moment and let go together. Screen taps: practice only -- held notes need a MIDI keyboard or computer keys.';
      const hMode = handsModeFromId(e.id);
      if (hMode === 'right') return 'Right hand: finger ' + i.ex.rh.finger + ', ' + nname(i.ex.rh.midi) + '. The left hand (' + nname(i.ex.lh.midi) + ') may play along but is not checked. A MIDI keyboard or two hands on the computer keys grades the right-hand note exactly; a microphone grades it approximately.';
      if (hMode === 'left') return 'Left hand: finger ' + i.ex.lh.finger + ', ' + nname(i.ex.lh.midi) + '. The right hand (' + nname(i.ex.rh.midi) + ') may play along but is not checked. A MIDI keyboard or two hands on the computer keys grades the left-hand note exactly; a microphone grades it approximately.';
      return fingeringLabel(i.ex) + ' (' + nname(i.ex.rh.midi) + ' right hand, ' + nname(i.ex.lh.midi) + ' left hand). A MIDI keyboard or two hands on the computer keys grades both notes exactly: press them at the same moment. Letting go is not timed here. A microphone only hears one note at a time, so that grading is approximate.';
    }
    if (mod === 'voice') return task.ref === 'target' ? 'You heard the note. Sing it back in any octave and hold it.' : 'You heard Do. Find ' + i.short + ' from it.';
    if (MODS[mod].staff) return t('hint.staffNote', { label: i.label });
    if (mod === 'mallet-percussion') return e.reveal ? t('hint.newBar') : '';
    return e.reveal ? 'New key: it is lit up this time.' : '';
  }
  function refreshPrompt() { if (!task || task.kind === 'ear' || task.kind === 'bar' || task.kind === 'hold') return; const verb = mod === 'voice' ? 'Sing' : 'Play'; $('prompt').innerHTML = verb + ' ' + task.els.map((el, k) => (k === task.idx ? '<b>' : '') + promptFor(el.info, el.reveal) + (k === task.idx ? '</b>' : '')).join(' → '); const e = cur(); if (e) $('hint').textContent = (task.warm ? t('coach.warmPrefix') : '') + hintFor(e); updateDesc(); updateHowPeek(); }
  // text mirror of the canvas for the visually-hidden #cvDesc element (unit 7.7 item 1):
  // revealed mirrors the current element's own reveal/failed flag, never invents one.
  function updateDesc() { const el = $('cvDesc'); if (!el) return; if (task && task.kind === 'groove') { el.textContent = 'Play in time: ' + task.els.map(x => promptFor(x.info, x.reveal)).join(', ') + '. Four clicks to count in, then play each note on the beat.'; return; } const e = cur(); const revealed = task && task.kind === 'ear' ? !!task.revealed : !!(e && (e.reveal || e.failed)); el.textContent = task && task.kind === 'kit' ? 'Drum kit, ' + task.kit.name + ': ' + task.kit.bar.hits.map(h => (h.flam ? 'a flam on ' : '') + h.pieces.map(kitName).join(' with ') + (h.sticking ? ' (' + tl('kit.stick.' + h.sticking) + ')' : '')).join(', then ') + '. Play it after the count-in.' : describeTask(task, { revealed: revealed, fretless: !!MODS[mod].fretless }); }
  // "How to play this" peek (C1a): the SAME Fingerings-panel diagram Songs'
  // own inline expander shows for a lesson step (renderHowInline, src/ui/
  // fingerings.js), dropped beside the active note here instead. Never
  // calls openPanel('fingerings') -- its first line unconditionally ends
  // the running session (see openPanel below) -- so peeking costs nothing:
  // the session and the task both survive. Hidden under the exact same
  // conditions as showMeBtn (ear/bar/bar2/kit have no single active note to
  // draw a fingering for), plus whenever the current element has no plain
  // sounding pitch (a chord or hands-together item), the mod's instrument
  // has no how diagram at all (renderHowInline returns null for the wind
  // picker), or the mod is the keyboard or mallet percussion: the practice
  // canvas already is the keyboard (or bar row), and a shown peek would shrink it to
  // styles.css's 16/6 (#howPeekHost :has() rule) below the touch floor.
  function updateHowPeek() {
    const host = $('howPeekHost'); if (!host) return; host.textContent = '';
    const e = cur(), instrument = instrumentById[mod];
    if (!task || task.done || !e || mod === 'kbd' || mod === 'mallet-percussion' || $('showMeBtn').hidden || !instrument || e.info.midi === undefined) { host.hidden = true; return; }
    const setup = instrumentSetup(instrument, { fingeringsStore: (DB.panels && DB.panels.fingerings) || null, prefs: DB.prefs });
    const rendered = renderHowInline(host, instrument, e.info.midi, setup);
    if (!rendered) { host.hidden = true; return; }
    host.hidden = false;
    // Using the peek marks the SAME element helped as Show me (B3) -- help,
    // not a test: no SRS review, no streak break, no level setback, and (via
    // credit()'s existing assistance: e.helped ? 'shown' : ... line) the
    // same "shown" DB.events row Show me leaves. Deliberately does not
    // re-render this host (no refreshPrompt() call here) -- the host is
    // rebuilt fresh only when the active note itself changes, so the peek
    // the learner just opened does not collapse itself under their cursor.
    rendered.toggle.addEventListener('click', () => { if (rendered.toggle.getAttribute('aria-expanded') === 'true' && !e.failed && !e.helped) { e.helped = true; e.reveal = true; updateDesc(); } });
  }

  // ---------- judging ----------
  const timeQ = (rt, limit) => rt <= 0.4 * limit ? 1 : clamp(1 - 0.4 * (rt - 0.4 * limit) / (0.6 * limit), 0.6, 1);
  function passEl(extraQ, msg, assistance, input) {
    const e = cur(); e.rt = Math.max(0, now() - e.t0); e.q = e.failed ? 0 : timeQ(e.rt, task.limit) * (extraQ === undefined ? 1 : extraQ); if (assistance) e.assistance = assistance; if (typeof input === 'string') e.input = input; flashGood = performance.now(); lastInputAt = now();
    if (!e.failed && !e.helped) say(msg || (inf(e.id).short + ': yes, in ' + e.rt.toFixed(1) + ' s.'), 'ok'); else say('That is the one. ' + inf(e.id).short + (e.info.string ? ' lives on string ' + e.info.string + (e.info.fret ? ', fret ' + e.info.fret : ', open') : '') + '.', '');
    task.idx++; held = []; holdFor = 0; holdCents = []; wrongFor = 0;
    if (diagShown && $('coach').textContent === diagShown) { coach(diagBefore); } diagInputFrames = []; diagLastState = null; diagSince = null; diagShown = null; // a pass starts the listening afresh: no warning left beside it
    if (task.idx >= task.els.length) finishTask(); else { cur().t0 = now(); refreshPrompt(); }
  }
  function failEl(msg, confKey) { const e = cur(); if (!e) return; if (!e.failed) { e.failed = true; e.reveal = true; } if (confKey) S.conf[confKey] = (S.conf[confKey] || 0) + 1; flashBad = performance.now(); say(msg, 'no'); updateDesc(); }
  function finishTask() {
    // `t`, never `task`, below: credit() can call takeBreak('tired'), which sets task = null mid-loop.
    const t = task; t.done = true; let from = lastItem, anyFail = false;
    // One learning-event row per judged element (plan 6.4), warm-up
    // included -- a warm-up still tells a later reader what was practised,
    // it just never touches the SRS model (see credit()'s `warm` early
    // return above). `dims.pitch` is the one dimension a built-in drill
    // ever judges here (q > 0 is the whole pass/fail signal); `input` is
    // the route of the passing note (passEl's 4th argument, threaded down
    // from onNote()'s `source`) and is left off rather than guessed when
    // no route was passed: the debug hook or grooveInject calling onNote
    // with no third argument, and onPitch's own pluck-chord and sustain
    // passEl calls (microphone rows, never a kbd note).
    t.els.forEach(e => { credit(e.id, e.q || 0, from, t.warm || e.noCredit, e.rt, gradeOutcome({ helped: !!e.helped, failed: !!e.failed, assistance: e.assistance || null, q: e.q || 0 })); logEvent(makeEvent({ instrument: mod, skill: e.id, source: t.warm ? 'warmup' : 'drill', assistance: e.helped ? 'shown' : (e.assistance || 'none'), dims: { pitch: e.q > 0 ? 'ok' : 'miss' }, unassessed: [], activeMs: Math.round((e.rt || 0) * 1000), bpmTarget: null, bpmActual: null, hands: e.info.kind === 'hands-together' ? handsModeFromId(e.id) : undefined, input: e.input }, { now: modelNow })); from = e.id; if (!(e.q > 0)) anyFail = true; });
    lastItem = from; if (sess) sess.lastMiss = anyFail; nextTaskAt = now() + (anyFail ? 1.5 : 0.7); if (t.kind === 'ear') nextTaskAt = now() + (anyFail ? 2.6 : 1.1); save(); showAll();
    if (t.onDone) t.onDone(); // a captured-melody chunk advances (or repeats) once its rows are logged
  }
  // a played note (MIDI key, screen key, or a plucked note the microphone
  // recognised); `source` is 'midi' for a real MIDI note-on, 'computer-key'
  // for the physical-keyboard keydown branch, 'screen' for a canvas tap or
  // canvas Enter/Space, and 'mic' for the microphone path -- left undefined
  // when a caller passes none (the debug hook, grooveInject).
  // A built-in drill/warm-up row now records this route as `input` (passed
  // through passEl to finishTask's logEvent); a song step still only ever
  // gets 'midi' or 'computer-key' forwarded to it (see the comment at the
  // forwardSongNote call below). A canvas tap or a mic note never reaches a
  // song step at all: openPanel() hides #mainArea (so #cv) and clears `task`
  // (so onPitch returns before calling onNote) the moment Songs opens. Besides (a) the plain-text "heard"
  // messages below and (b) hands-together grading using the real MIDI
  // held-note set instead of the note-on timer window, it is now also
  // handed straight through to forwardSongNote() so a song practice
  // attempt can tell a real keyboard from a stand-in the same way
  // (src/ui/songs.js's advance()) -- never anything about credit, mastery or
  // pass/fail, which stay blind to it.
  let kitRawNote = null; // set only while one MIDI note-on is handled, and only when a learned pad list turned the device's own note into another one: that raw note, so the heard line can say so
  let kitHatShared = false; // set only while one MIDI note-on is handled: this device sends one note for closed and open hi-hat, so the hit also counts for the other hat piece
  let midiMisses = []; // F13: consecutive wrong MIDI notes, oldest first (onNote below)
  function onNote(midi, exact, source) {
    if (source) kbdTyping = source === 'computer-key'; // the keys wear their computer letters only while the computer keyboard is what is playing them
    // Songs only ever learn a route they already understand (a real
    // keyboard or a stand-in for one). 'screen' and 'mic' cannot arrive here
    // while a song is open (see openPanel()), so this gate only matters if a
    // later UI change makes #cv reachable during songs: such a tap would
    // then reach advance() with no route, and its row keeps `input` off
    // rather than guessed (src/ui/songs.js's advance()).
    forwardSongNote(midi, exact, undefined, (source === 'midi' || source === 'computer-key') ? source : undefined, kitHatShared);
    // "Calibrate timing" listens for taps, and a MIDI keyboard or drum set
    // is a tap source like the space bar: route the hit to onTap() before
    // the drum-kit branch and the not-judging message below can call it a stray note.
    if (calRun) { onTap(); return; }
    if (MODS[mod] && MODS[mod].kit) { const p = pieceForMidi(midi); if (p === null) coach('MIDI note ' + midi + ' is not one of the drums on this kit' + (playing ? ', so it counts as an extra hit.' : '.')); else if (!playing) coach(kitName(p) + ' heard' + (kitRawNote === null ? '' : ' (note ' + kitRawNote + ', learned as ' + kitName(p) + '; General MIDI says ' + gmDrumName(kitRawNote) + ')') + ' — start an exercise to see it judged.'); onHit(p, tapAudioTime(), source, kitHatShared ? hatPartner(p) : null); return; }
    lastInputAt = now(); pressed[midi] = performance.now();
    if (source === 'midi') { const notJudging = !playing || !task || task.done; const outOfView = !notJudging && mod === 'kbd' && (midi < kbdRange()[0] || midi > kbdRange()[1]); if (notJudging) coach(nname(midi) + ' heard' + (playing ? '.' : ' — start an exercise to see it judged.')); else if (outOfView) coach(nname(midi) + ' heard, but that key is not drawn on screen right now.'); }
    if (!playing || !task || task.done) return; const e = cur(); if (!e) return; const i = e.info;
    if (MODS[mod].input === 'tap') { onTap(); return; }
    if (task.kind === 'groove') { grooveOnset(midi); return; }
    if (i.kind === 'chord') { if (!exact) return; held.push({ p: pc(midi), t: now() }); held = held.filter(x => now() - x.t < 1.5); const got = {}; held.forEach(x => { got[x.p] = 1; }); if (i.pcs.indexOf(pc(midi)) < 0) { failEl(nname(midi) + ' is not in ' + i.label + ' (' + i.pcs.map(x => NAMES[x]).join(', ') + ').', e.id + '>x' + pc(midi)); held = []; return; } if (i.pcs.every(x => got[x])) passEl(undefined, undefined, undefined, source); return; }
    if (i.kind === 'hands-together') { onHandsTogetherNote(e, i, midi, exact, source); return; }
    if (i.kind !== 'note') return;
    const policy = i.anywhere ? 'fold' : (OCTAVE_POLICY[mod] || 'fold');
    const judged = judgePitch({ heardMidi: midi, targetMidi: i.midi, policy });
    if (judged.ok) { midiMisses = []; passEl(undefined, undefined, undefined, source); return; }
    // F13: a run of MIDI misses all one distance off reads as the keyboard's octave/transpose
    // button, not the learner (src/core/wrong-note.js midiShift); any other route breaks the run.
    midiMisses = source === 'midi' ? midiMisses.concat([{ heardMidi: midi, targetMidi: i.midi }]).slice(-SHIFT_RUN) : [];
    const shift = midiShift(midiMisses);
    const where = shift ? midiShiftHint(shift) : wrongNoteHint({ heardMidi: midi, targetMidi: i.midi, policy, fretted: !!i.string && !MODS[mod].fretless, input: source, name: nname });
    const wn = (x, oct) => i.written === undefined ? nname(x, oct) : nname(writtenMidi(i, x), oct), oct = !!i.string && wn(midi) === wn(i.midi); failEl('That was ' + wn(midi, oct) + ', the note is ' + wn(i.midi, oct) + '. ' + where, e.id + '>' + wn(midi)); // transposing winds: both names in the written key the prompt uses
  }
  // onNote's hands-together branch: the stage machine lives in src/core/hands-together-stage.js (pure, table-tested); this applies its verdict to the UI.
  function handsCtx(e) { return { id: e.id, ex: e.info.ex, pair: e.pair, held: held, now: now, perfNow: () => performance.now(), noteState: noteState, realMidiHeld: realMidiHeld, nname: nname }; }
  function applyHandsVerdict(v) { if (v.held) held = v.held; v.acts.forEach(a => { if (a.t === 'fail') failEl(a.msg, a.key); else if (a.t === 'pass') passEl(a.q, a.msg, a.assist, a.input); else if (a.t === 'say') say(a.msg, a.cls); else refreshPrompt(); }); }
  function onHandsTogetherNote(e, i, midi, exact, source) { applyHandsVerdict(stepHandsTogether(handsCtx(e), { type: 'on', midi: midi, exact: exact, source: source })); }
  // K3/K4: the note-off half of levels 14-16's CHECK phase (onNote above
  // handles every note-on). Only a real MIDI or computer-key release
  // reaches here (handleMidiMessage's note-off branch, keyup) -- a screen
  // tap or the debug hook never fires this, so a CHECK-phase pair can only
  // ever pass on real held-note evidence. Ignored outside CHECK (LEARN's
  // note-offs mean nothing) -- that gate sits in the stage machine's stepOff.
  function onNoteOff(midi, source) {
    if (!playing || !task || task.done) return; const e = cur(); if (!e || !e.pair) return;
    applyHandsVerdict(stepHandsTogether(handsCtx(e), { type: 'off', midi: midi, source: source }));
  }
  function answer(id, input) {
    lastInputAt = now(); if (!playing || !task || task.kind !== 'ear' || task.done) return; const e = cur(), right = id === e.id; if (typeof input === 'string') e.input = input; e.rt = now() - e.t0; e.q = right ? timeQ(e.rt, task.limit) : 0; task.revealed = true; updateDesc();
    const b = $('ch-' + id); if (b) b.className = right ? 'right' : 'wrong'; const rb = $('ch-' + e.id); if (rb) rb.className = 'right';
    if (right) say(e.info.label + ': yes.', 'ok'); else if (id === 'timeout') { say('Time. That was a ' + e.info.label.toLowerCase() + '. Listen again as it replays.', 'no'); playRef(task); } else { S.conf[e.id + '>' + id] = (S.conf[e.id + '>' + id] || 0) + 1; say('That was a ' + e.info.label.toLowerCase() + ', not a ' + inf(id).label.toLowerCase() + '. Listen again as it replays.', 'no'); playRef(task); }
    task.idx = 1; finishTask();
  }
  // microphone frames: plucked instruments fire note events, voices and winds are judged on a held pitch
  function onPitch(fr, dt) {
    const ringPrev = ringBefore(ringEnv, dt); ringEnv = Math.max(fr.rms, ringPrev); heard = fr; if (deafWindow.isDeaf()) return; const M = MODS[mod]; if (!playing) proofFrame(fr); if (!playing || !task || task.done) return; const e = cur(); if (!e) return;
    // Field-report fix: on a single-note item, tell the learner WHY nothing
    // is being judged instead of leaving them with silence. Skipped on a
    // chord item, where hearing more than one pitch class is the point, not
    // a problem — its own chroma path below already handles it.
    if ((M.input === 'pluck' || M.input === 'sustain') && e.info.kind !== 'chord') {
      diagInputFrames.push({ rms: fr.rms, clarity: fr.clarity, t: now() });
      const cutoff = now() - DIAG_WINDOW_SEC - 0.5;
      while (diagInputFrames.length && diagInputFrames[0].t < cutoff) diagInputFrames.shift();
      // pluck/sustain both judge a note against gates.note (not gates.pitch)
      // below, so the diagnosis must use the same threshold or it could call
      // "too-quiet" a signal onPitch itself would already have judged.
      const diag = diagnoseInput(diagInputFrames, { gates: { pitch: gates.note }, quietRoom: DB.prefs.noiseFloor > 0 && DB.prefs.noiseFloor < ROOM_QUIET_BELOW }); // a measured quiet room that has not been played in is not a dead mic
      // stepDiagnosis() holds back a silent/too-quiet verdict for the first moments of listening, and says when clean notes should take a warning down; the line it replaced is put back.
      if (diagSince === null || diag.state === 'ok') diagSince = now(); // the quiet-room grace counts from the last clean note, so a note that has just rung out is not called silence
      const step = stepDiagnosis(diag, diagLastState, { sinceSec: now() - diagSince }); diagLastState = step.last;
      if (step.say) { if ($('coach').textContent !== diagShown) diagBefore = $('coach').textContent; diagShown = step.say; coach(step.say); }
      else if (step.clear && diagShown && $('coach').textContent === diagShown) { coach(diagBefore); diagShown = null; }
    } else { diagInputFrames = []; diagLastState = null; diagSince = null; diagShown = null; }
    if (M.input === 'pluck') {
      // F8: an onset detector (src/audio/onset.js) catches a re-pluck of the
      // SAME note on a still-ringing string, which the RMS-drop/pitch-change
      // release check below can never see on its own.
      if (dt > PLUCK_RISE_MAX_DT) ringAgo = []; // frames this far apart: the envelope has decayed between them, so a steady ring would look like a rise
      const rose = ringAgo.length === PLUCK_RISE_FRAMES && ringAgo[0] >= gates.note && fr.rms > ringAgo[0] * PLUCK_RISE; ringAgo = ringAgo.concat([ringPrev]).slice(-PLUCK_RISE_FRAMES); // the worklet's onset needs a jump only a loud pluck makes; at an ordinary mic level this is what sees a same-note re-pluck
      if ((rose && !released) || (fr.onset && Math.max(fr.rms, fr.onsetRms || 0) > ringPrev)) { released = true; stableN = 0; } // Q10d-3: an onset no louder than the ring it lands on is the ring dipping and returning
      if (e.info.kind === 'chord') { if (fr.rms < gates.chord || !fr.chroma) { holdFor = 0; return; } const j = judgeChord({ chroma: fr.chroma, targetPcs: e.info.pcs }); e.score = j.score; if (j.ok) { holdFor += dt; if (holdFor > 0.18) passEl(undefined, e.info.label + ': that rings true.'); } else holdFor = 0; if (fr.rms > 0.02) lastInputAt = now(); return; }
      if (fr.rms >= gates.note && !fr.freq && stableMidi >= 0 && (noPitchFor += dt) <= PITCH_GAP_SEC) { quietSeen = false; quietFor = 0; return; } // a noisy pluck drops a frame or two of pitch: the same pluck, not a new count
      if (fr.rms < gates.note || !fr.freq) { stableN++; if (fr.rms !== 0) { if (fr.rms < releaseFloor(gates)) { if (quietSeen) quietFor += dt; quietSeen = true; if (quietFor >= QUIET_RELEASE_SEC) { released = true; ringEnv = 0; ringAgo = []; } } else { quietSeen = false; quietFor = 0; } } stableMidi = -1; return; } quietSeen = false; quietFor = 0; // an exact-0 rms frame is a capture dropout (with the browser's processing off, a live mic's silence is not 0.0; a device-level gate can still send zeros): it holds the quiet clock
      noPitchFor = 0; const m = Math.round(fr.midi); if (m === stableMidi) stableN++; else { stableMidi = m; stableN = 1; }
      // Within one ring, a reading that only flips octave is the same pluck: answer it once, unless it has settled on the note asked for.
      if (stableN === 3 && (released || (m !== lastFired && (pc(m) !== pc(lastFired) || m === e.info.midi)))) { lastFired = m; released = false; ringAgo = []; if (pc(m) === pc(e.info.midi)) noteTuning((fr.midi - m) * 100); onNote(m, false, 'mic'); }
      return;
    }
    if (M.input === 'sustain') {
      if (!fr.freq || fr.rms < gates.note) { holdFor = Math.max(0, holdFor - dt * 2); wrongFor = 0; return; } lastInputAt = now();
      const octavePolicy = OCTAVE_POLICY[mod] || 'fold'; const octaveOk = octavePolicy !== 'exact' || judgePitch({ heardMidi: Math.round(fr.midi), targetMidi: Math.round(e.info.midi), policy: octavePolicy }).reason !== 'right-pitch-class-wrong-octave';
      let cents = (fr.midi - e.info.midi) * 100; const sameName = pc(fr.midi) === pc(e.info.midi); if (octavePolicy !== 'exact') cents = ((cents + 600) % 1200 + 1200) % 1200 - 600; fr.cents = cents; const tol = 45, need = task.kind === 'hold' ? 2 : 0.5;
      if (octaveOk && Math.abs(cents) <= tol) { holdFor += dt; holdCents.push(cents); wrongFor = 0; if (holdFor >= need) { const mc = mean(holdCents.map(Math.abs)), bias = mean(holdCents), q = clamp(1 - mc / 90, 0.6, 1); noteTuning(bias); passEl(q, e.info.short + ': held it, ' + (Math.abs(bias) < 8 ? 'dead centre' : Math.round(Math.abs(bias)) + ' cents ' + (bias > 0 ? 'sharp' : 'flat')) + '.'); } }
      else { holdFor = 0; holdCents = []; wrongFor += dt; if (wrongFor > 0.9) { wrongFor = 0; const near = octaveOk && Math.abs(cents) < 100; const wn = (x) => e.info.written === undefined ? nname(x) : nname(writtenMidi(e.info, x)); failEl(octavePolicy === 'exact' && sameName && !octaveOk ? 'Right note name, wrong octave. You want ' + e.info.label + ', which is ' + (cents > 0 ? 'lower' : 'higher') + ' on the instrument.' : near ? 'Close: you are ' + Math.round(Math.abs(cents)) + ' cents ' + (cents > 0 ? 'sharp. Relax it down.' : 'flat. Lift it up.') : 'You are on ' + wn(fr.midi) + ', the note is ' + wn(e.info.midi) + '. Go ' + (cents > 0 ? 'lower' : 'higher') + '.', near ? null : e.id + '>' + wn(fr.midi)); } }
    }
  }

  // ---------- rhythm reading: a count-in bar, then the bar you tap ----------
  let bar = null, calRun = null;
  function startBar() { const bpm = D().bpm || 72, spb = 60 / bpm, t0 = now() + 0.15; bar = { spb: spb, t0: t0, playAt: t0 + 4 * spb, end: t0 + 8 * spb, barEnd: t0 + 8 * spb, countBeats: 4, clicks: 0, taps: [], onsets: [], judged: false }; let b = 0; task.els.forEach(e => { e.info.on.forEach(o => bar.onsets.push({ t: bar.playAt + (b + o) * spb, el: e, hit: null })); e.b0 = b; b += e.info.beats; }); }
  const audioNow = () => actx ? actx.currentTime : performance.now() / 1000;
  const tapAudioTime = ev => toAudioTime({ eventTimeStamp: ev && typeof ev.timeStamp === 'number' ? ev.timeStamp : performance.now(), perfNow: performance.now(), audioNow: audioNow() });
  const CAL_TAPS = 8, CAL_BPM = 72; // calibration asks for CAL_TAPS clicks at CAL_BPM; a tap closer than half a beat to the last counted one is a doubled hit, not a tap
  function startCalibrate() {
    if (calRun || !ensureAudio()) return;
    const spb = 60 / CAL_BPM, t0 = now() + 0.15, beats = [];
    for (let i = 0; i < CAL_TAPS; i++) beats.push(t0 + i * spb);
    beats.forEach((at, i) => click(at, i % 4 === 0));
    calRun = { beats: beats };
    calRun.taps = [];
    say('Tap along with the eight clicks.', '');
    renderOpts();
    setTimeout(() => {
      const taps = calRun ? calRun.taps : [];
      if (taps.length >= 4) { DB.latencyMs = medianLatency(taps); say('Timing calibrated: ' + Math.round(DB.latencyMs) + ' ms.', 'ok'); save(); }
      else say('Not enough taps caught. Try again.', 'no');
      calRun = null; renderOpts();
    }, (beats[beats.length - 1] - now() + 0.5) * 1000);
  }
  function onTap(ev) {
    lastInputAt = now(); $('tapPad').classList.add('down'); setTimeout(() => $('tapPad').classList.remove('down'), 90);
    if (calRun) { if (calRun.taps.length >= CAL_TAPS) return; const raw = tapAudioTime(ev); if (calRun.lastRaw !== undefined && raw - calRun.lastRaw < 30 / CAL_BPM) return; const v = judgeTap({ tapTime: raw, beatTimes: calRun.beats, latencyMs: 0, windowMs: 1e9 }); if (v.errorMs !== null) { calRun.lastRaw = raw; calRun.taps.push(v.errorMs); say('Caught ' + calRun.taps.length + ' of ' + CAL_TAPS + ' taps.', ''); } return; }
    if (!playing || !task || (task.kind !== 'bar' && task.kind !== 'bar2') || !bar || bar.judged) return;
    const latencyMs = DB.latencyMs != null ? DB.latencyMs : (actx ? (actx.outputLatency || actx.baseLatency || 0) * 1000 : 0);
    const win = hitWindowSec(S.level > MODS.rhy.levels.length);
    const raw = tapAudioTime(ev) - S.offset, verdict = judgeTap({ tapTime: raw, beatTimes: bar.onsets.map(o => o.t), latencyMs: latencyMs, windowMs: win * 1000 }), t = raw - latencyMs / 1000;
    if (t < bar.playAt - 0.25) return;
    bar.taps.push({ t: t, used: false, live: verdict });
  }
  function tickBar() {
    if (!bar || !task || task.kind !== 'bar') return; const t = now();
    while (bar.clicks < 8 && bar.t0 + bar.clicks * bar.spb < t + 0.12) { const at = bar.t0 + bar.clicks * bar.spb; if (at > t - 0.01) click(at, bar.clicks % 4 === 0); bar.clicks++; }
    if (!bar.judged && t > bar.end + 0.2) {
      bar.judged = true; const win = hitWindowSec(S.level > MODS.rhy.levels.length), deltas = [];
      bar.onsets.forEach(o => { let best = null; bar.taps.forEach(tp => { if (tp.used) return; const d = tp.t - o.t; if (Math.abs(d) <= win && (!best || Math.abs(d) < Math.abs(best.t - o.t))) best = tp; }); if (best) { best.used = true; o.hit = best.t - o.t; deltas.push(o.hit); } });
      const extra = bar.taps.filter(tp => !tp.used); let misses = 0;
      task.els.forEach(e => { const mine = bar.onsets.filter(o => o.el === e), ext = extra.filter(tp => tp.t >= bar.playAt + e.b0 * bar.spb - 0.05 && tp.t < bar.playAt + (e.b0 + e.info.beats) * bar.spb - 0.05).length, miss = mine.filter(o => o.hit === null).length; misses += miss; e.rt = 1; if (miss || ext) { e.q = 0; e.failed = true; } else e.q = mine.length ? clamp(1 - 0.4 * mean(mine.map(o => Math.abs(o.hit))) / win, 0.6, 1) : 1; });
      if (!bar.taps.length) sess.idleBars++; else sess.idleBars = 0;
      if (deltas.length) { sess.cal = sess.cal.concat(deltas); if (sess.cal.length >= 12) { const med = median(sess.cal); sess.cal = []; if (Math.abs(med) > 0.02) S.offset = clamp(S.offset + med * 0.5, -0.15, 0.15); } }
      const bias = deltas.length ? mean(deltas) : 0; say(misses === 0 && !extra.length ? cleanBar(bias) : (misses ? tl('bar.missed', { n: misses }) : '') + (misses && extra.length ? ', ' : '') + (extra.length ? tl(extra.length > 1 ? 'bar.extraTaps' : 'bar.extraTap', { n: extra.length }) : '') + '. ' + tl('bar.trouble', { what: (task.els.filter(e => e.failed)[0] || task.els[0]).info.label }), misses === 0 && !extra.length ? 'ok' : 'no');
      if (sess.idleBars >= 2) { sess.idleBars = 0; task.done = true; takeBreak('away'); return; }
      task.idx = task.els.length; finishTask(); nextTaskAt = now() + 0.4;
    }
  }

  // ---------- rhythm vocabulary bars: rests, ties, triplets, 3/4, 6/8, swing, two-bar phrases ----------
  function startBar2() {
    const d = D(), bpm = d.bpm || 72, metre = d.metre || '4/4', M = RHY.METRES[metre];
    const phrase = RHY.buildPhrase({ metre: metre, cells: task.rCells });
    const beatSec = (60 / bpm) * (M.beatUnit / RHY.TPQ);
    const totalSec = RHY.totalTicks(phrase.events) * (60 / bpm) / RHY.TPQ;
    const t0 = now() + 0.15, playAt = t0 + M.beats * beatSec;
    const onsets = RHY.onsetsOf(phrase.events, { bpm: bpm, swing: d.swing || 0 }).map(t => ({ t: playAt + t, hit: null }));
    bar = { spb: beatSec, t0: t0, playAt: playAt, end: playAt + totalSec + 0.3, barEnd: playAt + totalSec, clicks: 0, countBeats: M.beats, metre: metre, phrase: phrase, onsets: onsets, taps: [], judged: false };
  }
  function tickBar2() {
    if (!bar || !task || task.kind !== 'bar2') return; const t = now(), upTo = barClickCount(false);
    while (bar.clicks < upTo && bar.t0 + bar.clicks * bar.spb < t + 0.12) { const at = bar.t0 + bar.clicks * bar.spb; if (at > t - 0.01) click(at, bar.clicks % bar.countBeats === 0); bar.clicks++; }
    if (!bar.judged && t > bar.end) {
      bar.judged = true; const win = hitWindowSec(false), deltas = [];
      bar.onsets.forEach(o => { let best = null; bar.taps.forEach(tp => { if (tp.used) return; const dd = tp.t - o.t; if (Math.abs(dd) <= win && (!best || Math.abs(dd) < Math.abs(best.t - o.t))) best = tp; }); if (best) { best.used = true; o.hit = best.t - o.t; deltas.push(o.hit); } });
      const extra = bar.taps.filter(tp => !tp.used), misses = bar.onsets.filter(o => o.hit === null).length, e = cur();
      e.rt = 1; e.q = misses || extra.length ? 0 : 1; e.failed = !!(misses || extra.length);
      const bias = deltas.length ? mean(deltas) : 0;
      say(misses === 0 && !extra.length ? cleanBar(bias) : (misses ? tl('bar.missed', { n: misses }) : '') + (misses && extra.length ? ', ' : '') + (extra.length ? tl(extra.length > 1 ? 'bar.extraTaps' : 'bar.extraTap', { n: extra.length }) : '') + '.', misses === 0 && !extra.length ? 'ok' : 'no');
      if (!bar.taps.length) sess.idleBars++; else sess.idleBars = 0;
      if (sess.idleBars >= 2) { sess.idleBars = 0; task.done = true; takeBreak('away'); return; }
      task.idx = task.els.length; finishTask(); nextTaskAt = now() + 0.4;
    }
  }

  // ---------- drum kit: a count-in, then one bar where every note names a drum ----------
  // bar.onsets: one per sounding note, { t, beat (quarter beats into the bar), pieces, flam }.
  // A MIDI note, a kit key and a click on the drawn kit all land in onHit() as one tap { t, piece }.
  // Names and computer keys from the one drum table (src/core/drum-table.js), the one the cue list reads.
  const KIT_KEYS = Object.fromEntries(DRUMS.map(d => [d.pcKey, d.id]));
  const kitName = id => DRUM[id] ? t(DRUM[id].key) : 'a note off the kit';
  // A clean bar's line: the average miss, early or late.
  const cleanBar = bias => tl(bias < 0 ? 'bar.clean' : 'bar.cleanLate', { ms: Math.round(Math.abs(bias) * 1000) });
  let kitFlash = { piece: null, at: -1e12 }, kitBox = null, kitLabels = [], kitPieces = [];
  // How many of this bar's beats click: the count-in always, then on through the bar (clicksThrough says when not).
  const barClickCount = micCounts => clicksThrough({ level: S.level, levels: MODS[mod].levels.length, micCounts: micCounts }) ? Math.round((bar.barEnd - bar.t0) / bar.spb) : bar.countBeats;
  function startKitBar() {
    const k = task.kit, M = RHY.METRES[k.metre], phrase = RHY.buildPhrase({ metre: k.metre, cells: k.bar.cells }), beatSec = (60 / k.bpm) * (M.beatUnit / RHY.TPQ), t0 = now() + 0.15, playAt = t0 + M.beats * beatSec, times = RHY.onsetsOf(phrase.events, { bpm: k.bpm, swing: k.swing });
    let tick = 0; const beats = [], mt = k.metre.split('/').map(Number); phrase.events.forEach(ev => { if (!ev.rest && !ev.tied) beats.push(tick / RHY.TPQ); tick += ev.dur; });
    const onsets = times.map((t, i) => ({ t: playAt + t, beat: beats[i], pieces: k.bar.hits[i].pieces, flam: k.bar.hits[i].flam }));
    // laid out in quarter beats (a 6/8 bar is three), then the time signature shows the real metre
    const staff = layoutPercussionMeasure({ hits: [].concat(...onsets.map(o => o.pieces.map(p => ({ piece: p, start: o.beat })))), time: [tick / RHY.TPQ, 4], width: 400 }).primitives; staff.forEach(q => { if (q.type === 'timeSig') { q.top = mt[0]; q.bottom = mt[1]; } });
    bar = { spb: beatSec, t0: t0, playAt: playAt, end: playAt + tick * (60 / k.bpm) / RHY.TPQ + 0.3, barEnd: playAt + tick * (60 / k.bpm) / RHY.TPQ, clicks: 0, countBeats: M.beats, metre: k.metre, onsets: onsets, staff: staff, noteX: [...new Set(staff.filter(q => q.type === 'notehead').map(q => q.x))].sort((a, b) => a - b), taps: [], judged: false };
  }
  // A drum-name a mic hit cannot give (toms, crash, ride -- drum-classify.js
  // only tells kick/snare/hihat apart) is judged leniently rather than
  // pretending the mic can name it: an unnamed mic hit (piece null, source
  // 'mic') stands in for ANY of these when the bar wants one of them. Timing
  // is still judged normally; only the drum name is not held against you.
  const KIT_MIC_UNNAMED = new Set(DRUMS.filter(d => !d.mic).map(d => d.id));
  // Timing strictness and the marks drawn for it, from src/core/timing-windows.js and verdicts.js (shared with Songs). o.hit is seconds off the note, or null for none.
  function hitWindowSec(tight) { return (tight ? HIT_MS_TIGHT : HIT_MS) / 1000; }
  function hitVerdict(hit) { return timingVerdict(hit === null ? null : hit * 1000, Infinity); }
  // src/audio/drum-classify.js's three classes, named to this kit's piece ids.
  const DRUM_KIND_TO_PIECE = Object.fromEntries(MIC_KINDS.map(k => [k, DRUMS.find(d => d.mic === k).id]));
  // Set by the first real note from an e-kit, cleared when no MIDI port is left
  // (midi wire() below). Connect arms the mic and MIDI together, so without this
  // an e-kit player's mic would count each pad thump as a second hit, and would
  // hear a click through the bar as a hit too.
  let kitMidiHit = false;
  function onHit(piece, t, source, alt) {
    if (source === 'midi') kitMidiHit = true; else if (source === 'mic' && kitMidiHit) return;
    // A real mic hit already made its own sound; only a silent input (key,
    // click, or an e-kit's own MIDI voice) needs the app's synthesized one.
    lastInputAt = now(); if (piece) { kitFlash = { piece: piece, at: performance.now() }; if (source !== 'midi' && source !== 'mic') drumHit(piece, now() + 0.005); }
    if (!playing || !task || task.kind !== 'kit' || !bar || bar.judged) return;
    const latencyMs = DB.latencyMs != null ? DB.latencyMs : (actx ? (actx.outputLatency || actx.baseLatency || 0) * 1000 : 0), at = t - S.offset - latencyMs / 1000;
    if (at >= bar.playAt - 0.25) bar.taps.push({ t: at, piece: piece, used: false, source: source, alt: alt || null });
  }
  function tickKitBar() {
    if (!bar || !task || task.kind !== 'kit') return; const t = now(), upTo = barClickCount(micReady && !kitMidiHit);
    while (bar.clicks < upTo && bar.t0 + bar.clicks * bar.spb < t + 0.12) { const at = bar.t0 + bar.clicks * bar.spb; if (at > t - 0.01) click(at, bar.clicks % bar.countBeats === 0); bar.clicks++; }
    if (bar.judged || t <= bar.end) return;
    bar.judged = true; const win = hitWindowSec(S.level > MODS[mod].levels.length);
    // right drum first, then a hit on another drum inside the window is "wrong drum"; what is left over is extra (src/core/kit-judge.js, marked by the rule Songs uses)
    const deltas = judgeKitBar(bar.onsets, bar.taps, win, KIT_MIC_UNNAMED);
    const all = [].concat(...bar.onsets.map(o => o.res)), misses = all.filter(r => r.miss).length, wrong = all.filter(r => r.wrong), flams = all.filter(r => r.flam !== undefined), extra = bar.taps.filter(tp => !tp.used), e = cur(), bad = misses + wrong.length + flams.length + extra.length, parts = [];
    if (misses) parts.push(tl('bar.missed', { n: misses }));
    if (wrong.length) parts.push(tl('bar.wrongDrum', { n: wrong.length, list: wrong.map(r => tl('bar.wanted', { want: kitName(r.p), heard: kitName(r.wrong) })).filter((x, i, a) => a.indexOf(x) === i).join('; ') }));
    if (flams.length) parts.push(tl(flams.length > 1 ? 'bar.flams' : 'bar.flam', { n: flams.length }) + (flams[0].flam === null ? tl('bar.flamOneHit') : tl('bar.flamApart', { ms: Math.round(flams[0].flam * 1000) })));
    if (extra.length) parts.push(tl(extra.length > 1 ? 'bar.extraHits' : 'bar.extraHit', { n: extra.length }));
    e.rt = 1; e.q = bad ? 0 : 1; e.failed = !!bad; const bias = deltas.length ? mean(deltas) : 0;
    say(bad ? parts.join(', ') + '.' : cleanBar(bias), bad ? 'no' : 'ok');
    if (!bar.taps.length) sess.idleBars++; else sess.idleBars = 0;
    // Repeat a failed bar (kitRepeatStep: normal-table levels only, never a no-hit bar, 3 tries). Readiness is charged once per bar, not once per try: a failed repeat is told to credit() as a warm-up (`warm` skips the model, S.ready and sess.failRun), so three tries cannot also trip the "rough patch" failRun>=5 reset.
    const step = kitRepeatStep(kitRep, { mod: mod, level: S.level, inTable: S.level <= MODS[mod].levels.length, bar: task.kit.bar, failed: !!bad, hits: bar.taps.length });
    kitRep = step.rep && Object.assign(step.rep, { L: task.kit.L }); if (bad && !step.penalise) e.noCredit = true;
    if (sess.idleBars >= 2) { sess.idleBars = 0; kitRep = null; task.done = true; takeBreak('away'); return; }
    task.idx = task.els.length; finishTask(); nextTaskAt = now() + 0.4; if (step.giveUp) { kitAgainShown = false; coach(tl('kit.movingOn')); }
  }

  // ---------- play in time: a count-in, then the shown notes played on the beat (F7) ----------
  // Only instruments whose note events surface through onNote() (MIDI/keys,
  // or a mic pluck once its pitch is stable) can be judged this way; voice,
  // wind and harp are held-pitch ('sustain') with no discrete attack to time.
  let grooveOn = false, groove = null, grooveLast = null;
  function groovable(m) { const M = MODS[m]; return !!M && !M.kit && (M.input === 'midi' || M.input === 'pluck'); }
  // A metronome tick for a groove exercise deliberately does NOT open the
  // shared deaf window (compare click(), which does): a click that blinds
  // the mic for its usual 60ms + 250ms tail would make playing ON the beat
  // unjudgeable for pluck instruments (F7's own bug, moved one level up).
  // This click is under 35ms, and onPitch's own onset gate already needs
  // three consecutive 50ms analyser frames of matching pitch (150ms) before
  // it credits a note, so the transient cannot be mistaken for one; nothing
  // in onPitch or the shared deaf window needs to change.
  function grooveClick(at, accent) {
    if (!actx) return; const o = actx.createOscillator(), v = actx.createGain();
    o.type = 'square'; o.frequency.value = accent ? 1500 : 1000;
    v.gain.setValueAtTime(0.0001, at); v.gain.exponentialRampToValueAtTime(0.12, at + 0.002); v.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
    o.connect(v); v.connect(actx.destination); o.start(at); o.stop(at + 0.035);
  }
  function buildGrooveTask() {
    const pool = poolFor(D()), len = 4; let from = lastItem; const els = [];
    for (let i = 0; i < len; i++) { const id = pick(from, pool, modelNow); S.tick++; it(id, modelNow).seen = S.tick; els.push({ id: id, info: inf(id), failed: false, t0: 0, rt: 0, reveal: it(id, modelNow).reps < 2 }); from = id; }
    return { kind: 'groove', els: els, idx: 0, warm: false, limit: 8, ref: 'none', blind: false, t0: now(), done: false };
  }
  function startGroove() {
    const bpm = S.grooveBpm || 80, spb = 60 / bpm, t0 = now() + 0.15, beatsPerBar = task.els.length;
    const grid = makeGrid({ bpm: bpm, beatsPerBar: beatsPerBar, bars: 1, subdivision: 1, startTime: t0 + beatsPerBar * spb });
    groove = { bpm: bpm, spb: spb, t0: t0, grid: grid, clicks: 0, onsets: [], judged: false, end: grid[grid.length - 1] + spb * 0.6 };
  }
  function grooveOnset(midi) {
    if (!groove || groove.judged) return; const t = now();
    if (t < groove.grid[0] - groove.spb * 0.6) return; // before the count-in has handed off, ignore
    groove.onsets.push({ t: t, midi: midi });
  }
  function tickGroove() {
    if (!groove || !task || task.kind !== 'groove') return; const t = now(), total = task.els.length * 2;
    while (groove.clicks < total && groove.t0 + groove.clicks * groove.spb < t + 0.12) { const at = groove.t0 + groove.clicks * groove.spb; if (at > t - 0.01) grooveClick(at, groove.clicks % task.els.length === 0); groove.clicks++; }
    if (!groove.judged && t > groove.end) {
      groove.judged = true;
      // Every fretted instrument is mic-only: the mic hears a pitch but not
      // which string produced it, so a groove/rhythm take is scored by
      // pitch class regardless of octave. Derived from the registry's
      // `fretted` flag (src/instruments/*.js) rather than a hand-typed
      // instrument-id list, same reasoning as itemIdForMidi's fretted
      // branch (src/ui/songs/mastery.js) -- otherwise a newly-added fretted
      // instrument silently scores a correct take as wrong.
      const fold = (instrumentById[mod] && instrumentById[mod].fretted) || task.els.some(e => e.info.anywhere);
      const expected = task.els.map((e, i) => ({ beat: i, midi: fold ? pc(e.info.midi) : e.info.midi }));
      const onsets = groove.onsets.map(o => ({ t: o.t, midi: fold ? pc(o.midi) : o.midi }));
      const latencyMs = DB.latencyMs != null ? DB.latencyMs : (actx ? (actx.outputLatency || actx.baseLatency || 0) * 1000 : 0);
      const result = grooveLast = scoreTake({ onsets: onsets, grid: groove.grid, expected: expected, latencyMs: latencyMs, windowMs: HIT_MS });
      result.notes.forEach((r, i) => { const e = task.els[i], v = noteMark(r); e.rt = 1; if (v !== 'missed' && v !== 'wrong') e.q = clamp(1 - Math.abs(r.errorMs || 0) / 150, 0.6, 1); else { e.q = 0; e.failed = true; } });
      const passed = result.summary.hitRate >= 0.75 && result.summary.tendency === 'steady' && task.els.every(e => e.q > 0);
      S.grooveBpm = tempoLadder({ bpm: groove.bpm, passed: passed });
      const tend = result.summary.tendency;
      const feel = tend === 'steady' ? 'right on it' : tend === 'rushing' ? 'a little early overall' : tend === 'dragging' ? 'a little late overall' : 'not enough to tell';
      say(passed ? 'Clean take at ' + groove.bpm + ' beats a minute, ' + feel + '. Next: ' + S.grooveBpm + ' beats a minute.' : (tend === 'rushing' ? 'You are rushing it — coming in early.' : tend === 'dragging' ? 'You are dragging — coming in late.' : 'Not quite on the beat yet.') + ' Staying at ' + S.grooveBpm + ' beats a minute.', passed ? 'ok' : 'no');
      task.idx = task.els.length; finishTask(); nextTaskAt = now() + 0.4; save();
    }
  }

  // ---------- the loop ----------
  function tick(dt) {
    sess.active += dt; sess.sinceBreak += dt;
    if (!task || (task.done && now() >= nextTaskAt)) { if (task && task.win) { endSession(task.els.every(e => e.q > 0) ? task.win : null); return; } task = buildTask(); present(); }
    if (task.kind === 'bar') tickBar();
    else if (task.kind === 'bar2') tickBar2();
    else if (task.kind === 'kit') tickKitBar();
    else if (task.kind === 'groove') tickGroove();
    else if (!task.done) {
      const e = cur(), el = now() - e.t0, lim = task.limit * (task.kind === 'hold' ? 1.4 : 1);
      $('timeFill').style.width = Math.round(100 * c01(1 - el / lim)) + '%';
      if (el > lim && !e.failed) { failEl(task.kind === 'ear' ? '' : 'Time. ' + (e.info.string ? 'It is on string ' + e.info.string + (MODS[mod].fretless ? (e.info.fret ? ', ' + e.info.fret + ' semitone' + (e.info.fret > 1 ? 's' : '') + ' up' : ', open') : (e.info.fret ? ', fret ' + e.info.fret : ', open')) + '. ' : '') + 'It is shown now: play it to move on.', null); if (task.kind === 'ear') { answer('timeout'); } else if (mod === 'voice') tone(e.info.midi, now() + 0.05, 0.9); }
      if (now() - lastInputAt > 30 && el > lim + 8) { if (e.failed && !task.warm) { /* this one does not count: nobody was there */ e.failed = false; } task.done = true; task = null; takeBreak('away'); return; }
    }
    if (sess.sinceBreak > 25 * 60 && Date.now() > sess.snoozeUntil) { takeBreak('long'); return; }
    if (sess.target && sess.active > sess.target * 60) { const mins = sess.target; sess.target = 0; takeBreak('target', mins); return; }
    if (!sess.capWarned && todayMinutes() >= 45) { sess.capWarned = true; coach(t('coach.dayCap')); }
  }
  let lastFrame = 0, lastPitchAt = 0, listenOnsetDetector = null;
  // Drum-kit mic path: a persistent onset detector and classifier (both
  // stateful, so they live here rather than being rebuilt every tick) plus a
  // small rolling raw-sample ring the classifier reads its one analysis frame
  // from. drumMicHits is a short debug trail (see the __DEBUG_HOOK__ below),
  // not used for judging -- onHit()/tickKitBar() are the source of truth.
  let drumOnsetDetector = null, drumClassifier = null, drumRing = null, drumMicHits = [];
  const DRUM_FRAME = 2048, DRUM_HOP = 512;
  // report the first 3 faults of a streak
  let listenFails = 0;
  function listen() { try { listenOnce(); listenFails = 0; } catch (e) { if (++listenFails <= 3) noteFault('listen', e); } }
  function listenOnce() {
    // A drum kit has no pitch for the worklet's YIN tracker to lock onto, so
    // it is checked first and returns either way: it must run even once
    // openMic() has built a pitch worklet (kit's ioBtn click opens the mic
    // for a real e-kit/room mic alongside MIDI -- see the ioBtn handler),
    // and it must NEVER fall through into the YIN path below.
    const km = MODS[mod]; if (km && km.kit && km.input === 'mic+midi') { listenDrums(); return; }
    if (pitchWorkletNode) return; // the worklet's own onmessage handler is feeding onPitch instead
    const M = MODS[mod]; if (!M || !micReady || !anTime || !(M.input === 'pluck' || M.input === 'sustain')) return; const t = now(), dt = Math.min(0.2, t - (lastPitchAt || t)); lastPitchAt = t;
    const buf = new Float32Array(anTime.fftSize); anTime.getFloatTimeDomainData(buf); const r = yin(buf, actx.sampleRate, M.fmin, M.fmax, gates.pitch);
    // F8 fallback parity: the worklet path has always fed onPitch an onset
    // flag (src/audio/pitch-worklet.js); this setInterval path never did, so
    // fr.onset at src/app.js's pluck branch was permanently false whenever
    // the worklet failed to load, silently killing the F8 re-pluck detector.
    // The worklet feeds the SAME detector a true continuous stream in small
    // 512-sample hops (~11.6ms @44.1kHz), so one loud attack is only ever a
    // sliver of its ~500ms adaptive-threshold history. getFloatTimeDomainData
    // instead hands this setInterval the analyser's current ROLLING window
    // (its newest fftSize samples ending now) once every ~50ms: pushing that
    // whole window as one "frame" would smear an attack across several
    // mostly-identical overlapping reads, and even pushing just the newest
    // ~50ms slice makes each attack a much larger fraction of a shorter
    // history, inflating the adaptive threshold right when the SAME attack's
    // own flux spike is still in it. Splitting the newest audio into the
    // worklet's own 512-sample hops and pushing each one separately (oldest
    // first) keeps the detector's timing assumptions the same on both paths.
    const HOP = 512;
    if (!listenOnsetDetector) listenOnsetDetector = createOnsetDetector({ sampleRate: actx.sampleRate, frameSize: HOP, hop: HOP });
    const newSamples = Math.max(0, Math.min(anTime.fftSize, Math.round((dt || 0.05) * actx.sampleRate)));
    const nHops = Math.floor(newSamples / HOP);
    // Q10d-3 on this path: r.rms is the whole ~90ms window, mostly the old ring when an attack has just
    // landed, so the onset carries its own level -- the RMS from its hop to now -- for onPitch to weigh
    // against the ring envelope (a full-strength re-pluck 300ms on read below the envelope otherwise).
    let onset = false, onsetFrom = -1;
    for (let c = nHops - 1; c >= 0; c--) {
      const end = buf.length - c * HOP;
      const chunk = buf.subarray(end - HOP, end);
      if (listenOnsetDetector.push(chunk).onset) { onset = true; onsetFrom = end - HOP; }
    }
    let onsetRms = 0; if (onset) { let sq = 0; for (let i = onsetFrom; i < buf.length; i++) sq += buf[i] * buf[i]; onsetRms = Math.sqrt(sq / (buf.length - onsetFrom)); }
    const fr = { rms: r.rms, freq: r.freq && r.clarity > 0.8 ? r.freq : 0, clarity: r.clarity, onset: onset, onsetRms: onsetRms }; if (fr.freq) fr.midi = fmidi(fr.freq);
    if (task && cur() && cur().info.kind === 'chord') { const db = new Float32Array(anFreq.frequencyBinCount); anFreq.getFloatFrequencyData(db); fr.chroma = chroma(db, actx.sampleRate); }
    meterUpdate(fr.rms);
    try { onPitch(fr, dt); } catch (e) { errCount++; recordError('onPitch', e); }
  }
  // Drum-kit mic path: same "split the analyser's newest audio into small
  // hops and push each one, oldest first" technique as listen()'s pluck
  // path above, but feeding src/audio/drum-classify.js instead of YIN -- a
  // kit has no pitch to lock onto, only onsets and their band-energy shape.
  //
  // classify() expects a frame that STARTS just before the attack (only a
  // small preroll, mostly looking forward): classifyHits() can do that
  // because it already has the whole recording. Live, at the moment an
  // onset is detected there IS no "forward" yet -- those samples have not
  // been captured. So classification is deliberately held for
  // (DRUM_FRAME - preroll) worth of audio (~41 ms) after the attack, queued
  // in drumPending, and only then read out of the analyser's rolling
  // window, which by then safely covers it. Confirmed by measurement: a
  // synthesized kick classified with the frame ending AT the attack (no
  // wait) came back kind: null half the time -- the attack sat in the last
  // Hann-windowed hop, exactly where the window weights it away.
  const DRUM_PREROLL = DRUM_FRAME >> 3;
  let drumPending = [];
  function listenDrums() {
    if (!micReady || !anTime) return; const t = now(), dt = Math.min(0.2, t - (lastPitchAt || t)); lastPitchAt = t;
    const buf = new Float32Array(anTime.fftSize); anTime.getFloatTimeDomainData(buf);
    const wait = (DRUM_FRAME - DRUM_PREROLL) / actx.sampleRate;
    // Tuning mirrors src/audio/drum-classify.js's own classifyHits() (that
    // file is not this unit's to change, so its two overrides on onset.js's
    // defaults -- ~100ms of flux history instead of ~1s, and a 0.0005 RMS
    // minFlux floor instead of 0.02 -- are repeated here, not imported: it
    // has no exported streaming entry point, only the whole-buffer driver.
    if (!drumOnsetDetector) drumOnsetDetector = createOnsetDetector({ sampleRate: actx.sampleRate, frameSize: DRUM_HOP, hop: DRUM_HOP, historyFrames: Math.max(4, Math.round(0.1 * actx.sampleRate / DRUM_HOP)), minFlux: 0.0005 });
    if (!drumClassifier) drumClassifier = createDrumClassifier({ sampleRate: actx.sampleRate, frameSize: DRUM_FRAME });
    const newSamples = Math.max(0, Math.min(anTime.fftSize, Math.round((dt || 0.05) * actx.sampleRate)));
    const nHops = Math.floor(newSamples / DRUM_HOP);
    let lastRms = 0;
    for (let c = nHops - 1; c >= 0; c--) {
      const end = buf.length - c * DRUM_HOP, chunk = buf.subarray(end - DRUM_HOP, end);
      let ss = 0; for (let i = 0; i < chunk.length; i++) ss += chunk[i] * chunk[i]; lastRms = Math.sqrt(ss / chunk.length);
      const o = drumOnsetDetector.push(chunk);
      if (!o.onset) continue;
      const attackT = t - c * (DRUM_HOP / actx.sampleRate);
      // classifyHits()'s REL_JUMP guard, repeated here for the same reason: the
      // tiny 0.0005 minFlux floor above (needed to keep hearing a quiet real
      // kit) also lets a STEADY tone or hum wobble over threshold; requiring
      // the flux spike to be a real jump relative to the samples around it
      // is what rejects that (measured in drum-classify.js: 0-2 false hits on
      // steady noise with this check, 2-13 without it). frameE is read from
      // whatever of the frame this hop's snapshot already covers -- close
      // enough for a relative-jump check, not the classifier's own input.
      let frameE = 0; const fs = buf.subarray(Math.max(0, end - DRUM_FRAME), end); for (let i = 0; i < fs.length; i++) frameE += fs[i] * fs[i];
      if (o.strength < 0.1 * Math.sqrt(frameE / DRUM_FRAME)) continue;
      drumPending.push({ attackT: attackT, dueT: attackT + wait });
    }
    meterUpdate(lastRms);
    // Drain whatever pending onsets have now waited long enough to classify.
    drumPending = drumPending.filter(p => {
      if (t < p.dueT) return true;
      const offset = Math.max(0, Math.round((t - p.dueT) * actx.sampleRate)), from = Math.max(0, buf.length - offset - DRUM_FRAME), fend = from + DRUM_FRAME;
      const r = drumClassifier.classify(buf.subarray(from, Math.min(buf.length, fend)));
      handleDrumHit(r.kind, r.confidence, p.attackT);
      return false;
    });
  }
  // A mic hit names kick, snare or hi-hat (kind non-null, confidence always
  // >= 0.5 by drum-classify.js's construction) or comes back kind null
  // ("a hit, could not tell which drum") -- either way it is still a real
  // hit at a real time, so it always reaches onHit(); tickKitBar()'s
  // tapMatches() is what judges an unnamed hit leniently against a
  // tom/crash/ride onset rather than as a miss.
  function handleDrumHit(kind, confidence, t) {
    const piece = kind ? DRUM_KIND_TO_PIECE[kind] || null : null;
    drumMicHits.push({ piece: piece, confidence: confidence, t: t }); if (drumMicHits.length > 50) drumMicHits.shift();
    onHit(piece, t, 'mic');
  }
  setInterval(listen, 50);
  function frame() {
    const t = performance.now(), dt = Math.min(0.1, (t - (lastFrame || t)) / 1000); lastFrame = t;
    try { if (playing) tick(dt); draw(); }
    catch (e) { errCount++; recordError('frame', e); task = null; try { S = DB.mods[mod] = sanitizeModel(mod, S, modelNow); } catch (e2) {} if (errCount > 4 && playing) { errCount = 0; takeBreak('error'); } }
    if (paused) tickBreak(); requestAnimationFrame(frame);
  }

  // ---------- drawing ----------
  const cv = $('cv'), g = cv.getContext('2d'); let keyRects = [], rowRects = [], playRects = [], lastStaff = null, kbdOverviewRect = null;
  cv.tabIndex = 0; // item 3 (Wave W, w-fixes): keyboard-reachable so a keyboard-only learner can play the on-screen piano
  // item 3 (Wave W, w-fixes): a keyboard-driven focus cursor over the current keyRects, sorted left to right.
  let kbdFocusIdx = 0;
  // item B2 (Wave kbd): once the octave below is unlocked, keyRects holds two
  // stacked rows (row 0 the left-hand octave, row 1 the right-hand octave --
  // see kbdRange()/the kbd branch of draw() below); order.row is undefined
  // on the single-octave layout, so `(a.row || 0)` leaves that case sorted by
  // x exactly as before. Two rows traverse left row low-to-high, then right
  // row low-to-high, never interleaved by x across rows.
  const kbdOrder = () => keyRects.slice().sort((a, b) => (a.row || 0) - (b.row || 0) || a.x - b.x);
  function kbdKeyName(k, idx, total) { return DB.prefs.names ? nname(k.m) + (pc(k.m) === 0 ? (Math.floor(k.m / 12) - 1) : '') : (k.black ? 'black' : 'white') + ' key ' + (idx + 1) + ' of ' + total; }
  function kbdFocusInfo() { if (mod !== 'kbd') return null; const order = kbdOrder(); if (!order.length) return null; if (kbdFocusIdx >= order.length) kbdFocusIdx = 0; const k = order[kbdFocusIdx]; return { idx: kbdFocusIdx, total: order.length, m: k.m, black: k.black, x: k.x, y: k.y, w: k.w, h: k.h, name: kbdKeyName(k, kbdFocusIdx, order.length) }; }
  function size() { const r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(r.width * d), h = Math.round(r.height * d); if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; } }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // canvas pixels per CSS pixel (2 on a phone, 1 on a plain desktop): a size floor in canvas pixels is half as big on screen at 2, so floors are written in CSS pixels times this
  const cssK = () => cv.width / (cv.getBoundingClientRect().width || cv.width);
  // the browser's text-size setting (root font size / 16), read once per draw() so canvas text grows with it like the page text does
  const KBD_LETTERS = Object.keys(PCKEYS).reduce((a, k) => { a[PCKEYS[k]] = k; return a; }, {});
  let rootK = 1, kbdTyping = false;
  // Every word on the display is at least 11 CSS px tall, whatever size its drawing asked for: on a phone the canvas is short and drawn at twice its size, so H * 0.05 came to about 6.
  const TEXT_FLOOR_CSS = 11;
  const fpx = px => Math.round(Math.max(px, TEXT_FLOOR_CSS * cssK()) * rootK), setFont = (real, w) => { g.font = (w || 700) + ' ' + real + 'px "Barlow Condensed", Arial, sans-serif'; }; // fpx: the size font(px) really sets, in canvas pixels; the floor grows with the browser's text size too
  const font = (px, w) => setFont(fpx(px), w);
  const accent = () => (MODS[mod] || TOOLS[mod]).color;
  const recentPress = m => pressed[m] && performance.now() - pressed[m] < 220;
  // The [lo, hi] MIDI range the on-screen keyboard is currently drawing (used
  // both by draw() below and by onNote()'s "heard but not shown" message --
  // a note outside this range never lights up no matter how it arrived).
  // F18: below the canvas width where the two rows hold 44 CSS px white keys (a 320px phone), the keyboard zooms to
  // one row of as many white keys as fit at 44px (black keys stay over the 24px WCAG 2.5.8 floor), slid across C3-C5 by
  // the Lower keys/Higher keys buttons; a target the coach shows is brought into the window once (draw()'s kbd branch).
  const KBD_WHITES = []; for (let m = 48; m <= 72; m++) if ([0, 2, 4, 5, 7, 9, 11].indexOf(m % 12) >= 0) KBD_WHITES.push(m);
  let kbdWinIdx = 5, kbdZoom = null, kbdWinTg = ''; // kbdWinIdx: the zoomed window's first white key in KBD_WHITES (5 = A3, so middle C shows); kbdZoom: { idx, n } while zoomed; kbdWinTg: the targets the window last moved for
  function kbdWindow(n, targets) {
    const max = KBD_WHITES.length - n, clampI = i => Math.max(0, Math.min(max, i)); let idx = clampI(kbdWinIdx);
    const out = m => m < KBD_WHITES[idx] || m > KBD_WHITES[idx + n - 1];
    // a newly shown target pulls the window over once; after that Lower/Higher keys still move it away
    const tgKey = targets.join(',');
    if (tgKey !== kbdWinTg && targets.length && targets.some(out)) { const at = KBD_WHITES.filter(w => w <= targets[0]).length - 1; idx = clampI(at - Math.floor((n - 1) / 2)); }
    kbdWinTg = tgKey; kbdWinIdx = idx; return { idx: idx, n: n, lo: KBD_WHITES[idx], hi: KBD_WHITES[idx + n - 1] };
  }
  function syncKbdShift() {
    const z = kbdZoom, lo = $('kbdLower'), hi = $('kbdHigher');
    if (lo.hidden !== !z) { lo.hidden = !z; hi.hidden = !z; }
    if (z) { lo.disabled = z.idx <= 0; hi.disabled = z.idx >= KBD_WHITES.length - z.n; }
  }
  const kbdRange = () => [48, 72]; // always two octaves (C3-C5) so a beginner sees both hands' zones from level 1; judged notes/levels/hand gates are unchanged
  // `o.row`/`o.hand` ('lh'/'rh') tag every keyRect this call produces -- unset
  // on the single-octave layout, 0/'lh' or 1/'rh' when draw()'s kbd branch
  // calls this twice for the two labelled rows below. Callers reset keyRects
  // once per frame (draw()'s own `keyRects = []`), so two calls in the same
  // frame accumulate both rows rather than the second overwriting the first.
  // `o.rhMidi`/`o.lhMidi` (a hands-together task's two revealed/failed
  // targets) get an "R"/"L" mark drawn on the key itself, so which hand a lit
  // target belongs to is never colour alone.
  function drawKeys(x0, y0, w, h, lo, hi, o) {
    const L = keyLayout(x0, y0, w, h, lo, hi, rootK), kw = L.kw;
    const fill = (m, base) => o.target.indexOf(m) >= 0 ? accent() : o.good.indexOf(m) >= 0 ? '#5be08a' : recentPress(m) ? '#9fb4d8' : base;
    const keyLetter = m => o.letters ? o.letters[m] : undefined; // computer letter for this key, lowercase as the help prints it
    const markFor = m => o.rhMidi === m ? 'R' : o.lhMidi === m ? 'L' : null;
    L.whites.forEach(wk => { const m = wk.m, xm = wk.x; rr(xm + 1, y0, kw - 2, h, 4); g.fillStyle = fill(m, '#e9edf6'); g.fill(); const mk = markFor(m); if (mk) { g.fillStyle = '#06101d'; font(kw * 0.4, 800); g.textAlign = 'center'; g.fillText(mk, xm + kw / 2, y0 + kw * 0.46); } { const kl = keyLetter(m); if (kl) { g.fillStyle = '#3a4363'; font(kw * 0.34, 700); g.textAlign = 'center'; g.fillText(kl, xm + kw / 2, y0 + h - kw * 0.62); } } keyRects.push({ m: m, x: xm, y: y0, w: kw, h: h, black: false, row: o.row, hand: o.hand, mark: mk }); if (o.names) { g.fillStyle = '#3a4363'; font(L.labelPx / rootK, 600); g.textAlign = 'center'; g.fillText(nname(m) + (pc(m) === 0 ? (Math.floor(m / 12) - 1) : ''), wk.labelX, wk.labelY); } });
    L.blacks.forEach(bk => { const m = bk.m, bx = bk.x; rr(bx, y0, bk.w, bk.h, 3); g.fillStyle = fill(m, '#10131c'); g.fill(); g.strokeStyle = '#05070c'; g.lineWidth = 1; g.stroke(); const mk = markFor(m); if (mk) { g.fillStyle = '#e9edf6'; font(kw * 0.32, 800); g.textAlign = 'center'; g.fillText(mk, bx + kw * 0.32, y0 + h * 0.62 * 0.52); } { const kl = keyLetter(m); if (kl) { g.fillStyle = '#9fb4d8'; font(kw * 0.3, 700); g.textAlign = 'center'; g.fillText(kl, bx + kw * 0.32, y0 + h * 0.62 * 0.9); } } keyRects.unshift({ m: m, x: bx, y: y0, w: bk.w, h: bk.h, black: true, row: o.row, hand: o.hand, mark: mk }); });
  }
  // Mallet percussion: a bar row, not piano keys. barLayout() (src/instruments/how/mallet.js) puts the naturals in
  // front, each sharp/flat raised behind on the seam, bars shorter as they rise; a phone-width canvas gets two rows
  // (C4-B4 over C5-C6) so every bar stays >= 24 CSS px wide. Pushes keyRects (debug hook only: bars are not clickable).
  function drawBars(x0, y0, w, h, rec, o) {
    const css = cv.getBoundingClientRect().width || cv.width, pxCss = cv.width / css, rows = barRows(rec, w / pxCss < 450), rh = h / rows.length;
    const fill = (m, base) => o.target.indexOf(m) >= 0 ? accent() : o.good.indexOf(m) >= 0 ? '#5be08a' : recentPress(m) ? '#9fb4d8' : base;
    rows.forEach((row, ri) => {
      const L = barLayout(x0, y0 + ri * rh, w, rh * 0.94, row.lo, row.hi, rootK, [rec.low, rec.high]);
      L.raised.concat(L.bars).forEach(b => { rr(b.x, b.y, b.w, b.h, 4); g.fillStyle = fill(b.m, b.black ? '#7f8fb0' : '#c4d0e6'); g.fill(); g.strokeStyle = b.black ? '#3a4668' : '#26304d'; g.lineWidth = 1.5; g.stroke(); keyRects.push({ m: b.m, x: b.x, y: b.y, w: b.w, h: b.h, black: b.black, row: ri }); });
      if (o.names) L.bars.forEach(b => { g.fillStyle = '#26304d'; font(L.labelPx / rootK, 700); g.textAlign = 'center'; g.fillText(nname(b.m) + (pc(b.m) === 0 ? (Math.floor(b.m / 12) - 1) : ''), b.labelX, b.labelY); });
    });
  }
  // item D2 (Wave kbd): a full 88-key (A0-C8, MIDI 21-108) strip, drawn once
  // per frame under the rows, marking the [lo, hi] window the rows above are
  // currently showing -- so a learner sees where those one or two octaves
  // sit inside the whole keyboard, not just their names. Purely decorative:
  // it pushes nothing into keyRects, so it adds no hit rects and no new
  // arrow-key focus stop. The marked window is set off by both a brighter
  // fill and a stroked outline, never colour alone.
  function drawKbdOverview(x0, y0, w, h, lo, hi) {
    const isW = m => [0, 2, 4, 5, 7, 9, 11].indexOf(pc(m)) >= 0; let nW = 0; for (let m = 21; m <= 108; m++) if (isW(m)) nW++; const kw = w / nW; let i = 0; const xs = {};
    for (let m = 21; m <= 108; m++) if (isW(m)) { xs[m] = x0 + i * kw; i++; }
    const loW = isW(lo) ? lo : lo - 1, hiW = isW(hi) ? hi : hi + 1;
    g.fillStyle = '#1b2130'; g.fillRect(x0, y0, w, h);
    g.fillStyle = accent(); g.fillRect(xs[loW], y0, xs[hiW] + kw - xs[loW], h);
    g.strokeStyle = '#e9edf6'; g.lineWidth = 2; g.strokeRect(xs[loW] + 1, y0 + 1, xs[hiW] + kw - xs[loW] - 2, h - 2);
    kbdOverviewRect = { x: x0, y: y0, w: w, h: h, lo: 21, hi: 108, win: { lo: lo, hi: hi, x: xs[loW], y: y0, w: xs[hiW] + kw - xs[loW], h: h } };
  }
  // The board follows the player's saved capo and left-handed choice (the same
  // instrumentSetup the "How to play it" panel reads). A capo is a fretted-guitar
  // idea only (howKindFor === 'fretboard'), never on a fretless board. Left-handed
  // flips the whole board left to right, as the Songs fretboard and the How panel do
  // (src/core/strings.js flipX): the nut on the right, higher frets to the left, the
  // labels right of the nut reading as usual; string 1 stays on top, and pitches,
  // strings and frets never change. Every x is worked out right-handed and drawn
  // through mx. Rows, string
  // numbers and a string item's note come from src/core/strings.js, as in the cue list;
  // under a capo the fret numbers count from it, as the tab and the item's words do.
  let fretViewLast = null;
  function drawFret(M, e, W, H) {
    const { tuning, capo, leftHanded: lh } = stringSetup(mod), ns = tuning.length, nf = M.frets, open = s => tuning[stringIndexOf(s, ns)]; // open(s): string s's open note, without the capo
    const mx = x => flipX(x, W, lh), x0 = W * 0.15, x1 = W * 0.97, y0 = H * 0.16, y1 = H * 0.84, fx = f => mx(f === 0 ? x0 - W * 0.035 : x0 + (x1 - x0) * ((f - 0.5) / nf)), sy = s => y0 + (y1 - y0) * (rowFromTop(stringIndexOf(s, ns), ns) / (ns - 1));
    // The banjo's short 5th string starts at its fret and is played open only, as Songs draws it (play-view.js fretPicture).
    const short = (instrumentById[mod] || {}).shortString, isShort = s => !!short && stringIndexOf(s, ns) === short.stringIndex, shortX = mx(x0 + (x1 - x0) * (short ? short.from : 0) / nf);
    // String labels end clear of the open-string dot (which is H * 0.05 across from fx(0)), on the nut's side for either hand.
    // A dot is at least 8 CSS px across its radius on a phone (H * 0.05 alone came to about 6.5), never more than half the gap between two strings.
    const dotR = Math.min(Math.max(H * 0.05, 8 * cssK()), (y1 - y0) / Math.max(1, ns - 1) * 0.5 * 0.95), labelGap = dotR + W * 0.02 + 2, labelX = lh ? fx(0) + labelGap : fx(0) - labelGap, labelAlign = lh ? 'left' : 'right';
    const fv = fretViewLast = { leftHanded: lh, capo: capo, nutX: mx(x0), W: W, dots: [], labels: [], labelY: [], labelX: labelX, labelAlign: labelAlign, frets: nf, fretEndX: mx(x1) };
    fv.labelRight = labelX; fv.openLeft = fx(0) - dotR; fv.openRight = fx(0) + dotR;
    // String names: at least 11 CSS px (on a phone the canvas is drawn at twice its size on a short
    // board, where H * 0.055 alone came to about 7 px), but never wider than the room on the nut's
    // side of the label line, nor taller than the gap between two strings.
    const names = [...Array(ns)].map((_, i) => DB.prefs.names ? stringLabel(tuning, stringIndexOf(i + 1, ns), capo) : String(i + 1)), room = (lh ? W - labelX : labelX) - 2;
    let namePx = Math.min(fpx(H * 0.055), (y1 - y0) / Math.max(1, ns - 1) * 0.9); // the real size, set with setFont: with large browser text the room wins
    setFont(namePx, 600); const widest = Math.max(...names.map(n => g.measureText(n).width)); if (widest > room) namePx *= room / widest;
    rr(Math.min(mx(x0), mx(x1)), y0 - H * 0.05, x1 - x0, y1 - y0 + H * 0.1, 6); g.fillStyle = '#2a1c12'; g.fill();
    [3, 5, 7, 9, 12].forEach(f => { if (f > nf) return; g.fillStyle = '#ffffff22'; g.beginPath(); g.arc(fx(f), (y0 + y1) / 2 + (f === 12 ? -H * 0.12 : 0), H * 0.022, 0, 7); g.fill(); if (f === 12) { g.beginPath(); g.arc(fx(f), (y0 + y1) / 2 + H * 0.12, H * 0.022, 0, 7); g.fill(); } });
    // Fretless (bowed) fingerboards draw only the nut, not a grid of fret
    // wires that do not exist: the dot() calls below still place notes at
    // the same fx(f) x-coordinates (f is a semitone position, not a real
    // fret), just with nothing drawn under them to claim a fret is there.
    // Fret numbers: at least 11 CSS px on a phone, never wider than the space between two fret wires.
    const fretPx = Math.min(fpx(H * 0.05), (x1 - x0) / nf * 0.8 / 1.2);
    if (M.fretless) { const x = mx(x0); g.strokeStyle = '#e9edf6'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, y0 - H * 0.05); g.lineTo(x, y1 + H * 0.05); g.stroke(); }
    else for (let f = 0; f <= nf; f++) { const x = mx(x0 + (x1 - x0) * f / nf); g.strokeStyle = f === 0 ? '#e9edf6' : '#8a8f99'; g.lineWidth = f === 0 ? 6 : 2; g.beginPath(); g.moveTo(x, y0 - H * 0.05); g.lineTo(x, y1 + H * 0.05); g.stroke(); if (f > capo) { g.fillStyle = '#93a0bd'; setFont(fretPx, 600); g.textAlign = 'center'; g.fillText(String(f - capo), fx(f), H * 0.97); } } // numbered from the capo, as the words and the tab count
    for (let s = 1; s <= ns; s++) { g.strokeStyle = '#c9ced9'; g.lineWidth = 1 + (s / ns) * 3; g.beginPath(); g.moveTo(isShort(s) ? shortX : mx(x0 - W * 0.06), sy(s)); g.lineTo(mx(x1), sy(s)); g.stroke(); g.fillStyle = '#93a0bd'; setFont(namePx, 600); g.textAlign = labelAlign; const lb = names[s - 1]; fv.labels.push(lb); fv.labelY.push(sy(s)); if (!lh) fv.labelLeft = Math.min(fv.labelLeft ?? labelX, labelX - g.measureText(lb).width); g.fillText(lb, labelX, sy(s) + namePx * 0.36); } // the one string-label rule (src/core/strings.js), as Songs
    if (short) { const s = [...Array(ns)].map((_, i) => i + 1).find(isShort), y = sy(s); fv.short = { string: s, fret: short.from, x: shortX }; g.save(); g.strokeStyle = '#c9ced999'; g.lineWidth = 1; g.setLineDash([3, 6]); g.beginPath(); g.moveTo(mx(x0 - W * 0.06), y); g.lineTo(shortX, y); g.stroke(); g.restore(); g.fillStyle = '#c9ced9'; g.beginPath(); g.arc(shortX, y, H * 0.014, 0, 7); g.fill(); }
    // capo: frets behind it (nut side) are dimmed and unplayable; the bar sits at fret `capo`
    if (capo > 0) { const cx = fx(capo), nx = mx(x0 - W * 0.06); g.fillStyle = '#05070c99'; g.fillRect(Math.min(nx, cx), y0 - H * 0.05, Math.abs(cx - nx), y1 - y0 + H * 0.1); g.strokeStyle = '#f3c52f'; g.lineWidth = H * 0.035; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, y0 - H * 0.04); g.lineTo(cx, y1 + H * 0.04); g.stroke(); g.lineCap = 'butt'; }
    const dot = (s, f, col, txt, a, kind) => { fv.dots.push({ string: s, fret: f, x: fx(f), y: sy(s), r: dotR, kind: kind }); g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(fx(f), sy(s), dotR, 0, 7); g.fill(); g.globalAlpha = 1; if (txt) { g.fillStyle = '#06101d'; let px = Math.min(fpx(H * 0.05), dotR * 1.7); setFont(px); const tw = g.measureText(txt).width; if (tw > dotR * 2 * 0.88) { px *= dotR * 2 * 0.88 / tw; setFont(px); } g.textAlign = 'center'; g.fillText(txt, fx(f), sy(s) + px * 0.36); } };
    if (e && e.info.kind === 'note' && (e.reveal || e.failed)) { if (e.info.string && (!capo || capo + e.info.fret <= nf)) dot(e.info.string, capo + e.info.fret, accent(), DB.prefs.names ? nname(e.info.midi) : '', 1, 'target'); else for (let s = 1; s <= ns; s++) for (let f = capo; f <= nf; f++) if (pc(open(s) + f) === pc(e.info.midi) && !(isShort(s) && f > capo)) dot(s, f, accent(), '', 0.85, 'target'); } // a string item's fret counts from the capo; the board is drawn from the nut
    // Hollow, and only at the octave heard, so what the mic hears never looks like the note being asked for.
    if (heard && heard.freq && MODS[mod].input === 'pluck') { const hm = Math.round(heard.midi); for (let s = 1; s <= ns; s++) for (let f = capo; f <= nf; f++) if (open(s) + f === hm) { fv.dots.push({ string: s, fret: f, x: fx(f), y: sy(s), kind: 'hint' }); g.strokeStyle = '#9fb4d8'; g.lineWidth = H * 0.012; g.beginPath(); g.arc(fx(f), sy(s), dotR, 0, 7); g.stroke(); } }
    fv.caption = [e && e.info.kind === 'note' && !fv.dots.some(d => d.kind === 'target') ? t('stage.fromMemory') : '', fv.dots.some(d => d.kind === 'hint') ? t('stage.heardRing') : ''].filter(Boolean).slice(0, stageCue() ? 1 : 2).join('  ·  '); // one part while the corner cue shares this row
    if (fv.caption) { g.fillStyle = '#93a0bd'; font(H * 0.05, 600); g.textAlign = 'left'; g.fillText(fv.caption, Math.min(mx(x0), mx(x1)), H * 0.085, x1 - x0); }
    if (e && e.info.kind === 'chord') { g.fillStyle = '#e9edf6'; font(H * 0.2); g.textAlign = 'center'; g.fillText(e.info.sym, W * 0.5, H * 0.56); if (typeof e.score === 'number') { g.fillStyle = '#05070c'; rr(W * 0.3, H * 0.66, W * 0.4, H * 0.04, 4); g.fill(); g.fillStyle = e.score > 0.5 ? '#5be08a' : accent(); rr(W * 0.3, H * 0.66, W * 0.4 * c01(e.score), H * 0.04, 4); g.fill(); } }
  }
  // `offScale` (a reading beyond +-50 cents) draws a triangle pointing off
  // the edge instead of the round dot -- shape, not just colour, marks it,
  // since the dot would otherwise just clamp silently to the rail.
  function gauge(x, y, w, cents, label, offScale) { g.fillStyle = '#05070c'; rr(x, y, w, 16, 8); g.fill(); g.fillStyle = '#5be08a55'; g.fillRect(x + w * 0.5 - w * 0.06, y, w * 0.12, 16); g.strokeStyle = '#e9edf6'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + w / 2, y - 5); g.lineTo(x + w / 2, y + 21); g.stroke(); if (cents !== null) { const px = x + w / 2 + clamp(cents / 50, -1, 1) * w / 2; g.fillStyle = Math.abs(cents) < 10 ? '#5be08a' : Math.abs(cents) < 30 ? '#f3c52f' : '#ff6b5e'; if (offScale) { const dir = cents > 0 ? 1 : -1; g.beginPath(); g.moveTo(px, y + 8 - 10); g.lineTo(px + dir * 13, y + 8); g.lineTo(px, y + 8 + 10); g.closePath(); g.fill(); } else { g.beginPath(); g.arc(px, y + 8, 11, 0, 7); g.fill(); } } const fs = Math.max(13 * cssK(), cv.width * 0.017); g.fillStyle = '#93a0bd'; font(fs, 600); g.textAlign = 'left'; g.fillText('flat', x, y + 22 + fs); g.textAlign = 'right'; g.fillText('sharp', x + w, y + 22 + fs); g.textAlign = 'center'; g.fillStyle = '#e9edf6'; font(fs * 1.25, 700); const maxW = Math.min(2 * Math.min(x + w / 2, cv.width - x - w / 2) - 8, w); let lines = [label || '']; if (g.measureText(lines[0]).width > maxW && lines[0].includes(' ')) { lines = []; let cur = ''; label.split(' ').forEach(wd => { const tryLn = cur ? cur + ' ' + wd : wd; if (cur && g.measureText(tryLn).width > maxW) { lines.push(cur); cur = wd; } else cur = tryLn; }); lines.push(cur); } const lw = Math.max(...lines.map(l => g.measureText(l).width)); if (lw > maxW) font(fs * 1.25 * maxW / lw, 700); lines.forEach((l, i) => g.fillText(l, x + w / 2, y - 14 - (lines.length - 1 - i) * fs * 1.45)); }
  function liveCents(target, exact) { if (!heard || !heard.freq) return null; let c = (heard.midi - target) * 100; if (!exact) c = ((c + 600) % 1200 + 1200) % 1200 - 600; return c; }
  function drawVoice(e, W, H) {
    const VKd = Object.assign({}, VOICE_KINDS, DB.prefs.voiceRange ? { mine: ['My range (found by test)', tonicFromRange(exerciseRangeFor(DB.prefs.voiceRange)).tonic] } : {}), base = (VKd[DB.prefs.voice] || VKd.low)[1], rows = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], y = d => H * 0.9 - (H * 0.8) * d / 12;
    // Mi-Fa and Ti-Do are one row apart: where a row is shorter than a line of text (a phone), each pair's two names move apart by what is missing, towards the free row beside them.
    const lack = Math.max(0, fpx(H * 0.055) * 1.2 - H * 0.8 / 12), nudge = d => d === 4 || d === 11 ? lack / 2 : d === 5 || d === 12 ? -lack / 2 : 0;
    rows.forEach(d => { const dia = SOLFA[d] !== undefined, tgt = e && e.info.degree === d; g.fillStyle = tgt ? accent() + '55' : dia ? '#ffffff0d' : '#00000000'; g.fillRect(W * 0.16, y(d) - H * 0.03, W * 0.8, H * 0.06); if (dia || tgt) { g.fillStyle = tgt ? accent() : '#93a0bd'; font(H * 0.055, tgt ? 700 : 600); g.textAlign = 'right'; g.fillText((SOLFA[d] || '') + (DB.prefs.names ? ' ' + nname(base + d) : ''), W * 0.15, y(d) + fpx(H * 0.055) * 0.36 + nudge(d), W * 0.14); } });
    if (heard && heard.freq) { let dd = heard.midi - base; dd = ((dd % 12) + 12) % 12; if (e && e.info.degree === 12 && dd < 1) dd += 12; g.fillStyle = '#e9edf6'; g.beginPath(); g.arc(W * 0.56, y(dd), H * 0.03, 0, 7); g.fill(); g.strokeStyle = '#e9edf6'; g.lineWidth = 2; g.beginPath(); g.moveTo(W * 0.16, y(dd)); g.lineTo(W * 0.96, y(dd)); g.stroke(); }
    if (e) { const need = task.kind === 'hold' ? 2 : 0.5; g.fillStyle = '#5be08a'; g.fillRect(W * 0.16, H * 0.965, W * 0.8 * c01(holdFor / need), H * 0.02); }
    // "Find my range" runs entirely through this per-frame draw call (its
    // only hook into the real per-frame `heard` signal) rather than a
    // polling loop: handleRangeTest('tick', ...) records held-note samples,
    // and the learner sees exactly what the mic is hearing right now, never
    // a state that just says "connected" with nothing behind it.
    if (rangeTest) { handleRangeTest('tick', heard); const heldS = rangeTest.curMidi !== null ? Math.round((performance.now() - rangeTest.curSince) / 100) / 10 : 0; const label = heard && heard.freq ? 'Hearing ' + nname(Math.round(heard.midi)) + (heldS >= 0.4 ? ', held ' + heldS + 's' : '') : 'Listening for your voice...'; g.fillStyle = '#e9edf6'; font(H * 0.05, 600); g.textAlign = 'center'; g.fillText((rangeTest.stage === 'low' ? 'Sing your lowest note — ' : 'Sing your highest note — ') + label, W * 0.5, H * 0.06); }
  }
  // M: the current mod's MODS[mod] record. Reads M.writtenOffset for items
  // whose info() has no `written`/`clef` of its own (plain 'n' ids -- see
  // the R3 recorder/tin-whistle contract in this function's caller): such an
  // item is written at info.midi + (M.writtenOffset || 0) on the treble
  // staff, same as a staff mod with real `written`/`clef` data (the 'w' ids
  // this trio and MODS.wind use).
  function drawStaff(M, e, W, H) {
    const clef = (e && e.info.clef) || 'treble', sp = H * 0.075, yb = H * 0.62, x0 = W * 0.08, x1 = W * 0.6, bottomStep = clef === 'bass' ? 18 : 30;
    g.strokeStyle = '#c9ced9'; g.lineWidth = 2; for (let l = 0; l < 5; l++) { g.beginPath(); g.moveTo(x0, yb - l * sp); g.lineTo(x1, yb - l * sp); g.stroke(); }
    g.fillStyle = '#e9edf6'; g.textAlign = 'left'; g.save(); g.translate(x0 + sp * 1.2, yb); g.scale(sp / 10, sp / 10); g.strokeStyle = '#e9edf6'; g.lineWidth = 2; g.stroke(new Path2D(CLEF_PATHS[clef])); g.restore(); // vector clef: a Unicode music symbol is an empty box on a device with no music font
    const els = task ? task.els : []; els.forEach((el, k) => { const m = el.info.written !== undefined ? el.info.written : el.info.midi + (M.writtenOffset || 0), nm = NAMES[pc(m)], letter = 'CDEFGAB'.indexOf(nm[0]), oct = Math.floor(m / 12) - 1, step = oct * 7 + letter, y = yb - (step - bottomStep) * sp / 2, x = x0 + (x1 - x0) * (0.32 + 0.6 * (k + 0.5) / els.length), isCur = k === task.idx;
      g.strokeStyle = '#c9ced9'; for (let s2 = bottomStep - 2; s2 >= step; s2 -= 2) { g.beginPath(); g.moveTo(x - sp * 0.95, yb - (s2 - bottomStep) * sp / 2); g.lineTo(x + sp * 0.95, yb - (s2 - bottomStep) * sp / 2); g.stroke(); } for (let s3 = bottomStep + 10; s3 <= step; s3 += 2) { g.beginPath(); g.moveTo(x - sp * 0.95, yb - (s3 - bottomStep) * sp / 2); g.lineTo(x + sp * 0.95, yb - (s3 - bottomStep) * sp / 2); g.stroke(); }
      g.fillStyle = k < task.idx ? '#5be08a' : isCur ? accent() : '#e9edf6'; g.beginPath(); g.ellipse(x, y, sp * 0.62, sp * 0.45, -0.35, 0, 7); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 3; g.beginPath(); if (step < bottomStep + 4) { g.moveTo(x + sp * 0.58, y); g.lineTo(x + sp * 0.58, y - sp * 3.2); } else { g.moveTo(x - sp * 0.58, y); g.lineTo(x - sp * 0.58, y + sp * 3.2); } g.stroke();
      if (nm.length > 1) { font(sp * 1.5, 600); g.textAlign = 'right'; g.fillText(nm[1], x - sp * 0.85, y + sp * 0.45); } if (DB.prefs.names) { font(sp * 0.9, 600); g.textAlign = 'center'; g.fillStyle = '#93a0bd'; g.fillText(nname(m, true), x, Math.min(H * 0.985, Math.max(yb + sp * 3.2, y + sp * 1.5))); } }); // label baseline drops below a low notehead (G3 on clarinet/horn) instead of sitting on it
    if (e) { const c = liveCents(e.info.midi, false); gauge(W * 0.66, H * 0.42, W * 0.3, c, c === null ? 'play a note' : Math.abs(c) < 10 ? 'in tune' : Math.round(Math.abs(c)) + ' cents ' + (c > 0 ? 'sharp' : 'flat')); const need = task.kind === 'hold' ? 2 : 0.5; g.fillStyle = '#5be08a'; g.fillRect(W * 0.66, H * 0.3, W * 0.3 * c01(holdFor / need), H * 0.025); }
  }
  function drawHarp(e, W, H) {
    const hk = (Number.isInteger(DB.prefs.harpKey) && DB.prefs.harpKey >= 0 && DB.prefs.harpKey <= 11) ? DB.prefs.harpKey : 0, layout = harpLayoutFor(hk);
    // Top to bottom: what the mic hears, the arrow with BLOW or DRAW, the hole numbers, the comb, each hole's blow note over its draw note, the hold bar.
    // Every row is as tall as its own text (11 CSS px at least), so on a phone the comb gives up height instead of the rows running into each other.
    const numPx = fpx(H * 0.07), lblPx = fpx(H * 0.042), arrowPx = H * 0.2 * rootK, hearBase = Math.max(H * 0.1, fpx(H * 0.05) * 1.1), barY = H * 0.95, names = DB.prefs.names;
    const x0 = W * 0.06, w = W * 0.88, hw = w / 10, y0 = Math.max(H * 0.36, hearBase + 4 + arrowPx * 0.72 + numPx * 1.05 + 14), hh = Math.max(H * 0.12, Math.min(H * 0.3, barY - 4 - 14 - (names ? lblPx * 2.1 + 8 : 0) - y0)), numBase = y0 - 14 - numPx * 0.2, arrowBase = numBase - numPx * 0.85;
    rr(x0 - 10, y0 - 14, w + 20, hh + 28, 14); g.fillStyle = '#8f96a3'; g.fill(); rr(x0 - 2, y0, w + 4, hh, 6); g.fillStyle = '#1b1e26'; g.fill();
    for (let h = 1; h <= 10; h++) { const x = x0 + (h - 1) * hw, tb = e && e.info.hole === h && (e.reveal || e.failed); rr(x + hw * 0.16, y0 + hh * 0.2, hw * 0.68, hh * 0.6, 4); g.fillStyle = tb ? accent() : '#05070c'; g.fill(); g.fillStyle = '#e9edf6'; font(H * 0.07); g.textAlign = 'center'; g.fillText(String(h), x + hw / 2, numBase);
      if (names) { g.fillStyle = '#93a0bd'; font(H * 0.042, 600); g.fillText('↑ ' + nname(layout[h - 1].blow), x + hw / 2, y0 + hh + 14 + lblPx * 0.95); g.fillText('↓ ' + nname(layout[h - 1].draw), x + hw / 2, y0 + hh + 14 + lblPx * 2.05); } }
    if (e) { const x = x0 + (e.info.hole - 0.5) * hw, up = e.info.dir === 'b'; g.fillStyle = accent(); font(H * 0.2); g.textAlign = 'center'; g.fillText(up ? '↑' : '↓', x, arrowBase); font(H * 0.06); g.fillStyle = '#e9edf6'; g.fillText(up ? 'BLOW' : 'DRAW', x + hw * (e.info.hole > 8 ? -1.3 : 1.3), arrowBase - arrowPx * 0.22); const c = liveCents(e.info.midi, true); g.fillStyle = '#5be08a'; g.fillRect(x0, barY, w * c01(holdFor / (task.kind === 'hold' ? 2 : 0.5)), H * 0.025); if (heard && heard.freq) { font(H * 0.05, 600); g.fillStyle = '#93a0bd'; g.textAlign = 'left'; g.fillText('Hearing ' + nname(heard.midi, true) + (c !== null && Math.abs(c) < 100 ? ', ' + Math.round(Math.abs(c)) + ' cents ' + (c > 0 ? 'sharp' : 'flat') : ''), x0, hearBase); } }
  }
  function drawEar(W, H) { const t = task; if (t && t.revealed && t.played) { drawKeys(W * 0.05, H * 0.3, W * 0.9, H * 0.5, 48, 84, { target: t.played, good: [], names: DB.prefs.names }); g.fillStyle = '#e9edf6'; font(H * 0.09); g.textAlign = 'center'; g.fillText(t.played.map(m => nname(m)).join('  →  '), W / 2, H * 0.18); } else { g.fillStyle = accent(); font(H * 0.5); g.textAlign = 'center'; g.fillText('?', W / 2, H * 0.66); g.strokeStyle = accent(); g.lineWidth = 4; if (reducedMotion) { g.beginPath(); g.arc(W / 2, H * 0.5, H * 0.35, 0, 7); g.stroke(); } else { const k = (performance.now() / 600) % 1; g.globalAlpha = 1 - k; g.beginPath(); g.arc(W / 2, H * 0.5, H * (0.3 + 0.15 * k), 0, 7); g.stroke(); g.globalAlpha = 1; } } }
  // ---------- beat cues: what each timed exercise shows of the beat (timing in src/core/beat-cues.js) ----------
  // lastCue is what this frame showed, for the test hook; draw() clears it each frame.
  let lastCue = null;
  const cueLatency = () => DB.latencyMs != null ? DB.latencyMs : (actx ? (actx.outputLatency || actx.baseLatency || 0) * 1000 : 0);
  function drawBeatNumber(beat, x, y, size, alpha) {
    if (!beat) return; g.save(); g.globalAlpha = alpha || 1; g.fillStyle = beat.n === 1 ? '#f3c52f' : '#e9edf6'; font(size * (reducedMotion ? 1 : 1 + 0.18 * beat.pulse)); g.textAlign = 'center'; g.fillText(String(beat.n), x, y); g.restore();
  }
  // Reduced motion: the line steps from beat to beat instead of sliding.
  function cueSweep(t, times, beat, points) { return sweepAt(reducedMotion && beat ? times[beat.index] : t, points); }
  function barBeat(t) { const times = beatTimes(bar.t0, bar.spb, Math.round((bar.barEnd - bar.t0) / bar.spb)); return { times: times, beat: beatAt(t, times, bar.countBeats) }; }
  function drawBar(W, H) {
    if (!bar || !task) return; const x0 = W * 0.08, x1 = W * 0.94, bw = (x1 - x0) / 4, y = H * 0.48, t = cueClock(now(), cueLatency(), S.offset), stem = H * 0.26, nh = H * 0.045;
    g.strokeStyle = '#c9ced9'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 - 10, y); g.lineTo(x1 + 10, y); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(x0 - 10, y - H * 0.2); g.lineTo(x0 - 10, y + H * 0.2); g.moveTo(x1 + 10, y - H * 0.2); g.lineTo(x1 + 10, y + H * 0.2); g.stroke();
    for (let b = 0; b < 4; b++) { g.fillStyle = '#93a0bd'; font(H * 0.07, 600); g.textAlign = 'center'; g.fillText(String(b + 1), x0 + (b + 0.12) * bw, H * 0.93); }
    const X = beat => x0 + (beat + 0.12) * bw; g.fillStyle = '#e9edf6'; g.strokeStyle = '#e9edf6';
    task.els.forEach(e => { const c = e.info.cell, b0 = e.b0, col = bar.judged ? (e.failed ? '#ff6b5e' : '#5be08a') : '#e9edf6'; g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 3;
      const head = (beat, hollow) => { g.beginPath(); g.ellipse(X(beat), y, nh * 1.35, nh, -0.35, 0, 7); if (hollow) { g.lineWidth = 4; g.stroke(); g.lineWidth = 3; } else g.fill(); g.beginPath(); g.moveTo(X(beat) + nh * 1.25, y); g.lineTo(X(beat) + nh * 1.25, y - stem); g.stroke(); };
      const beam = (a, b2, lvl) => { g.lineWidth = H * 0.028; g.beginPath(); g.moveTo(X(a) + nh * 1.25, y - stem + lvl * H * 0.05); g.lineTo(X(b2) + nh * 1.25, y - stem + lvl * H * 0.05); g.stroke(); g.lineWidth = 3; };
      const flag = beat => { g.beginPath(); g.moveTo(X(beat) + nh * 1.25, y - stem); g.quadraticCurveTo(X(beat) + nh * 3.4, y - stem * 0.7, X(beat) + nh * 2.4, y - stem * 0.35); g.stroke(); };
      const rest8 = beat => { font(H * 0.16, 600); g.textAlign = 'center'; g.fillText('•', X(beat), y - H * 0.02); g.beginPath(); g.moveTo(X(beat) + 3, y - H * 0.05); g.lineTo(X(beat) - nh, y + H * 0.1); g.stroke(); };
      if (c === 'q') head(b0); else if (c === 'h') head(b0, true); else if (c === 'qr') { g.beginPath(); g.moveTo(X(b0) - nh, y - H * 0.1); g.lineTo(X(b0) + nh, y - H * 0.03); g.lineTo(X(b0) - nh, y + H * 0.03); g.lineTo(X(b0) + nh, y + H * 0.1); g.stroke(); }
      else if (c === 'ee') { head(b0); head(b0 + 0.5); beam(b0, b0 + 0.5, 0); } else if (c === 'ssss') { [0, 0.25, 0.5, 0.75].forEach(o => head(b0 + o)); beam(b0, b0 + 0.75, 0); beam(b0, b0 + 0.75, 1); }
      else if (c === 'dqe') { head(b0); g.beginPath(); g.arc(X(b0) + nh * 2.6, y, nh * 0.4, 0, 7); g.fill(); head(b0 + 1.5); flag(b0 + 1.5); } else if (c === 'ree') { rest8(b0); head(b0 + 0.5); flag(b0 + 0.5); }
      else if (c === 'ess') { head(b0); head(b0 + 0.5); head(b0 + 0.75); beam(b0, b0 + 0.75, 0); beam(b0 + 0.5, b0 + 0.75, 1); } else if (c === 'sse') { head(b0); head(b0 + 0.25); head(b0 + 0.5); beam(b0, b0 + 0.5, 0); beam(b0, b0 + 0.25, 1); }
      else if (c === 'eqe') { head(b0); flag(b0); head(b0 + 0.5); head(b0 + 1.5); flag(b0 + 1.5); } });
    if (bar.judged) { bar.onsets.forEach(o => { const beat = (o.t - bar.playAt) / bar.spb, v = hitVerdict(o.hit), mark = v === 'missed' ? '✗' : v === 'on-time' ? '✓' : v === 'early' ? tl('verdict.earlyMark') : tl('verdict.lateMark'); g.fillStyle = VERDICTS[v].ink; const mx = X(beat) - 3 + (o.hit || 0) / bar.spb * bw; g.fillRect(mx, y + H * 0.2, 6, H * 0.08); font(Math.max(H * 0.032, 12 * cssK()), 700); g.textAlign = 'center'; g.fillText(mark, Math.max(mx + 3, x0 + g.measureText(mark).width / 2 + 4), y + H * 0.2 - 4); }); bar.taps.filter(tp => !tp.used).forEach(tp => { g.fillStyle = VERDICTS.extra.ink; font(H * 0.07); g.textAlign = 'center'; g.fillText('×', X((tp.t - bar.playAt) / bar.spb), y + H * 0.28); }); }
    if (!bar.judged) drawBarCue('bar', t, W, H, y, [{ t: bar.t0, x: x0 - 10 }, { t: bar.playAt, x: X(0) }, { t: bar.barEnd, x: X(4) }]);
    if (!bar.judged && t >= bar.playAt) bar.taps.forEach(tp => { g.fillStyle = '#93a0bd'; g.fillRect(X((tp.t - bar.playAt) / bar.spb) - 2, y + H * 0.2, 4, H * 0.06); });
  }
  // The rhythm bars: the number counts up through the count-in and the bar, and the line walks in to the first note during the count-in.
  function drawBarCue(kind, t, W, H, y, points) {
    const { times, beat } = barBeat(t), x = cueSweep(t, times, beat, points);
    drawBeatNumber(beat, W * 0.5, H * 0.19, H * 0.17); // sits on top of the stems, which reach H * 0.22
    // Not the instrument's colour: rhythm's pale blue reads as a barline.
    g.strokeStyle = '#f3c52f'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y - H * 0.34); g.lineTo(x, y + H * 0.2); g.stroke();
    lastCue = { kind: kind, t: t, n: beat ? beat.n : null, sweepX: x, rings: [], lit: [], cell: null };
  }
  // rests, ties, triplet brackets, dots and the time signature, for the rhythm-vocabulary bars
  // The bar on a percussion staff (top), the kit from the throne (bottom): the bar's drums outlined, the
  // piece just hit flashing; after judging, a mark under each note. While the bar runs: the beat number beside
  // the staff, a line crossing each note on time, and a ring closing on each drum as its next hit nears.
  // what each drawn piece is called on the kit (a beginner reads the name; the key letter is only a hint); the words come from drum-kit.js's kitLines(), the table the set-up sheet and the panel read too. [name, second line, side it prefers (l/r/u/d), 's' for the small print of the hi-hat's tab and pedal]; the hi-hat is named once, on its disc
  const KIT_SIDE = { 'hihat-pedal': ['l', 's'], 'hihat-open': ['u', 's'], 'tom-floor': ['l'], 'tom-mid': ['u'], 'tom-high': ['u'] };
  const kitDrawNames = () => Object.fromEntries(DRUMS.map(k => { const [a, b = ''] = kitLines(k.id), [side = '', small = ''] = KIT_SIDE[k.id] || []; return [k.id, [a, b, side, small]]; }));
  function requiredKitPieces() { return task && task.kind === 'kit' && bar ? [...new Set(bar.onsets.flatMap(o => o.pieces))] : []; }
  function drawKit(W, H) {
    const on = bar && task && task.kind === 'kit' && bar.staff, t = cueClock(now(), cueLatency(), S.offset), cueLit = {}, want = {}, bw = W * 0.94, bh = on ? H * 0.62 : H * 0.9, box = { x: (W - bw) / 2, y: on ? H * 0.37 : (H - bh) / 2, w: bw, h: bh, s: bh };
    let rings = []; kitBox = box; kitLabels = []; if (on) { bar.kitBox = box; bar.onsets.forEach(o => o.pieces.forEach(p => { want[p] = 1; }));
      const sc = Math.min(W * 0.9 / 400, H * 0.33 / 130), x0 = (W - 400 * sc) / 2, y0 = H * 0.02, midY = y0 + 65 * sc, sweepX = bar.judged ? 0 : cueSweep(t, barBeat(t).times, barBeat(t).beat, [{ t: bar.t0, x: x0 }, ...bar.onsets.map((o, i) => ({ t: o.t, x: x0 + (bar.noteX[i] || 0) * sc })), { t: bar.barEnd, x: x0 + 400 * sc }]);
      if (!bar.judged) {
        // The margin beside the staff holds the number; on a phone the staff fills the width, so it sits faint behind the staff instead.
        const beat = barBeat(t).beat, size = Math.min(H * 0.18, x0 * 0.8), fits = size >= 28, next = drumRings(bar.onsets, t, bar.spb);
        if (fits) drawBeatNumber(beat, W - x0 / 2, midY + size * 0.35, size); else drawBeatNumber(beat, W / 2, midY + 40 * sc, 110 * sc, 0.35);
        bar.onsets.forEach(o => { if (Math.abs(o.t - t) < 0.085) o.pieces.forEach(p => { cueLit[p] = 1; }); });
        if (reducedMotion) next.forEach(r => { cueLit[r.piece] = 1; }); else rings = next;
        lastCue = { kind: 'kit', t: t, n: beat ? beat.n : null, sweepX: sweepX, noteX: bar.onsets.map((o, i) => x0 + (bar.noteX[i] || 0) * sc), rings: rings, lit: Object.keys(cueLit), cell: null };
      }
      g.save(); g.translate(x0, y0); g.scale(sc, sc); g.strokeStyle = '#c9ced9'; g.fillStyle = '#e9edf6'; g.lineWidth = 1.5 / sc; g.font = '700 13px "Barlow Condensed", Arial, sans-serif'; g.textAlign = 'left'; drawPrimitives(g, bar.staff, {}); g.restore(); // the time signature's digits are notation, sized in staff units (a digit is about one staff space), not display text
      if (!bar.judged) { g.strokeStyle = accent(); g.lineWidth = 3; g.beginPath(); g.moveTo(sweepX, y0); g.lineTo(sweepX, y0 + 130 * sc); g.stroke(); }
      bar.onsets.forEach((o, i) => { const x = x0 + (bar.noteX[i] || 0) * sc; if (o.flam) { g.fillStyle = '#93a0bd'; font(11 * sc, 700); g.textAlign = 'center'; g.fillText(tl('kit.flam'), x, y0 + 10 * sc); } const sk = task.kit.bar.hits[i] && task.kit.bar.hits[i].sticking; if (sk) { g.fillStyle = '#93a0bd'; font(11 * sc, 700); g.textAlign = 'center'; g.fillText(tl('kit.stick.' + sk), x, y0 + 100 * sc); } if (!bar.judged || !o.res) return; g.fillStyle = VERDICTS[kitOnsetVerdict(o.res)].ink; g.beginPath(); g.arc(x, y0 + 122 * sc, 5 * sc, 0, 7); g.fill(); }); }
    // the kit is drawn from the throne in a frame that keeps its shape inside the box (drum-kit.js): drums are heads with a rim, cymbals discs with a bell, pedals footboards, the open hi-hat a square tab resting on the hi-hat disc
    const f = kitFrame(box), m = f.h, thr = { x: f.x + (THRONE.x - THRONE.w / 2) * m, y: f.y + (THRONE.y - THRONE.h / 2) * m, w: THRONE.w * m, h: THRONE.h * m };
    const laid = Object.fromEntries(kitLayout(DB.prefs.kit, requiredKitPieces()).map(q => [q.id, q])), pcs = kitRegions(box, DB.prefs.kit, requiredKitPieces()).map(r => { const flash = kitFlash.piece === r.id && performance.now() - kitFlash.at < 160, c = r.kind === 'circle', p = { id: r.id, shape: r.shape }; return { p, r, x: r.cx, y: r.cy, hw: c ? r.r : r.w / 2, hh: c ? r.r : r.h / 2, rr: c ? r.r : 0, bb: c ? { x: r.cx - r.r, y: r.cy - r.r, w: r.r * 2, h: r.r * 2 } : { x: r.x, y: r.y, w: r.w, h: r.h }, lit: flash || !!cueLit[r.id], flash, hint: r.id === 'hihat-pedal' && want['hihat-closed'] && !want['hihat-pedal'] }; });
    kitPieces = pcs.map(c => c.r); // the regions this frame draws (window.__coach.kitPieces())
    g.beginPath(); g.ellipse(thr.x + thr.w / 2, thr.y + thr.h / 2, thr.w / 2, thr.h / 2, 0, 0, 7); g.fillStyle = '#1b2130'; g.fill(); g.strokeStyle = '#93a0bd'; g.lineWidth = 1; g.stroke();
    // the tab is first in hit order and drawn last, over the hi-hat disc; a closed hi-hat wanted outlines the hi-hat pedal (dashed, never filled) because the left foot holds it shut
    pcs.slice().reverse().forEach(({ p, r, x, y, lit, flash, hint }) => { const rc = r.kind === 'circle'; g.beginPath(); if (rc) g.arc(x, y, r.r, 0, 7); else g.rect(r.x, r.y, r.w, r.h); g.fillStyle = flash ? '#f3c52f' : lit ? '#f08a4b' : p.shape === 'cymbal' || p.shape === 'tab' ? '#2a3140' : '#1b2130'; g.fill(); const on = want[p.id] || hint; g.strokeStyle = on ? '#f08a4b' : '#93a0bd'; g.lineWidth = on ? 3 : 1.5; if (hint) g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]);
      // the piece's line-icon is the set-up sheet's own outline (pieceIcon), drawn in frame units
      g.save(); g.translate(f.x, f.y); g.scale(m, m); g.strokeStyle = '#93a0bd'; g.lineWidth = 1 / m; g.stroke(new Path2D(pieceIcon(p.id, laid[p.id]))); g.restore(); });
    // each ring lands on its drum's own rim at the moment to hit it
    rings.forEach(({ piece, progress }) => { const q = pcs.find(c => c.p.id === piece); if (!q) return; const grow = 1.2 * (1 - progress); g.strokeStyle = '#f3c52f'; g.lineWidth = 3; g.globalAlpha = 0.35 + 0.65 * progress; g.beginPath(); if (q.r.kind === 'circle') g.arc(q.x, q.y, q.rr * (1 + grow), 0, 7); else g.rect(q.r.x - q.hw * grow, q.r.y - q.hh * grow, q.r.w + 2 * q.hw * grow, q.r.h + 2 * q.hh * grow); g.stroke(); g.globalAlpha = 1; });
    // Names go on after every circle is down. A name that fits is written inside its circle; any other tries its own side, the opposite side, then under and over the circle, and takes the first spot that touches no other name, no other piece and not the canvas edge; with none free it loses its second line (closed/pedal/open) and tries again, so two names never run into each other on a phone-width kit.
    const drawNames = kitDrawNames(), placed = [], hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    // The computer-key letters show only where a keyboard is likely (kitKeysShown). A name goes inside its own piece when it fits there, on one line or on two ("High" over "tom", as the Songs kit picture writes it), with the key letter under it when letters are shown; on a phone that is every piece but the hi-hat's small tab and pedal.
    const keys = kitKeysShown(), keyPx = keys ? fpx(m * 0.034) : 0, gapTo = (b, o) => o.kind === 'circle' ? Math.max(0, Math.hypot(Math.max(b.x - o.cx, 0, o.cx - b.x - b.w), Math.max(b.y - o.cy, 0, o.cy - b.y - b.h)) - o.r) : Math.hypot(Math.max(o.x - b.x - b.w, 0, b.x - o.x - o.w), Math.max(o.y - b.y - b.h, 0, b.y - o.y - o.h));
    pcs.slice().sort((a, b) => Number(a.p.id === 'kick') - Number(b.p.id === 'kick')).forEach(({ p, r: reg, x, y, rr, hw, hh, lit }) => {
      const nm = drawNames[p.id], small = nm[3] === 's', wgt = small ? 400 : 700, fs = small ? fpx(0) : fpx(m * 0.05), fs2 = Math.max(fpx(0), Math.round(fs * 0.85)), key = DRUM[p.id].pcKey.toUpperCase(); setFont(fs, wgt); const wd = s => g.measureText(s).width, tw = wd(nm[0]);
      let sw = 0; if (nm[1]) { setFont(fs2, 400); sw = wd(nm[1]); setFont(fs, wgt); }
      const whole = nm[1] ? nm[0] + ' ' + nm[1] : nm[0], broken = nm[1] ? [nm[0], nm[1]] : whole.indexOf(' ') > 0 ? whole.split(' ') : null;
      const boxIn = lines => { const w = Math.max(...lines.map(wd)), h = lines.length * fs, all = h + keyPx, top = y - all / 2; return { lines, w, top, all, r: { id: p.id, x: x - w / 2, y: top, w: w, h: h } }; };
      const fitsIn = c => (rr > 0 ? Math.hypot(Math.max(c.w, keyPx * 0.7) / 2, c.all / 2) <= rr - 1 : c.w + 2 <= hw * 2 && c.all <= hh * 2) && !pcs.some(o => o.p !== p && gapTo(c.r, o.r) <= 0) && !placed.some(q => hit(c.r, q));
      const within = (nm[1] ? [broken, [whole]] : [[whole], broken]).filter(Boolean).map(boxIn).find(fitsIn); // the high and mid tom are always two lines (kitLines); any other name breaks at its space only where one line does not fit
      g.fillStyle = within && lit ? '#05070c' : '#e9edf6';
      if (within) { g.textAlign = 'center'; within.lines.forEach((ln, i) => g.fillText(ln, x, within.top + fs * (i + 0.82))); kitLabels.push(within.r); placed.push(within.r); }
      else {
        const side = (dir, two, dy = 0) => { const lw = two ? Math.max(tw, sw) : tw, lx = dir < 0 ? x - hw - 5 : x + hw + 5; return { ax: lx, al: dir < 0 ? 'right' : 'left', by: y - dy - (two ? 1 : -fs * 0.35), two, r: { id: p.id, x: dir < 0 ? lx - lw : lx, y: y - dy - fs * 1.05, w: lw, h: two ? fs * 2.2 : fs * 1.2 } }; };
        const stack = (dir, two) => { const lw = two ? Math.max(tw, sw) : tw, by = dir > 0 ? y + hh + 2 + fs * 1.05 : y - hh - 4 - (two ? fs * 0.95 : 0); return { ax: x, al: 'center', by, two, r: { id: p.id, x: x - lw / 2, y: by - fs * 1.05, w: lw, h: two ? fs * 2.2 : fs * 1.2 } }; };
        const dir = (nm[2] === 'l' ? -1 : 1) * (DB.prefs.kit.leftHanded ? -1 : 1);
        // strict: the name must also sit nearer its own piece than any other (by 1.5 px), so on a phone a name never reads as the neighbour's
        const free = (c, strict) => c.r.x >= 0 && c.r.x + c.r.w <= W && c.r.y >= 0 && c.r.y + c.r.h <= H && !placed.some(q => hit({ x: c.r.x - 2, y: c.r.y - 2, w: c.r.w + 4, h: c.r.h + 4 }, q)) && !hit(c.r, thr) && !pcs.some(o => o.p !== p && hit(c.r, o.bb)) && (!strict || !pcs.some(o => o.p !== p && gapTo(c.r, o.r) <= gapTo(c.r, reg) + 1.5));
        const shifted = (c, dx) => ({ ...c, ax: c.ax + dx, r: { ...c.r, x: c.r.x + dx } });
        let pick = null; for (const strict of [true, false]) { for (const two of nm[1] ? [true, false] : [false]) { const first = nm[2] === 'u' ? [stack(-1, two)] : nm[2] === 'd' ? [stack(1, two)] : []; pick = [...first, side(dir, two), side(dir, two, fs * 0.6), side(dir, two, -fs * 0.6), side(-dir, two), stack(1, two), stack(-1, two), ...[0.5, -0.5, 1, -1].flatMap(dx => [shifted(stack(1, two), fs * dx), shifted(stack(-1, two), fs * dx)]), ...[1.5, -1.5, 2.5, -2.5].flatMap(dy => [side(dir, two, fs * dy), side(-dir, two, fs * dy)])].find(c => free(c, strict)); if (pick) break; } if (pick) break; }
        // On a small active kit, the staff leaves little room beside the
        // snare. Search nearby gaps before falling back to a colliding label.
        if (!pick) {
          const candidates = [];
          for (let dx = -8; dx <= 8; dx++) for (let dy = -8; dy <= 8; dy++) {
            const ax = x + dx * fs * 0.75, by = y + dy * fs * 0.75;
            candidates.push({ ax, by, al: 'center', two: false, distance: dx * dx + dy * dy, r: { id: p.id, x: ax - tw / 2, y: by - fs * 1.05, w: tw, h: fs * 1.2 } });
          }
          candidates.sort((a, b) => a.distance - b.distance); pick = candidates.find(c => free(c, true)) || candidates.find(c => free(c, false));
        }
        if (!pick) pick = side(dir, !!nm[1]);
        g.textAlign = pick.al; g.fillText(nm[0], pick.ax, pick.by); if (pick.two) { setFont(fs2, 400); g.fillText(nm[1], pick.ax, pick.by + fs * 0.95 + 1); }
        kitLabels.push(pick.r); placed.push(pick.r);
      }
      if (keys) { setFont(keyPx, 700); g.textAlign = 'center'; g.fillStyle = lit ? '#05070c' : '#f3c52f'; g.fillText(key, x, within ? within.top + within.all - keyPx * 0.14 : y + keyPx * 0.36); } });
  }
  // The computer-key letters on the kit: only where a computer keyboard is likely. A touch-only device (a phone, a tablet) has none, so the letters stay off there until a real key is pressed.
  let kitKeySeen = false;
  document.addEventListener('keydown', ev => { const tg = ev.target && ev.target.tagName; if (ev.key && ev.key !== 'Unidentified' && tg !== 'INPUT' && tg !== 'TEXTAREA' && tg !== 'SELECT') kitKeySeen = true; }, true); // an on-screen keyboard typing into a field is not a computer keyboard
  const kitKeysShown = () => kitKeySeen || !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function drawBar2(W, H) {
    if (!bar || !task) return; const x0 = W * 0.1, x1 = W * 0.94, y = H * 0.48, t = cueClock(now(), cueLatency(), S.offset), stem = H * 0.26, nh = H * 0.045;
    const total = RHY.totalTicks(bar.phrase.events) || 1, X = tick => x0 + (tick / total) * (x1 - x0);
    g.strokeStyle = '#c9ced9'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 - 10, y); g.lineTo(x1 + 10, y); g.stroke();
    bar.phrase.bars.forEach((b, i) => { const bx = i === 0 ? x0 - 10 : X(RHY.totalTicks(bar.phrase.events.slice(0, b.start))); g.lineWidth = i === 0 || i === bar.phrase.bars.length - 1 ? 4 : 2; g.beginPath(); g.moveTo(bx, y - H * 0.2); g.lineTo(bx, y + H * 0.2); g.stroke(); });
    g.lineWidth = 4; g.beginPath(); g.moveTo(x1 + 10, y - H * 0.2); g.lineTo(x1 + 10, y + H * 0.2); g.stroke();
    g.fillStyle = '#93a0bd'; font(H * 0.09, 700); g.textAlign = 'center'; g.fillText(bar.metre.split('/')[0], x0 - 25, y - H * 0.06); g.fillText(bar.metre.split('/')[1], x0 - 25, y + H * 0.11);
    let cursor = 0; const tripletGroups = [];
    bar.phrase.events.forEach((ev, i) => {
      const startTick = cursor, col = bar.judged ? (task.els[0].failed ? '#ff6b5e' : '#5be08a') : '#e9edf6'; g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 3;
      const dotted = ev.dur === 720 || ev.dur === 360 || ev.dur === 1440;
      if (ev.rest) {
        if (ev.dur >= 960) { g.fillRect(X(startTick), ev.dur >= 1920 ? y + H * 0.03 : y - H * 0.06, nh * 1.6, H * 0.045); }
        else { font(H * 0.16, 600); g.textAlign = 'center'; g.fillText('•', X(startTick) + nh, y - H * 0.02); g.beginPath(); g.moveTo(X(startTick) + nh + 3, y - H * 0.05); g.lineTo(X(startTick), y + H * 0.1); g.stroke(); }
      } else if (!ev.tied) {
        const hollow = ev.dur >= 960; g.beginPath(); g.ellipse(X(startTick), y, nh * 1.35, nh, -0.35, 0, 7); if (hollow) { g.lineWidth = 4; g.stroke(); g.lineWidth = 3; } else g.fill();
        if (ev.dur < 1920) { g.beginPath(); g.moveTo(X(startTick) + nh * 1.25, y); g.lineTo(X(startTick) + nh * 1.25, y - stem); g.stroke(); }
        if (ev.dur <= 240) { g.beginPath(); g.moveTo(X(startTick) + nh * 1.25, y - stem); g.quadraticCurveTo(X(startTick) + nh * 3.4, y - stem * 0.7, X(startTick) + nh * 2.4, y - stem * 0.35); g.stroke(); }
      }
      if (dotted) { g.beginPath(); g.arc(X(startTick) + nh * 2.6, ev.rest ? y - H * 0.06 : y, nh * 0.4, 0, 7); g.fill(); }
      if (ev.triplet) { if (!tripletGroups.length || tripletGroups[tripletGroups.length - 1].last !== i - 1) tripletGroups.push({ first: i, firstTick: startTick, last: i }); else tripletGroups[tripletGroups.length - 1].last = i, tripletGroups[tripletGroups.length - 1].lastTick = startTick; }
      // a tied event draws a curve from the previous sounding head to here, showing the note continues
      if (ev.tied) { const px = X(startTick) - (total / 40); g.beginPath(); g.moveTo(px, y - nh * 1.6); g.quadraticCurveTo((px + X(startTick)) / 2, y - nh * 2.6, X(startTick) + nh, y - nh * 1.6); g.stroke(); }
      cursor += ev.dur;
    });
    tripletGroups.forEach(grp => { const x2 = X(grp.lastTick != null ? grp.lastTick : grp.firstTick) + nh * 1.3, x1t = X(grp.firstTick); g.strokeStyle = '#93a0bd'; g.lineWidth = 2; g.beginPath(); g.moveTo(x1t, y - stem * 1.15); g.lineTo(x2, y - stem * 1.15); g.stroke(); g.fillStyle = '#93a0bd'; font(H * 0.06, 700); g.textAlign = 'center'; g.fillText('3', (x1t + x2) / 2, y - stem * 1.25); });
    if (bar.judged) { bar.onsets.forEach(o => { const tick = Math.round(((o.t - bar.playAt) / (bar.end - 0.3 - bar.playAt)) * total); g.fillStyle = VERDICTS[hitVerdict(o.hit)].ink; g.fillRect(X(tick) - 3, y + H * 0.2, 6, H * 0.08); }); bar.taps.filter(tp => !tp.used).forEach(tp => { g.fillStyle = VERDICTS.extra.ink; font(H * 0.07); g.textAlign = 'center'; g.fillText('×', X(((tp.t - bar.playAt) / (bar.end - 0.3 - bar.playAt)) * total), y + H * 0.28); }); }
    if (!bar.judged) drawBarCue('bar2', t, W, H, y, [{ t: bar.t0, x: x0 - 10 }, { t: bar.playAt, x: X(0) }, { t: bar.barEnd, x: X(total) }]);
  }
  // Play in time: a strip over the instrument with the count, the four notes in a row, and a line that reaches each note's cell on its beat.
  function drawGrooveCue(W, H) {
    if (groove.judged) return;
    const t = cueClock(now(), cueLatency(), 0), n = task.els.length, spb = groove.spb, h = H * 0.13, x0 = W * 0.12, x1 = W * 0.98, cw = (x1 - x0) / n, centre = i => x0 + (i + 0.5) * cw;
    const times = beatTimes(groove.t0, spb, n * 2), beat = beatAt(t, times, n), at = Math.floor((t - groove.grid[0]) / spb + 0.5), cell = at >= 0 && at < n ? at : null;
    const x = cueSweep(t, times, beat, [{ t: groove.t0, x: x0 }, ...groove.grid.map((gt, i) => ({ t: gt, x: centre(i) })), { t: groove.grid[n - 1] + spb / 2, x: x1 }]);
    g.fillStyle = 'rgba(12,15,22,0.92)'; g.fillRect(0, 0, W, h); drawBeatNumber(beat, x0 / 2, h * 0.8, h * 0.85);
    task.els.forEach((e, i) => { const label = promptFor(e.info, e.reveal); if (i === cell) { g.fillStyle = '#f3c52f'; g.fillRect(x0 + i * cw + 2, 2, cw - 4, h - 4); } g.fillStyle = i === cell ? '#05070c' : '#e9edf6'; font(h * 0.5, 700); const wide = g.measureText(label).width; if (wide > cw * 0.9) font(h * 0.36 * cw * 0.9 / wide, 700); g.textAlign = 'center'; g.fillText(label, centre(i), h * 0.62); });
    g.strokeStyle = accent(); g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    lastCue = { kind: 'groove', t: t, n: beat ? beat.n : null, sweepX: x, rings: [], lit: [], cell: cell };
  }
  // Overlay staff for the five wired instruments (NOTATE_MOD_IDS), additive
  // to each instrument's existing drawing so today's display is unchanged
  // when the preference is left at 'names'. Never prints the letter name
  // unless the app's own reveal flag says so.
  // True when the staff overlay is on for any wired instrument, so draw()
  // gives the staff its own top band (0..0.42H) and the instrument the rest.
  // The keyboard's grand staff is twice as tall, so it gets 0.55H, the rest 0.42H.
  // The keyboard's band also leaves its keys >= 24 CSS px tall (the tap floor): 90 CSS px of key area, since the two rows are 0.27 of it.
  const staffBandH = (m, H) => m === 'kbd' ? Math.min(0.55, 1 - 90 * (cv.width / (cv.getBoundingClientRect().width || cv.width)) / H) : 0.42;
  const staffBand = m => NOTATE_MOD_IDS.indexOf(m) >= 0 && (DB.prefs.notate[m] || 'names') !== 'names';
  function drawNotation(e, W, H) {
    lastStaff = null;
    if (!e || e.info.kind !== 'note' || e.info.midi === null || e.info.midi === undefined) return;
    const notate = DB.prefs.notate[mod] || 'names';
    if (notate === 'names') return;
    const rec = instrumentById[mod];
    if (!rec) return;
    const out = forInstrument(rec, e.info.midi, { item: e.info, width: 280 });
    if (!out) return;
    const nameShown = notate === 'both' && DB.prefs.names && !!(e.reveal || e.failed);
    lastStaff = Object.assign({ nameShown: nameShown }, out);
    // The instrument's own drawing is moved down out of the way (draw()),
    // so its staff takes the top band: -20..115 staff units tall, never
    // wider than the canvas. Everything else keeps the original origin.
    const band = staffBand(mod), scale = band ? Math.min(H * (mod === 'kbd' ? 0.0023 : 0.0027), W * 0.9 / 280) : H * 0.0075, x0 = W * 0.05, y0 = band ? H * 0.02 + 20 * scale : H * 0.06;
    g.save();
    g.translate(x0, y0); g.scale(scale, scale);
    g.strokeStyle = '#c9ced9'; g.fillStyle = '#e9edf6'; g.lineWidth = 1.5 / scale;
    drawPrimitives(g, out.primitives, {});
    if (out.tab) drawPrimitives(g, out.tab.primitives, {});
    g.restore();
    if (nameShown) {
      g.fillStyle = '#93a0bd'; font(H * 0.05, 600); g.textAlign = 'left';
      g.fillText(nname(e.info.midi), x0, band ? H * (staffBandH(mod, H) - 0.02) : y0 + H * 0.34);
    }
  }
  let kbdTargetDbg = []; // last keyboard target list drawn (debug hook only)
  function draw() {
    lastCue = null;
    rootK = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16; cv.classList.toggle('staffkbd', staffBand('kbd') && mod === 'kbd'); cv.classList.toggle('staffed', mod !== 'kbd' && !!MODS[mod] && staffBand(mod)); cv.classList.toggle('kbd', mod === 'kbd'); size(); const W = cv.width, H = cv.height; g.clearRect(0, 0, W, H); rowRects = []; keyRects = []; kbdOverviewRect = null; kbdZoom = null; if (mod !== 'kbd') syncKbdShift();
    if (TOOLS[mod]) { if (mod === 'tuner') drawTuner(W, H); else drawCapture(W, H); return; }
    const M = MODS[mod], e = playing && task && !task.done ? cur() : null, showE = e || (task && task.done ? task.els[task.els.length - 1] : null);
    if (mod === 'kbd') { const kr = kbdRange(), sb = staffBand('kbd'), oy = sb ? H * staffBandH('kbd', H) : 0, Hk = sb ? H * (1 - staffBandH('kbd', H)) : H; const tg = []; let rhMidi = null, lhMidi = null; if (e && !(task.kind === 'groove')) { if (e.info.kind === 'chord') { if (e.reveal || e.failed) e.info.pcs.forEach(x => tg.push(60 + x)); } else if (e.info.kind === 'hands-together') { if (e.reveal || e.failed) { tg.push(e.info.ex.rh.midi, e.info.ex.lh.midi); rhMidi = e.info.ex.rh.midi; lhMidi = e.info.ex.lh.midi; } } else if (e.reveal || e.failed) tg.push(e.info.midi); } if (task && task.kind === 'groove' && !task.done) task.els.forEach(x => { if (x.info.midi && (x.reveal || x.failed)) tg.push(x.info.midi); }); kbdTargetDbg = tg; const good = performance.now() - flashGood < 300 && task ? task.els.slice(0, task.idx).map(x => x.info.midi).filter(x => x) : []; const kOpts = { target: tg, good: good, names: DB.prefs.names, rhMidi: rhMidi, lhMidi: lhMidi, letters: kbdTyping ? KBD_LETTERS : null };
      const css = cv.getBoundingClientRect().width || W, pxCss = W / css, rowCss = W * 0.96 / pxCss, zn = Math.min(8, Math.floor(rowCss / 44));
      if (rowCss / 8 < 40) { // the two rows' 8-white right-hand row would fall under item D2's 40px floor
        const z = kbdZoom = kbdWindow(zn, tg), x0 = W * 0.02, labelH = Math.max(Hk * 0.07, fpx(0) * 1.25), more = labelH - Hk * 0.07, y0 = oy + Hk * 0.18 - more;
        g.fillStyle = '#93a0bd'; font(labelH * 0.55, 600); g.textAlign = 'left'; g.fillText(nname(z.lo, true) + '–' + nname(z.hi, true), x0, y0 + labelH * 0.72);
        drawKeys(x0, y0 + labelH, W * 0.96, Hk * 0.7 + more - labelH, z.lo, z.hi, Object.assign({}, kOpts, { row: 0 }));
      } else if (kr[0] === 48) {
        // item B2 (Wave kbd): once the octave below is unlocked (level 8+, or
        // a custom captured melody below middle C) a single 15-white-key strip
        // put ~21px between white keys on a 340px-wide phone canvas -- under
        // the 24px WCAG 2.5.8 (2.2 AA) tap-target floor #283 already holds
        // every other control in the app to (see "## On-screen keyboard" in
        // README.md). Two always-drawn, always-labelled rows of at most 8
        // white keys each keep every key at or above that floor by
        // construction, and name which hand's octave each row is -- the
        // layout depends only on kr (kbdRange()), never on task/task.idx, so
        // neither row ever moves mid-phrase. item D2 (Wave kbd): a phone
        // canvas still left the narrowest key just under a 40px floor at
        // W*0.03/W*0.94 -- W*0.02/W*0.96 clears it (340*0.96/8 = 40.8px).
        const x0 = W * 0.02, rowW = W * 0.96, labelH = Math.max(Hk * 0.07, fpx(0) * 1.25), gap = Hk * 0.02, more = 2 * (labelH - Hk * 0.07), rowH = (Hk * 0.7 + more - 2 * labelH - gap) / 2; // a label row is tall enough for its 11 CSS px words; what that adds (`more`) comes from the empty space above, never from the keys (24 CSS px tall at least)
        const label = (text, ly) => { g.fillStyle = '#93a0bd'; font(labelH * 0.55, 600); g.textAlign = 'left'; g.fillText(text, x0, ly + labelH * 0.72); };
        const y0 = oy + Hk * 0.18 - more, y1 = y0 + labelH, y2 = y1 + rowH + gap, y3 = y2 + labelH;
        label('Left hand · ' + nname(48, true) + '–' + nname(59, true), y0);
        drawKeys(x0, y1, rowW, rowH, 48, 59, Object.assign({}, kOpts, { row: 0, hand: 'lh' }));
        label('Right hand · ' + nname(60, true) + ' · middle C – ' + nname(72, true), y2);
        drawKeys(x0, y3, rowW, rowH, 60, 72, Object.assign({}, kOpts, { row: 1, hand: 'rh' }));
      } else drawKeys(W * 0.02, oy + Hk * 0.18, W * 0.96, Hk * 0.7, kr[0], kr[1], kOpts);
      drawKbdOverview(W * 0.02, oy + Hk * 0.905, W * 0.96, Hk * 0.07, kbdZoom ? kbdZoom.lo : kr[0], kbdZoom ? kbdZoom.hi : kr[1]);
      syncKbdShift();
      if (e && e.info.kind === 'chord') { g.fillStyle = '#e9edf6'; font(Hk * 0.11); g.textAlign = 'center'; g.fillText(e.info.sym, W / 2, oy + Hk * 0.13); } if (document.activeElement === cv) { const fi = kbdFocusInfo(); if (fi) { g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.strokeRect(fi.x + 2, fi.y + 2, fi.w - 4, fi.h - 4); } } }
    else if (M.tuning) { if (staffBand(mod)) { g.save(); g.translate(0, H * 0.42); drawFret(M, e, W, H * 0.58); g.restore(); } else drawFret(M, e, W, H); } else if (mod === 'voice') { if (staffBand(mod)) { g.save(); g.translate(0, H * 0.42); drawVoice(e, W, H * 0.58); g.restore(); } else drawVoice(e, W, H); } else if (M.staff) drawStaff(M, e, W, H); else if (mod === 'harp') drawHarp(e, W, H);
    else if (mod === 'mallet-percussion') { const rec = instrumentById['mallet-percussion'], tg = e && e.info.kind === 'note' && (e.reveal || e.failed) ? [e.info.midi] : []; const mOpts = { target: tg, good: [], names: DB.prefs.names }; if (staffBand(mod)) { g.save(); g.translate(0, H * 0.42); drawBars(W * 0.03, H * 0.58 * 0.1, W * 0.94, H * 0.58 * 0.8, rec.range, mOpts); g.restore(); } else drawBars(W * 0.03, H * 0.18, W * 0.94, H * 0.7, rec.range, mOpts); }
    else if (M.kit) drawKit(W, H);
    else if (mod === 'ear') drawEar(W, H); else if (mod === 'rhy') { if (task && task.kind === 'bar2') drawBar2(W, H); else drawBar(W, H); }
    if (NOTATE_MOD_IDS.indexOf(mod) >= 0) drawNotation(e, W, H); else lastStaff = null;
    if (task && task.kind === 'groove' && groove) drawGrooveCue(W, H);
    if (!reducedMotion && performance.now() - flashBad < 220) { g.strokeStyle = '#ff6b5e'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8); g.fillStyle = '#ff6b5e'; font(H * 0.06, 700); g.textAlign = 'left'; g.fillText('✗', 14, H * 0.09); } else if (!reducedMotion && performance.now() - flashGood < 220) { g.strokeStyle = '#5be08a'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8); g.fillStyle = '#5be08a'; font(H * 0.06, 700); g.textAlign = 'left'; g.fillText('✓', 14, H * 0.09); }
    if (!playing && !(rangeTest && mod === 'voice')) { g.fillStyle = '#93a0bd'; font(H * 0.08); g.textAlign = 'right'; g.fillText(sess ? t('stage.paused') : t(instrumentChosen ? 'stage.pressStart' : 'stage.pickFirst'), W * 0.97, H * 0.1); }
    else { const cue = stageCue(); if (cue) { g.fillStyle = accent(); font(H * 0.08); g.textAlign = 'right'; g.fillText(cue, W * 0.97, H * 0.1); } }
  }

  // ---------- tools: tuner and melody capture ----------
  let tunerKind = 'gtr', tunerPicked = false, tuned = {}, tunerState = null, tunerLock = null, cap = { on: false, notes: [], curM: -1, curN: 0, t0: 0, start: 0 }, customOn = false, chunk = 0;
  // dt is seconds (see the tuner's setInterval poll below), stepTuner wants ms.
  function toolPitch(fr, dt) {
    heard = fr;
    if (mod === 'tuner') {
      if (deafWindow.isDeaf()) return; // F5: never let the tap-a-row reference tone re-tune itself
      const tg = TUNINGS[tunerKind][1];
      tunerState = stepTuner(tunerState, fr.freq ? fr : null, dt * 1000, { targets: tg, lockedIdx: tunerLock, confirmMs: 600, toleranceCents: 5, holdWindowMs: 1500 });
      if (tunerState.phase === 'holding') { if (tg.length) { if (tunerState.selIdx !== null) tuned[tunerKind + tunerState.selIdx] = true; } else tuned[tunerKind] = true; }
      return;
    }
    if (mod === 'capture' && cap.on) {
      const t = now(), m = fr.freq ? Math.round(fr.midi) : -1;
      if (m === cap.curM) cap.curN++; else { if (cap.curM >= 0 && cap.curN >= 2 && cap.notes.length < 300) cap.notes.push({ m: cap.curM, t: cap.t0 - cap.start, d: t - cap.t0 }); cap.curM = m; cap.curN = 1; cap.t0 = t; }
      capCount();
    }
  }
  // The 'N notes.' label beside the Practise-on menu, kept live while listening (counts the note being held).
  function capCount() { const l = $('capTo') && $('capTo').parentElement; if (l && l.firstChild) l.firstChild.textContent = (cap.notes.length + (cap.on && cap.curM >= 0 && cap.curN >= 2 ? 1 : 0)) + ' notes. Practice on '; }
  function capStop() { if (cap.on && cap.curM >= 0 && cap.curN >= 2) cap.notes.push({ m: cap.curM, t: cap.t0 - cap.start, d: now() - cap.t0 }); cap.on = false; cap.curM = -1; const merged = []; cap.notes.forEach(n => { const l = merged[merged.length - 1]; if (l && l.m === n.m && n.t - (l.t + l.d) < 0.12) l.d = n.t + n.d - l.t; else if (n.d >= 0.09) merged.push(n); }); cap.notes = merged; renderOpts(); }
  // A tap on the row's name area toggles LOCK to that string (tap again to
  // unlock); a tap on the separate note-icon target plays the reference
  // tone -- kept apart so the mic hearing that tone back can never re-lock
  // or re-tune the reading it is itself about to hear (see deafWindow above).
  function drawTuner(W, H) {
    const tg = TUNINGS[tunerKind][1], n = tg.length, st = tunerState || {}; rowRects = []; playRects = [];
    const activeIdx = tunerLock !== null ? tunerLock : st.selIdx;
    if (n) tg.forEach((m, i) => { const y = H * 0.1 + i * (H * 0.8 / n), h = H * 0.8 / n - 8, ok = tuned[tunerKind + i], sel = i === activeIdx && st.phase && st.phase !== 'idle'; const playW = Math.min(Math.max(W * 0.05, 22 * cssK()), h); const rowW = W * 0.38 - playW - 10; rr(W * 0.05, y, W * 0.38, h, 8); g.fillStyle = ok ? '#5be08a' : sel ? '#2a3350' : '#121726'; g.fill(); g.fillStyle = ok ? '#04130a' : '#e9edf6'; const rfs = Math.min(H * 0.08, H * 0.34 / n), lock = tunerLock === i ? '   LOCKED' : '', rmax = W * 0.05 + rowW - W * 0.07 - 4; font(rfs); g.textAlign = 'left';
      // The row's words never shrink under the text floor to fit: a narrow row says less instead ("in tune" becomes a tick, then "String" goes), and only a row too narrow even for that is scaled down.
      const tries = ['String ' + (n - i) + '   ' + nname(m, true) + (ok ? '   in tune' : '') + lock, 'String ' + (n - i) + '   ' + nname(m, true) + (ok ? '   \u2713' : '') + lock, (n - i) + '  ' + nname(m, true) + (ok ? '  \u2713' : '') + lock.replace('   ', '  ')];
      let rowTxt = null; for (const x of tries) { for (const px of [fpx(rfs), fpx(0)]) { setFont(px); if (g.measureText(x).width <= rmax) { rowTxt = x; break; } } if (rowTxt) break; } // each wording at the row's own size, then at the floor, before saying less
      if (!rowTxt) { rowTxt = tries[2]; setFont(Math.floor(fpx(0) * rmax / g.measureText(rowTxt).width)); } g.fillText(rowTxt, W * 0.07, y + h * 0.62); g.fillStyle = '#93a0bd44'; rr(W * 0.05 + rowW + 8, y + 2, playW, h - 4, 6); g.fill(); g.fillStyle = '#e9edf6'; g.textAlign = 'center'; font(Math.min(H * 0.06, H * 0.28 / n)); g.fillText('♪', W * 0.05 + rowW + 8 + playW / 2, y + h * 0.6); rowRects.push({ x: W * 0.05, y: y, w: rowW, h: h, m: m, idx: i }); playRects.push({ x: W * 0.05 + rowW + 8, y: y + 2, w: playW, h: h - 4, m: m }); });
    if (!st.phase || st.phase === 'idle' || st.midi === null || !micReady) { gauge(W * 0.45, H * 0.62, W * 0.5, null, !micReady ? 'press Connect microphone' : tunerLock !== null && n ? 'locked: play ' + nname(tg[tunerLock], true) : 'play one string'); return; }
    const target = st.targetMidi, c = st.cents, offScale = Math.abs(c) > 50;
    const label = (Math.abs(c) <= 5 ? 'in tune' : Math.round(Math.abs(c)) + ' cents ' + (c > 0 ? 'sharp, loosen it' : 'flat, tighten it')) + (offScale ? ' (off scale)' : '');
    // Age (ms since the last confident reading) fades the readout instead of
    // blanking it outright -- a dropped poll used to wipe the whole tuner.
    g.globalAlpha = clamp(1 - (st.ageMs || 0) / 1500, 0.25, 1);
    g.fillStyle = '#e9edf6'; font(H * 0.3); g.textAlign = 'center'; g.fillText(nname(target), W * 0.7, H * 0.45);
    gauge(W * 0.45, H * 0.62, W * 0.5, clamp(c, -50, 50), label, offScale);
    const progress = clamp((st.holdMs || 0) / 600, 0, 1), barY = H * 0.85, barW = W * 0.5;
    g.fillStyle = '#05070c'; rr(W * 0.45, barY, barW, 10, 5); g.fill();
    g.fillStyle = st.phase === 'holding' ? '#5be08a' : '#7c8db5'; if (progress > 0) { rr(W * 0.45, barY, Math.max(10, barW * progress), 10, 5); g.fill(); }
    g.fillStyle = '#93a0bd'; font(Math.max(11 * cssK(), H * 0.03), 600); g.textAlign = 'left'; g.fillText(st.phase === 'holding' ? 'tuned, holding' : Math.round(progress * 100) + '% to confirm', W * 0.45, barY + 10 + H * 0.035);
    g.globalAlpha = 1;
  }
  function drawCapture(W, H) {
    const ns = cap.notes; g.fillStyle = '#93a0bd'; font(H * 0.06, 600); g.textAlign = 'left';
    if (!ns.length && !cap.on) { g.fillText('Press Listen, then play or sing a tune, one note at a time.', W * 0.05, H * 0.5, W * 0.9); return; }
    let lo = 127, hi = 0; ns.forEach(x => { lo = Math.min(lo, x.m); hi = Math.max(hi, x.m); }); if (!ns.length) { lo = 55; hi = 72; } lo -= 2; hi += 2; const T = Math.max(6, ns.length ? ns[ns.length - 1].t + ns[ns.length - 1].d : 0, cap.on ? now() - cap.start : 0), X = t => W * 0.08 + (W * 0.9) * t / T, Y = m => H * 0.9 - (H * 0.78) * (m - lo) / (hi - lo);
    for (let m = lo; m <= hi; m++) if (pc(m) === 0) { g.strokeStyle = '#252d47'; g.beginPath(); g.moveTo(W * 0.08, Y(m)); g.lineTo(W * 0.98, Y(m)); g.stroke(); g.fillText(nname(m, true), W * 0.01, Y(m) + 6); }
    ns.forEach(x => { rr(X(x.t), Y(x.m) - H * 0.02, Math.max(6, X(x.t + x.d) - X(x.t)), H * 0.04, 4); g.fillStyle = '#35c9c0'; g.fill(); if (DB.prefs.names && ns.length < 60) { g.fillStyle = '#e9edf6'; font(H * 0.04, 600); g.fillText(nname(x.m), X(x.t), Y(x.m) - H * 0.03); } });
    if (cap.on) { g.strokeStyle = '#ff6b5e'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(now() - cap.start), H * 0.08); g.lineTo(X(now() - cap.start), H * 0.94); g.stroke(); if (heard && heard.freq) { g.fillStyle = '#e9edf6'; g.beginPath(); g.arc(X(now() - cap.start), Y(clamp(heard.midi, lo, hi)), 6, 0, 7); g.fill(); } }
  }
  function buildTask() {
    if (grooveOn && groovable(mod)) return buildGrooveTask();
    if (customOn && DB.custom && DB.custom.length) {
      const ids = DB.custom.map(m => customItem(mod, m, DB.prefs)).filter(x => x), n = ids.length; if (n) { if (chunk * 4 >= n) { chunk = 0; coach('That was the whole tune. Back to the top.'); } const part = ids.slice(chunk * 4, chunk * 4 + 4), t = { kind: 'seq', els: [], idx: 0, warm: true, custom: true, limit: 10, ref: 'target', blind: false, t0: now(), done: false };
        part.forEach(id => { S.tick++; it(id, modelNow).seen = S.tick; t.els.push({ id: id, info: inf(id), failed: false, t0: 0, rt: 0, reveal: true }); }); t.onDone = () => { if (!t.els.some(e => e.failed)) chunk++; else say('Same four notes again until they are clean.', ''); }; return t; }
    }
    const lt = buildLevelTask(); if (sess && sess.winId) { lt.win = sess.winId; sess.winId = null; } return lt;
  }

  // ---------- sessions, pauses and breaks ----------
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  const dayKey = d => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  function todayMinutes() { const t = today(); let m = 0; DB.sessions.forEach(x => { if (x.d === t) m += x.min; }); return m + (sess ? sess.active / 60 : 0); }
  function practisedDays(span) { const days = {}; DB.sessions.forEach(x => { days[x.d] = 1; }); if (sess) days[today()] = 1; let n = 0; const d = new Date(); for (let i = 0; i < span; i++) { if (days[dayKey(d)]) n++; d.setDate(d.getDate() - 1); } return n; } // a missed day lowers the count, it never resets it
  const tiredPattern = () => { const l = DB.sessions.slice(-3); return l.length === 3 && l.every(x => x.min >= 20 && x.a2 < x.a1 - 0.1); };
  // pathwayLineShown: has this page load already shown the keyboard pathway's
  // "Welcome back" line? Set once startSession() shows it, so a learner who
  // pauses/resumes or ends and restarts a session mid-visit is not told the
  // same "next step" line over and over -- see the returning-learner test.
  let pathwayLineShown = false;
  // Start before any instrument was chosen: open the sheet and put focus on its first button instead of starting (or closing it).
  function askInstrumentFirst() { if (instrumentChosen) return false; setInstrumentSheetOpen(true); const b = document.querySelector('#picker button'); if (b) b.focus(); return true; }
  // F2: before the first session on a string instrument, offer to tune first. "Tune first" opens the
  // tuner on this instrument's own strings; either answer is remembered, and practising it once ends the offer.
  // F4 first-run input proof: the first instrument pick on a profile with no practice logged asks for any note
  // (#inputProof) and names the first clean one heard, from the mic (proofFrame, fed by onPitch before any task) or a
  // MIDI note-on; a mic that delivers silence gets input-diagnosis.js's own line. "Just look around" turns on
  // `exploring` for this page load: drills run, but credit(), logEvent() and logSession() record nothing.
  let proofFrames = [], proofSince = null, proofLast = null, proofHeardMidi = null, proofDone = false, exploring = false;
  function proofFits() { const M = MODS[mod]; return !!M && !M.kit && (M.input === 'pluck' || M.input === 'sustain' || mod === 'kbd'); }
  function refreshInputProof() {
    $('inputProof').hidden = !(instrumentChosen && !sess && !proofDone && !exploring && proofFits() && !DB.sessions.length);
    $('inputProofConnect').hidden = proofHeardMidi !== null || (mod === 'kbd' ? midiOn : micReady);
  }
  function proofHeard(m) { if ($('inputProof').hidden || proofHeardMidi !== null) return; proofHeardMidi = m; $('inputProofSay').textContent = t('side.proofHeard', { note: nname(m, true) }); refreshInputProof(); }
  function proofFrame(fr) {
    if ($('inputProof').hidden || proofHeardMidi !== null) return;
    const tNow = now(); proofFrames.push({ rms: fr.rms, clarity: fr.clarity, midi: fr.midi, t: tNow });
    while (proofFrames.length && proofFrames[0].t < tNow - DIAG_WINDOW_SEC - 0.5) proofFrames.shift();
    const m = heardNote(proofFrames, { gate: gates.note }); if (m !== null) { proofHeard(m); return; }
    if (proofSince === null) proofSince = tNow;
    const step = stepDiagnosis(diagnoseInput(proofFrames, { gates: { pitch: gates.note } }), proofLast, { sinceSec: tNow - proofSince }); proofLast = step.last;
    if (step.say) $('inputProofSay').textContent = step.say; else if (step.clear) $('inputProofSay').textContent = '';
  }
  $('inputProofConnect').addEventListener('click', () => $('ioBtn').click());
  $('inputProofLook').addEventListener('click', () => { exploring = true; proofDone = true; $('exploreBanner').hidden = false; refreshInputProof(); });
  $('exploreStop').addEventListener('click', () => { exploring = false; $('exploreBanner').hidden = true; });
  function refreshTuneFirst() { const tg = TUNINGS[mod]; $('tuneFirst').hidden = !(instrumentChosen && !sess && mod !== 'chrom' && tg && tg[1].length && !tuneAsked.includes(mod) && !DB.sessions.some(r => r && r.mod === mod)); }
  function noteTuneAsked(m) { if (!tuneAsked.includes(m)) tuneAsked.push(m); try { localStorage.setItem(TUNE_ASKED_KEY, JSON.stringify(tuneAsked)); } catch (e) {} $('tuneFirst').hidden = true; }
  $('tuneFirstGo').addEventListener('click', () => { const m = mod; noteTuneAsked(m); tunerKind = m; setMod('tuner'); });
  $('tuneFirstSkip').addEventListener('click', () => noteTuneAsked(mod));
  // F6: each clean drill note on a string instrument keeps how far it sat off
  // its semitone; once the median of the last eight is past 20 cents the
  // strings have drifted, not the player, so the rail offers the tuner, once a session.
  let driftCents = [], driftAsked = false;
  function noteTuning(c) { const tg = TUNINGS[mod]; if (!sess || driftAsked || !tg || !tg[1].length) return; driftCents.push(c); const d = tuneDrift(driftCents); if (!d) return; driftAsked = true; $('tuneDriftText').textContent = t(d.flat ? 'side.tuneDriftFlat' : 'side.tuneDriftSharp', { n: d.cents }); $('tuneDrift').hidden = false; }
  $('tuneDriftGo').addEventListener('click', () => { const m = mod; $('tuneDrift').hidden = true; tunerKind = m; setMod('tuner'); });
  $('tuneDriftSkip').addEventListener('click', () => { $('tuneDrift').hidden = true; });
  function startSession() {
    if (!MODS[mod]) return; // a tool (Tuner, Capture a melody) has no levels and no session: its Start button is hidden, and a press that reaches here anyway does nothing
    if (askInstrumentFirst()) return;
    $('tuneFirst').hidden = true; $('tuneDrift').hidden = true; driftCents = []; driftAsked = false; $('inputProof').hidden = true; $('kitAsk').hidden = true; $('kitNew').hidden = true;
    document.body.classList.add('practising'); refreshModelClock(); ensureAudio(); sess = newSession(); kitRep = null; recent = []; streak = 0; errCount = 0; task = null; lastItem = null; lastInputAt = now(); chunk = 0; say('');
    // Session length E7c: the learner's own choice (DB.prefs.sessionMinutes,
    // 0 meaning no limit) sets today's target before the tired check below,
    // so tiredPattern()'s 15-minute cap only tightens it, never loosens it.
    sess.target = DB.prefs.sessionMinutes || 0;
    let msg = customOn ? t('coach.capturedMelody', { count: DB.custom.length }) : lvNum(S.level) + ': ' + lvName(D().name) + '.'; if (tiredPattern()) { sess.target = sess.target ? Math.min(sess.target, 15) : 15; msg = t('coach.tiredCap', { minutes: sess.target }) + msg; } else if (todayMinutes() >= 45) msg = t('coach.longDay', { minutes: Math.round(todayMinutes()) }) + msg;
    if (S.judged > 5 && !customOn) { sess.warm = 4; msg += t('coach.warmUpTail'); }
    if (exploring) msg = t('coach.exploring') + msg;
    // A returning keyboard learner (a prior kbd session logged on an earlier
    // day) is told, once per page load, which keyboard-path step comes next
    // (src/core/pathway.js's pathwayState) -- t('coach.welcomePath') plus
    // the existing t('review.unreviewed') key.
    if (mod === 'kbd' && !pathwayLineShown && DB.sessions.some(r => r && r.mod === 'kbd' && r.d < today())) {
      const ps = pathwayState({ events: DB.events, sessions: DB.sessions, midiProof: midiPortInputs.some(i => midiHeard.has(i)), level: S.level, now: modelNow });
      const outcome = kbdPathwayOutcomes().find(o => o.value.step === ps.step);
      if (outcome) msg = t('coach.welcomePath', { text: outcome.value.text }) + (outcomeReviewed(outcome.id) ? '' : ' ' + t('review.unreviewed')) + ' ' + msg;
      pathwayLineShown = true;
    }
    // Plan this sitting (review what's due, the weakest active skill, apply it, check it,
    // and, on keyboard, a suggested starter song) -- pure, so it only needs today's active
    // ids/items/events/sessions, not anything DOM/task-shaped.
    sessionPlan = planSession({ instrumentId: mod, level: S.level, activeIds: activeItems(mod, S.level), items: S.item, now: modelNow, due: due, sessions: DB.sessions, today: today(), songReviews: dueSongReviews(), songFor: mod === 'kbd' ? (lvl => { const e = songFor(lvl); if (!e) return null; const s = starterSongs.find(x => x.id === e.songId); return { songId: e.songId, title: s ? s.title : e.songId }; }) : undefined });
    planProgress = { review: 0, weak: 0, apply: 0, check: 0 };
    // `seen`: has this learner any item record at this level yet? A fresh
    // profile's empty plan is a first sitting, not a day off (curriculum.js).
    if (!customOn) msg += ' ' + describePlan(sessionPlan, id => inf(id).short, { seen: activeItems(mod, S.level).some(id => !!S.item[id]), t });
    const why = describeWhy(sessionPlan, id => inf(id).short); if (why && !customOn) msg += ' ' + why;
    // The song block's own unreviewed label, matching the same test the
    // hand-off button's own note uses (renderOpts) -- the suggestion is teaching content no player has checked,
    // so it is never claimed reviewed just because it appears in the plan.
    if (!customOn && mod === 'kbd' && sessionPlan.some(b => b.kind === 'song')) { const entry = songFor(S.level); if (entry && !isReviewCurrent(itemReview(entry.id, contentRev(entry)))) { const s = starterSongs.find(x => x.id === entry.songId); msg += ' ' + (s ? s.title : entry.songId) + ': ' + t('review.unreviewed'); } }
    // Start is a choice of the instrument on screen: shut the sheet and own the label, so the exercise is on screen.
    pickerAsSheet = true; setInstrumentSheetOpen(false); updateNavInstrumentLabel();
    diagInputFrames = []; diagLastState = null; diagSince = null; diagShown = null; // a new sitting starts the mic diagnosis afresh
    playing = true; paused = false; $('playBtn').textContent = t('stage.pause'); $('endBtn').hidden = false; coach(msg); showAll(); wakeLock.acquire();
  }
  // logSession(): a panel (e.g. a song lesson) logs its own practice as a
  // DB.sessions row the same way endSession() below logs a built-in drill's
  // -- a1/a2 both get the panel's own single accuracy number (a panel has
  // no separate "first 30" vs "last 30" split to report), from/to both get
  // that instrument's CURRENT level (a song lesson does not move S.level),
  // and breaks is always 0 (no break tracking runs while a panel is open).
  // `source`/`songId` ride along for a reader that wants to tell a song
  // session from a drill session apart.
  function logSession(rec) {
    if (exploring) return;
    const modState = DB.mods[rec.mod], level = modState ? modState.level : 1, acc = num(rec.acc, 0, 0, 1);
    DB.sessions.push({ d: today(), mod: rec.mod, min: Math.round(num(rec.minutes, 0, 0, 600) * 10) / 10, acc: acc, a1: acc, a2: acc, from: level, to: level, breaks: 0, source: rec.source || 'song', songId: rec.songId || null });
    DB.sessions = DB.sessions.slice(-60); save();
  }
  // logEvent(ev): the one versioned learning-event record (plan 6.4,
  // src/core/learning-events.js) for a single judged attempt -- a built-in
  // drill's finishTask() and a song panel's judged step (see
  // src/ui/songs.js's `api.logEvent` call) both push through here. A row
  // that fails validateEvent() is dropped, not thrown, same as a bad
  // DB.sessions row -- a caller bug must never crash a practice session.
  function logEvent(ev) {
    if (exploring) return;
    const check = validateEvent(ev); if (!check.ok) { recordError('logEvent', new Error('dropped invalid event -- ' + check.errors.join('; '))); return; }
    DB.events.push(ev); DB.events = boundEvents(DB.events, { skillMap: KBD_SONG_SKILL_MAP, skillMapInstrument: 'kbd' }); save();
  }
  // `wonOn`: the id of the F7 "end on a win" item, when the session ends right after playing it cleanly.
  function endSession(wonOn) {
    kitRep = null; if (!sess) return; document.body.classList.remove('practising'); showUpdateIfIdle(); toneSrcs.forEach(s => { try { s.stop(); } catch (e) {} }); const min = sess.active / 60; let line = 'Session ended. Too short to log.';
    if (sess.judged >= 8) { DB.sessions.push({ d: today(), mod: mod, min: Math.round(min * 10) / 10, acc: sess.ok / sess.judged, a1: mean(sess.first), a2: mean(sess.last), from: sess.from, to: S.level, breaks: sess.breaks }); DB.sessions = DB.sessions.slice(-60);
      let up = null, low = null, lowR = 1; Object.keys(S.item).forEach(id => { const cur = S.item[id], r1 = retrievability(cur, modelNow), r0 = retrievability(sess.m0[id] || cur, modelNow), g0 = r1 - r0; if (up === null || g0 > up.g) up = { id: id, g: g0 }; if (cur.reps >= 3 && (low === null || r1 < lowR)) { low = id; lowR = r1; } });
      line = 'Session done: ' + Math.round(min * 10) / 10 + ' min, ' + Math.round(100 * sess.ok / sess.judged) + '% right, best run ' + sess.bestStreak + ' right in a row, level ' + sess.from + ' to ' + S.level + '.' + (up && up.g > 0.05 ? ' Most improved: ' + inf(up.id).short + '.' : '') + (low ? ' Next time starts with extra ' + inf(low).short + '.' : ''); }
    if (typeof wonOn === 'string') line = t('coach.endedOnWin', { name: inf(wonOn).short }) + ' ' + line;
    if (exploring) line = t('coach.exploreEnded');
    if (sess.judged >= 8 && Date.now() - lastBackupAt > 7 * 86400000) showBackupNudge(t('side.backupNudge'));
    if (sess.judged >= 8) askToKeep();
    sess = null; playing = false; paused = false; task = null; bar = null; breakTrap.deactivate(); $('breakCard').hidden = true; $('playBtn').textContent = t('stage.start'); $('endBtn').hidden = true; $('choices').hidden = true; $('prompt').textContent = ''; $('hint').textContent = ''; say(''); $('timeFill').style.width = '0%'; $('showMeBtn').hidden = true; $('howPeekHost').hidden = true; coach(line); save(); showAll(); wakeLock.release(); refreshKitAsk();
  }
  const BREAKS = {
    user: ['Paused', 'Take your time. A pause of 90 seconds or more counts as a break and resets your energy.', 0], away: ['You stepped away', 'Nothing came in for a while, so I paused. The exercise you left does not count against you.', 0], hidden: ['Paused', 'The page was hidden, so I stopped the clock. Nothing was counted while you were gone.', 0],
    error: ['Paused to recover', 'Something went wrong inside the trainer. It repaired its state and your progress is safe.', 0], tired: ['Break time: 2 minutes', '', 120], long: ['Break time: 5 minutes', '25 minutes without a break. Stand up, shake out your hands, get water. Practice past this point mostly rehearses mistakes.', 300], target: ['That is today\'s practice', 'Short and fresh beats long and tired. End here, or take a break and do one more block.', 300],
    endwin: ['', '', 0]
  };
  // F7: end on a win. At a tired or error break, or on End right after a miss, offer one item the
  // learner already knows well (srs.js mastered()); playing it ends the session, so it never adds more than that one.
  function winCandidate() {
    try {
      if (!sess || customOn || grooveOn) return null;
      const d = D(), M = MODS[mod], k = d.task || 'one';
      if (!M || M.input === 'answer' || M.kit || ['one', 'chord', 'seq', 'mix'].indexOf(k) < 0) return null;
      return mastered(S.item, poolFor(d), modelNow);
    } catch (e) { return null; }
  }
  function endOrWin() { if (sess && !paused && sess.lastMiss && winCandidate()) takeBreak('endwin'); else endSession(); }
  const breakTrap = createFocusTrap({ container: $('breakCard'), onEscape: () => resume() });
  function takeBreak(kind, mins) {
    if (!sess || paused) return; const b = BREAKS[kind]; playing = false; paused = true; pauseInfo = { at: Date.now(), secs: b[2] }; let why = b[1];
    if (kind === 'tired') why = 'Your accuracy slid from ' + Math.round(100 * sess.best30) + '% at your best today to ' + Math.round(100 * mean(sess.w30)) + '%' + (sess.bestRt && sess.rts.length >= 10 && median(sess.rts) > sess.bestRt * 1.3 ? ', and you are getting slower to answer' : '') + '. That pattern is fatigue, not lack of skill. Two minutes away fixes more than two more minutes of pushing.';
    if (kind === 'error') { const last = getErrors().slice(-1)[0]; if (last) why += ' Last error: ' + last.message; }
    // Session length E7c: the title names the real minute count the learner
    // chose (sess.target, captured by the caller above before it is zeroed)
    // instead of BREAKS.target's generic fallback string.
    let title = b[0]; if (kind === 'target' && mins) title = 'That is today\'s ' + mins + ' minutes';
    if (kind === 'endwin') { title = t('break.endWinTitle'); why = t('break.endWinWhy'); }
    const winId = (kind === 'tired' || kind === 'error' || kind === 'endwin') ? winCandidate() : null;
    $('winBtn').hidden = !winId; if (winId) $('winBtn').textContent = t('break.win', { name: inf(winId).short });
    $('breakTitle').textContent = title; $('breakWhy').textContent = why; $('breakClock').hidden = !b[2]; $('snoozeBtn').hidden = !(kind === 'tired' || kind === 'long'); $('breakCard').hidden = false; $('playBtn').textContent = t('stage.resume'); task = null; bar = null; save(); showAll(); breakTrap.activate($('playBtn'));
  }
  function tickBreak() { if (!pauseInfo || !pauseInfo.secs) return; const left = Math.max(0, pauseInfo.secs - (Date.now() - pauseInfo.at) / 1000); $('breakClock').textContent = left > 0 ? Math.floor(left / 60) + ':' + ('0' + Math.floor(left % 60)).slice(-2) : 'Ready when you are'; }
  function resume() {
    const gone = pauseInfo ? (Date.now() - pauseInfo.at) / 1000 : 0; paused = false; playing = true; breakTrap.deactivate(); $('breakCard').hidden = true; $('playBtn').textContent = t('stage.pause'); ensureAudio(); task = null; lastInputAt = now();
    if (gone >= 90) { sess.breaks++; sess.sinceBreak = 0; sess.w30 = []; sess.best30 = 0; sess.rts = []; sess.bestRt = null; sess.tiredFor = 0; sess.failRun = 0; sess.warm = 3; coach('Welcome back after ' + (Math.round(gone / 6) / 10) + ' minutes. That counts as a real break, so your energy is reset. Three easy ones to warm back up.'); } else coach('Resuming level ' + S.level + '.');
    if (MODS[mod] && (MODS[mod].input === 'pluck' || MODS[mod].input === 'sustain') && !micReady && micHideReleased) coach($('coach').textContent + ' Your microphone was released while the page was hidden. Press Connect microphone to let me hear you again.'); // README: hiding the tab releases the mic; coming back does not reopen it
    pauseInfo = null; showAll();
  }

  // ---------- panels ----------
  // Theme J1: each instrument re-tints the page with its own brand colour
  // via --accent (below) -- a colour only ever picked to sit on the dark
  // stage as either a button BACKGROUND (with fixed dark text on top, so its
  // own contrast need doesn't depend on page theme) or as plain foreground
  // TEXT on the page ground (which does: the same colour that reads on a
  // near-black ground can fail 4.5:1 on the light palette's near-white one).
  // --accent-ink is the second reading of that same brand colour for the
  // text case only -- darkened (WCAG relative-luminance contrast, same
  // formula as tests/unit/theme-contrast.test.mjs) only when needed, so
  // --accent itself stays the raw brand colour everywhere buttons/fills use
  // it as a background. See src/styles.css for which selectors read which.
  function themeIsLight() { return DB.prefs.theme === 'light' || (DB.prefs.theme !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches); }
  function accentInkFor(hex) { if (!themeIsLight()) return hex; const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255, lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }, lum = (rr, gg, bb) => 0.2126 * lin(rr) + 0.7152 * lin(gg) + 0.0722 * lin(bb), gl = 0.929, l = lum(r, g, b); return (Math.max(l, gl) + 0.05) / (Math.min(l, gl) + 0.05) >= 4.5 ? hex : '#' + [r, g, b].map(c => Math.round(c * 0.45).toString(16).padStart(2, '0')).join(''); }
  // --accent-display is the same brand colour for the 44px wordmark. It is
  // darkened only as far as it takes to reach 4.5:1 (U10; the large-text 3:1
  // left the light wordmark at 3.12), searched in small steps so COACH stays
  // a near match for the Start button instead of dropping to --accent-ink's navy (R10 P1).
  function accentDisplayFor(hex) { if (!themeIsLight()) return hex; const n = parseInt(hex.slice(1), 16), c0 = [(n >> 16) & 255, (n >> 8) & 255, n & 255], lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }, lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b), gl = 0.929; for (let k = 1; k > 0; k -= 0.02) { const c = c0.map(v => Math.round(v * k)); if ((gl + 0.05) / (lum(c) + 0.05) >= 4.5) return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); } return '#000000'; }
  // The three accent properties on <html>; also re-run by the Theme control, since the light theme darkens the ink and a switch must not keep the old one.
  function applyAccent() { const accentRaw = (MODS[mod] || TOOLS[mod]).color === '#e9edf6' ? '#9fb4d8' : (MODS[mod] || TOOLS[mod]).color, st = document.documentElement.style; st.setProperty('--accent', accentRaw); st.setProperty('--accent-ink', accentInkFor(accentRaw)); st.setProperty('--accent-display', accentDisplayFor(accentRaw)); }
  function showAll() {
    const tool = !!TOOLS[mod]; $('prompt').hidden = tool;
    applyAccent();
    $('helpText').innerHTML = ''; const st = document.createElement('strong'); st.textContent = t('settings.thisOne'); $('helpText').appendChild(st); $('helpText').appendChild(document.createTextNode((MODS[mod] || TOOLS[mod]).help));
    $('toolHelp').hidden = !tool; $('toolHelp').textContent = tool ? TOOLS[mod].help.replace(/^[^:]+: /, '').replace(/^p/, 'P') : ''; // a tool's own how-to fills the column its hidden practice cards leave empty (two-column layouts only, styles.css)
    document.querySelectorAll('.side .card, .side .stats, #playBtn, #resetBtn').forEach(el => { el.style.display = tool && !(mod === 'capture' && el.id === 'feedbackCard') ? 'none' : ''; }); $('tapPad').hidden = mod !== 'rhy'; $('timeFill').parentElement.style.visibility = tool || mod === 'rhy' || (MODS[mod] && MODS[mod].kit) ? 'hidden' : 'visible'; // capture's own messages ('Nothing captured yet.') need the feedback card; .hidden still hides it while empty
    if (tool) { $('prompt').textContent = ''; $('hint').textContent = mod === 'tuner' ? 'One open string at a time.' : 'One note at a time.'; $('choices').hidden = true; $('replayBtn').hidden = true; $('showMeBtn').hidden = true; $('howPeekHost').hidden = true; return; }
    const d = D(); $('levelNum').textContent = lvNum(S.level); $('levelName').textContent = lvName(customOn ? 'Your captured melody' : d.name); $('limitOut').textContent = d.task === 'bar' || mod === 'rhy' || MODS[mod].kit ? t('level.limitBeats', { n: d.bpm || 72 }) : t('level.limitSeconds', { n: d.limit || 8 }); $('readyBar').setAttribute('aria-label', t('level.progressAria'));
    const pct = Math.round(S.ready * 100); $('readyFill').style.width = pct + '%'; $('readyFill').style.background = S.ready < 0.25 ? 'var(--bad)' : S.ready < 0.6 ? 'var(--warn)' : 'var(--good)'; $('readyBar').setAttribute('aria-valuenow', pct);
    const e = sess ? 1 - sess.F : 1, ep = Math.round(e * 100); $('energyFill').style.width = ep + '%'; $('energyFill').style.background = e < 0.4 ? 'var(--bad)' : e < 0.65 ? 'var(--warn)' : 'var(--good)'; $('energyBar').setAttribute('aria-valuenow', ep);
    const ds = practisedDays(7), lastS = DB.sessions.filter(x => x.mod === mod).slice(-1)[0];
    // R10 P7: a full green bar read as "done" before a single minute was
    // practised today -- full means the OPPOSITE, so a full bar gets its own
    // word ahead of the minutes, never just the colour, to say so.
    $('sessLine').textContent = (ep === 100 ? t('energy.full') + ' · ' : '') + (sess ? Math.floor(sess.active / 60) + ' min this session, ' + sess.breaks + ' break' + (sess.breaks === 1 ? '' : 's') + ' · ' : '') + Math.round(todayMinutes()) + ' min today' + (ds > 1 ? ' · practiced ' + ds + ' of the last 7 days' : '') + (lastS ? ' · last ' + MODS[mod].name.toLowerCase() + ' session ' + Math.round(100 * lastS.acc) + '%' : '');
    $('sAcc').textContent = recent.length ? Math.round(100 * mean(recent)) + '%' : '0%'; $('sRt').textContent = sess && sess.rts.length ? median(sess.rts).toFixed(1) : '-'; $('statsBlock').hidden = !recent.length;
    const act = activeItems(mod, S.level), weakEntries = []; act.forEach(id => { const o = S.item[id]; if (o && o.reps >= 2) weakEntries.push(Object.assign({}, o, { id: 'i:' + id, label: inf(id).short })); });
    Object.keys(S.trans).forEach(k => { const o = S.trans[k], ab = k.split('>'); if (o.reps >= 2 && act.indexOf(ab[0]) >= 0 && act.indexOf(ab[1]) >= 0) weakEntries.push(Object.assign({}, o, { id: 't:' + k, label: inf(ab[0]).short + ' → ' + inf(ab[1]).short })); });
    const rows = due(weakEntries, modelNow).filter(e => e.r < 0.7);
    const ul = $('weakList'); ul.innerHTML = ''; const li = (a, b, cls) => { const l = document.createElement('li'), s1 = document.createElement('span'), s2 = document.createElement('span'); if (cls) l.className = cls; s1.textContent = a; s2.textContent = b; l.appendChild(s1); l.appendChild(s2); ul.appendChild(l); };
    rows.slice(0, 4).forEach(r => li(r.label, Math.round(r.r * 100) + '%')); let top = null; Object.keys(S.conf).forEach(k => { if (S.conf[k] >= 3 && k.indexOf('>x') < 0 && (!top || S.conf[k] > S.conf[top])) top = k; });
    if (top) { const ab = top.split('>'); li('Mix-up: ' + (validId(mod, ab[0]) ? inf(ab[0]).short : ab[0]) + ' answered as ' + (validId(mod, ab[1]) ? inf(ab[1]).short : ab[1]), S.conf[top] + ' times'); }
    // The card itself, not a placeholder row, is the "nothing weak yet"
    // signal now -- an empty rail box says more than a row reading "nothing
    // weak yet" ever did (band-coach-ui-declutter-plan, U4).
    $('weakCard').hidden = !ul.children.length;
  }
  // "Find my range": a guided low-then-high sing-and-hold through the REAL
  // pitch detector, driven entirely through actions rather than a scatter of
  // small handlers, so the whole flow is the one new function this unit adds
  // (drawVoice above only calls it, on 'tick'). `rangeTest` is the flow's
  // state (null when idle); it has to live outside renderOpts, which rebuilds
  // its DOM box from scratch on every call and remembers nothing itself.
  // Samples are collected once, across both halves of the slide, as
  // `{ midi, ms, stage }` -- how long each held note lasted before the pitch
  // moved to a new one, and which half it was sung in -- and handed to
  // voice-range.js's estimateRange() a single time at the end; its own
  // per-stage IQR trim is what guards against one bad frame, so this code
  // does not try to filter samples itself.
  let rangeTest = null;
  // The coach line a mod shows before Start; Cancel puts it back so a stopped test never leaves its "Sing your..." instruction behind.
  const idleCoachLine = () => t(S.judged ? 'coach.idleBack' : 'coach.idle'); // the level's number and name are the card's own heading, right above this line, so they are not said again here
  function handleRangeTest(action, fr) {
    if (action === 'start') { rangeTest = { stage: 'low', samples: [], curMidi: null, curSince: 0 }; coach('Sing your lowest comfortable note and hold it, then press "Got it -- now the highest".'); return; }
    if (!rangeTest) return;
    if (action === 'tick') { if (!fr || !fr.freq) return; const m = Math.round(fr.midi), t = performance.now(); if (rangeTest.curMidi === null) { rangeTest.curMidi = m; rangeTest.curSince = t; } else if (m !== rangeTest.curMidi) { rangeTest.samples.push({ midi: rangeTest.curMidi, ms: t - rangeTest.curSince, stage: rangeTest.stage }); rangeTest.curMidi = m; rangeTest.curSince = t; } return; }
    if (action === 'flush') { if (rangeTest.curMidi !== null) rangeTest.samples.push({ midi: rangeTest.curMidi, ms: performance.now() - rangeTest.curSince, stage: rangeTest.stage }); rangeTest.curMidi = null; return; }
    if (action === 'next') { handleRangeTest('flush'); rangeTest.stage = 'high'; coach('Now sing your highest comfortable note and hold it, then press "Got it -- done".'); return; }
    if (action === 'cancel') { rangeTest = null; coach(idleCoachLine()); return; }
    if (action === 'finish') { handleRangeTest('flush'); const range = estimateRange(rangeTest.samples); rangeTest = null; if (!range) { coach("I didn't catch a held note either time -- make sure the mic is connected, sing clearly and hold each note for at least half a second, then try again."); return; } const clamped = { low: clamp(range.low, 24, 96), high: clamp(range.high, 24, 96) }; DB.prefs.voiceRange = clamped; DB.prefs.voice = 'mine'; task = null; save(); const t = tonicFromRange(exerciseRangeFor(clamped)), hint = classify(clamped); coach(hint.wording + (t.stretch ? ' That is a little under an octave, so the exercises will stretch a bit past what you just sang.' : ' Exercises are set from your range now.')); return; }
  }
  // F5: the song reviews queued for this instrument in an earlier session,
  // newest first, each carrying a title -- the one Songs saved with it, or the
  // starter song's for a review queued before titles were saved.
  function dueSongReviews() {
    return sanitizeReviewQueue(DB.panels && DB.panels['songs-review'])
      .filter(r => r.instrumentId === mod && r.at < APP_STARTED_AT)
      .map(r => { const s = starterSongs.find(x => x.id === r.songId); return { ...r, title: r.title || (s ? s.title : null) }; })
      .filter(r => r.title);
  }
  // The kit set-up (src/ui/kit-setup.js) inside the "Set up input" sheet. Any change there also
  // answers the first-time "What kind of kit?" question (refreshKitAsk), so it is not asked after.
  function renderKitSetupHost(show) {
    const kitHost = $('kitSetup'); kitHost.hidden = !show;
    if (show) renderKitSetup(kitHost, DB.prefs.kit, prefs => { DB.prefs.kit = prefs; DB.prefs.kitAsked = true; $('kitAsk').hidden = true; save(); refreshKitNew(); if (panels.current() === 'fingerings') { panels.close(); openPanel('fingerings'); } if (panels.current() === 'songs') songsKitChanged(); }, kitLearn);
  }
  // "Set up my kit" (Practice's drum view, and beside the kit picture in a Songs lesson): one tap
  // opens the same set-up, scrolled to and focused on its first choice.
  function openKitSetup() {
    const sheet = $('setupSheet');
    sheet.hidden = false; $('setupBtn').setAttribute('aria-expanded', 'true');
    renderKitSetupHost(true);
    $('kitSetup').scrollIntoView({ block: 'start' });
    const first = $('kitType'); if (first) first.focus({ preventScroll: true });
  }
  // Asked once, the first time drums are chosen; never blocks anything, Skip stores no type.
  function refreshKitAsk() { refreshKitNew(); $('kitAsk').hidden = !(instrumentChosen && !sess && MODS[mod] && MODS[mod].kit && !DB.prefs.kitAsked && !kitNewDevice && currentDest() === 'practice'); } // on Practice only: above Songs it pushed the lesson down. One question at a time: a new MIDI kit's line (kitNew) goes first. Out of the way during a session, back after it until answered
  function answerKitAsk(type) {
    DB.prefs.kitAsked = true;
    if (type) { const kit = { ...(DB.prefs.kit || {}) }; delete kit.type; DB.prefs.kit = sanitizeKitPrefs(type === 'electronic' ? { ...kit, type } : kit); }
    $('kitAsk').hidden = true; save(); renderOpts(); if (!sess) draw();
  }
  // D5: an electronic kit whose pads were never learned is read as a microphone kit until its first hit (isMidiKit). With drums chosen
  // and such a MIDI device connected, one line names it and offers Hit each pad. Shown once per device name: either button answers it
  // (DB.prefs.kitDevicesSeen), and a device with learned pads never gets it.
  let kitNewDevice = null;
  function refreshKitNew() {
    const box = $('kitNew'), seen = DB.prefs.kitDevicesSeen || [], on = instrumentChosen && !sess && MODS[mod] && MODS[mod].kit && (currentDest() === 'practice' || currentDest() === 'songs');
    kitNewDevice = on ? (midiPorts.map(p => deviceKey(p.name)).find(n => n && !kitLearned(DB.prefs.kit, n) && seen.indexOf(n) < 0) || null) : null;
    box.hidden = !kitNewDevice; if (kitNewDevice) $('kitNewText').textContent = t('kit.newDevice', { device: kitNewDevice });
  }
  function answerKitNew(learn) {
    if (!kitNewDevice) return; DB.prefs.kitDevicesSeen = (DB.prefs.kitDevicesSeen || []).filter(n => n !== kitNewDevice).concat(kitNewDevice).slice(-16); save(); refreshKitAsk();
    if (learn) { openKitSetup(); const b = $('kitLearn'); if (b) { b.click(); $('kitLearnStatus').scrollIntoView({ block: 'center' }); const stop = $('kitLearnStop'); if (stop) stop.focus({ preventScroll: true }); } }
  }
  $('kitNewLearn').addEventListener('click', () => answerKitNew(true));
  $('kitNewLater').addEventListener('click', () => answerKitNew(false));
  $('kitAskAcoustic').addEventListener('click', () => answerKitAsk('acoustic'));
  $('kitAskElectronic').addEventListener('click', () => answerKitAsk('electronic'));
  $('kitAskSkip').addEventListener('click', () => answerKitAsk(null));
  function renderOpts() {
    renderKitSetupHost(!!(MODS[mod] && MODS[mod].kit));
    const box = $('modOpts'); box.innerHTML = ''; const sel = (id, label, opts, val, on) => { const l = document.createElement('label'); l.htmlFor = id; l.textContent = label + ' '; const s = document.createElement('select'); s.id = id; (Array.isArray(opts) ? opts : Object.keys(opts).map(k => [k, opts[k]])).forEach(([k, v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v[0]; s.appendChild(o); }); s.value = val; s.addEventListener('change', () => on(s.value)); l.appendChild(s); box.appendChild(l); };
    const btn = (id, text, on, primary) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'small' + (primary ? ' primary' : ''); b.textContent = text; b.addEventListener('click', () => { b.blur(); on(); }); box.appendChild(b); return b; };
    const chk = (id, text, val, on) => { const l = document.createElement('label'); l.htmlFor = id; const c = document.createElement('input'); c.type = 'checkbox'; c.id = id; c.checked = val; c.addEventListener('change', () => on(c.checked)); l.appendChild(c); l.appendChild(document.createTextNode(' ' + text)); box.appendChild(l); };
    if (MODS[mod] && MODS[mod].kit) btn('kitSetupOpen', t('kit.setupOpen'), openKitSetup);
    const noteWithReview = (id, text, reviewId, reviewKey, revValue) => { const note = document.createElement('span'); note.id = id; note.className = 'small'; note.textContent = text; box.appendChild(note); if (!isReviewCurrent(itemReview(reviewKey, contentRev(revValue)))) { const review = document.createElement('span'); review.id = reviewId; review.setAttribute('role', 'note'); review.className = 'small'; review.textContent = t('review.unreviewed'); box.appendChild(review); } };
    // Session length E7c: 5/10/15 minutes or no limit, per DB.prefs.sessionMinutes
    // -- a change takes effect at the next Start, never a running session's
    // sess.target, so it cannot fire a surprise break or cancel one mid-session.
    if (!TOOLS[mod]) sel('optSessionMinutes', t('opt.sessionLength'), [['none', [t('opt.sessionNone')]], ['5', [t('opt.sessionMinutes', { n: 5 })]], ['10', [t('opt.sessionMinutes', { n: 10 })]], ['15', [t('opt.sessionMinutes', { n: 15 })]]] /* pairs: integer-like object keys would sort first */, DB.prefs.sessionMinutes ? String(DB.prefs.sessionMinutes) : 'none', v => { DB.prefs.sessionMinutes = v === 'none' ? null : +v; save(); });
    if (NOTATE_MOD_IDS.indexOf(mod) >= 0) sel('optNotate', t('opt.show'), { names: [t(DB.prefs.names ? 'opt.showNames' : 'opt.showNamesOff')], staff: [t('opt.showStaff')], both: [t(DB.prefs.names ? 'opt.showBoth' : 'opt.showBothOff')] }, DB.prefs.notate[mod], v => { DB.prefs.notate[mod] = v; save(); });
    if (mod === 'wind') { sel('optWind', 'My instrument', WIND_KINDS, DB.prefs.wind, v => { DB.prefs.wind = v; task = null; save(); }); chk('optRef', 'Play me the note first', false, () => {}); }
    if (mod === 'voice') sel('optVoice', 'My range', Object.assign({}, VOICE_KINDS, DB.prefs.voiceRange ? { mine: ['My range (found by test)', tonicFromRange(exerciseRangeFor(DB.prefs.voiceRange)).tonic] } : {}), DB.prefs.voice, v => { DB.prefs.voice = v; task = null; save(); });
    if (mod === 'voice' && !rangeTest) btn('optRangeStart', DB.prefs.voiceRange ? 'Find my range again' : 'Find my range', () => { handleRangeTest('start'); renderOpts(); });
    if (mod === 'voice' && rangeTest && rangeTest.stage === 'low') { btn('optRangeNext', 'Got it -- now the highest', () => { handleRangeTest('next'); renderOpts(); }, true); btn('optRangeCancel', 'Cancel', () => { handleRangeTest('cancel'); renderOpts(); }); }
    if (mod === 'voice' && rangeTest && rangeTest.stage === 'high') { btn('optRangeDone', 'Got it -- done', () => { handleRangeTest('finish'); renderOpts(); }, true); btn('optRangeCancel2', 'Cancel', () => { handleRangeTest('cancel'); renderOpts(); }); }
    if (mod === 'tuner') { sel('optTune', 'Instrument', TUNINGS, tunerKind, v => { tunerKind = v; tunerPicked = true; tunerState = null; tunerLock = null; }); btn('tuneReset', 'Start over', () => { tuned = {}; tunerLock = null; }); const tc = btn('tunerConnect', t('tuner.connectMic'), () => $('ioBtn').click(), true); tc.hidden = micReady; }
    if (mod === 'harp') sel('optHarpKey', 'My harmonica is in the key of', HARP_KEY_OPTS, DB.prefs.harpKey, v => { DB.prefs.harpKey = +v; task = null; if (pitchWorkletNode) { lastWorkletRangeSent = { fmin: MODS.harp.fmin, fmax: MODS.harp.fmax }; pitchWorkletNode.port.postMessage({ type: 'range', fmin: MODS.harp.fmin, fmax: MODS.harp.fmax }); } save(); });
    // B1(3): Both/Right only/Left only for the hands-together drill (level
    // 13). Changing it clears the in-progress task so the next one is built
    // fresh under the new mode (buildLevelTask's frame loop rebuilds
    // automatically once task is null and playing), never a half-graded one.
    // K2: at level 13, Both stays disabled and the shown value reads
    // effectiveHands() (never the raw, unrewritten preference) until
    // bothUnlocked() -- each hand alone actually PLAYED (a graded attempt,
    // not merely offered) at least once, or an earlier both-hands record
    // grandfathering it open. A lock note and a "before you start" prep line
    // for each hand ride along beside it.
    if (mod === 'kbd') sel('optKbdHands', t('songs.hands.label'), { both: [t('opt.handsBoth')], right: [t('opt.handsRight')], left: [t('opt.handsLeft')] }, mod === 'kbd' && D().task === 'hands' && !D().timed ? effectiveHands(DB.prefs.kbdHands, bothUnlocked(S)) : DB.prefs.kbdHands, v => { DB.prefs.kbdHands = v; task = null; save(); });
    if (mod === 'kbd' && D().task === 'hands' && !D().timed) {
      if (!bothUnlocked(S)) {
        const o = document.querySelector('#optKbdHands option[value="both"]'); if (o) o.disabled = true;
        const lock = document.createElement('span'); lock.id = 'kbdBothLock'; lock.className = 'small'; lock.setAttribute('role', 'note');
        lock.textContent = 'Both unlocks after you have played the right hand alone and the left hand alone.'; box.appendChild(lock);
      }
      noteWithReview('kbdHandsPrep', prepLine(HANDS_TOGETHER_EXERCISES[0], m => nname(m, true)), 'kbdHandsPrepReview', 'kbd.handsTogether.prep', prepLine(HANDS_TOGETHER_EXERCISES[0]));
    }
    // K3: level 14 ("matching rhythms") keeps the Hands selector visible (it
    // is still the same global preference the mix levels read), but it has
    // no effect on a j<n>t element -- both hands are always required, in
    // time -- so the lock/prep block above is skipped and this note takes
    // its place instead.
    if (mod === 'kbd' && D().timed && !D().stage) {
      const rhythmText = 'Both hands, in time: press together, let go together. Screen taps are practice only: held notes need a MIDI keyboard or computer keys.';
      noteWithReview('kbdRhythmNote', rhythmText, 'kbdRhythmReview', 'kbd.handsTogether.rhythm', { text: rhythmText, onsetMs: PAIR_ONSET_TOL_MS, releaseMs: PAIR_RELEASE_TOL_MS });
    }
    // K4: level 15 ("held bass") and level 16 ("split rhythm") are each
    // their own D().stage, so the level-14 note above is skipped for them
    // and one of these takes its place instead -- same "Not yet checked by
    // a player" review-ledger pattern, keyed on its own content string so a
    // wording change on one level never silently reuses a stale review.
    if (mod === 'kbd' && D().stage === 'held') {
      const heldText = 'Left hand: press and hold the bass note. Right hand: play the three-note melody over it, still holding the bass. Letting go of the bass too soon fails the exercise. Screen taps are practice only: held notes need a MIDI keyboard or computer keys.';
      noteWithReview('kbdHeldNote', heldText, 'kbdHeldReview', 'kbd.handsTogether.held', { text: heldText });
    }
    if (mod === 'kbd' && D().stage === 'split') {
      const splitText = 'Right hand: two even notes. Left hand: one long note, held under both. Each hand is judged on its own. Screen taps are practice only: held notes need a MIDI keyboard or computer keys.';
      noteWithReview('kbdSplitNote', splitText, 'kbdSplitReview', 'kbd.handsTogether.split', { text: splitText, onsetMs: PAIR_ONSET_TOL_MS, releaseMs: PAIR_RELEASE_TOL_MS, midTolRatio: SPLIT_MID_TOL_RATIO });
    }
    // K5: level 17 ("hand position change") is its own D().stage too, same
    // "Not yet checked by a player" review-ledger pattern as held/split.
    if (mod === 'kbd' && D().stage === 'position') {
      const positionText = 'Right hand: play the five-finger position, then move up to the new position partway through and play the same shape there. Left hand: holds its note throughout. Playing the old position after the move fails, naming it. Screen taps are graded the same as a computer key here.';
      noteWithReview('kbdPositionNote', positionText, 'kbdPositionReview', 'kbd.handsTogether.position', { text: positionText, shiftSemitones: POSITION_SHIFT_SEMITONES });
      // Named ahead of time, same as level 13's "before you start" line --
      // the shift is not a surprise the player only discovers mid-exercise.
      noteWithReview('kbdPositionPrep', positionPrepLine(HANDS_POSITION_EXERCISES[0], m => nname(m, true)), 'kbdPositionPrepReview', 'kbd.handsTogether.positionPrep', positionPrepLine(HANDS_POSITION_EXERCISES[0]));
    }
    // B(C11a) 'Play a song with these notes': songFor(S.level) names the
    // most advanced starter song whose notes are all already taught (see
    // src/instruments/kbd-songs.js -- null until level 2, since a song is
    // only suggested once the level teaching its notes is behind the
    // player, not the moment those notes unlock). The 'Make it a lesson'
    // pattern above is the precedent this hand-off follows: requestOpenSong
    // + openPanel('songs'), except this one also names a returnTo so Songs
    // can offer a way back (src/ui/songs.js's renderPractice, 'Back to
    // practice'). The map is teaching content no player has checked yet, so
    // the review label sits right beside the button rather than only in a
    // tooltip -- never claim it is reviewed when isReviewCurrent says no.
    // F5: the song review today's plan line names first opens straight to that
    // song and part; Songs shows the due-review line itself (src/ui/songs.js)
    // and returns to this instrument at the lesson's end.
    const review = dueSongReviews()[0];
    if (review) btn('songReviewHandoff', t('plan.songReview.button', { title: review.title, bars: (review.bars[0] + 1) + '-' + (review.bars[1] + 1) }), () => { requestOpenSong(panelApi, review.songId, review.partId, mod, mod); openPanel('songs'); });
    if (mod === 'kbd') { const song = songFor(S.level); if (song) { btn('kbdSongHandoff', t('kbd.songHandoff.button'), () => { requestOpenSong(panelApi, song.songId, undefined, 'kbd', 'kbd'); openPanel('songs'); }); if (!isReviewCurrent(itemReview(song.id, contentRev(song)))) { const note = document.createElement('span'); note.setAttribute('role', 'note'); note.className = 'small'; note.textContent = t('review.unreviewed'); box.appendChild(note); } } }
    // P2: "Your keyboard path" opens a panel naming all five
    // src/core/pathway.js steps and the one action for whichever is current
    // -- shown at every kbd level (unlike the song hand-off above, which
    // needs a suggested song), since 'setup'/'lesson' come before any song
    // is suggested at all.
    if (mod === 'kbd') btn('kbdPathwayBtn', t('pathway.open'), () => openPanel('pathway'));
    // F19: a microphone instrument with a first-week path
    // (src/instruments/first-week.js) gets the same panel, its own six steps.
    else if (firstWeekFor(mod)) btn('pathwayBtn', t('pathway.openFirstWeek'), () => openPanel('pathway'));
    if (MODS[mod] && mod !== 'ear') btn('calBtn', calRun ? 'Listening for ' + CAL_TAPS + ' taps…' : 'Calibrate timing (' + Math.round(DB.latencyMs || 0) + ' ms)', startCalibrate, false);
    if (mod === 'capture') { btn('capGo', cap.on ? 'Stop' : 'Listen', () => { if (cap.on) capStop(); else { const listen = () => { ensureAudio(); cap.on = true; cap.notes = []; cap.savedId = null; cap.start = now(); cap.curM = -1; say(''); renderOpts(); }; if (micReady) { listen(); return; }
        // Listen asks for the microphone itself (the browser's own prompt), then listens. Blocked or missing: say why and stay stopped.
        if (!canOpenMic()) { ioState('off', NO_MIC_API_MSG); say(NO_MIC_API_MSG, 'no'); return; }
        ensureAudio(); openMic().then(() => { ioRefresh(); if (mod === 'capture' && !cap.on) listen(); }).catch(e => { recordError('mic:connect', e); const msg = e && e.name === 'NotAllowedError' ? 'The microphone was blocked, so I could not listen. Allow it in your browser, then press Listen again.' : micErrorMessage(e); ioState('off', msg); say(msg, 'no'); }); } }, true); btn('capPlay', 'Play it back', () => { if (!cap.notes.length) { say('Nothing captured yet.', 'no'); return; } ensureAudio(); const t0 = now() + 0.1; cap.notes.forEach(n => tone(n.m, t0 + n.t - (cap.notes[0] ? cap.notes[0].t : 0), Math.max(0.2, n.d))); }); const lessons = {}; MOD_IDS.filter(m => hasMasteryScheme(m)).forEach(m => { lessons[m] = [MODS[m].name]; }); sel('capTo', cap.notes.length + ' notes. Practice on', lessons, 'kbd', () => {});
      // 'Make it a lesson': the captured tune becomes a draft Song (src/song/
      // capture.js), added to the same library the Songs panel reads, then
      // opened there -- requestOpenSong() + openPanel() is the same
      // request+switch pattern src/ui/learn.js's "Practise this" uses, but
      // this file IS the app shell (not a sandboxed panel module) so it can
      // call panelApi/openPanel directly instead of clicking a button.
      btn('capUse', 'Make it a lesson', async () => {
        if (!cap.notes.length) { say('Nothing captured yet.', 'no'); return; }
        try {
          // One capture is saved once: pressing again re-opens that song instead of adding an identically titled copy.
          const song = captureToSong(cap.notes, { now: Date.now() });
          const id = cap.savedId || await backupLibrary().add(song, { now: Date.now() }); cap.savedId = id;
          // The 'Practise on' select (capTo) is the only place this tool
          // asks which instrument the captured tune is for -- Songs' own
          // checkOpenRequest() otherwise falls back to api.mod(), which at
          // this point is still 'capture' (a tool, not an instrument) and
          // would leave the learner staring at "pick an instrument first".
          const to = $('capTo').value;
          requestOpenSong(panelApi, id, undefined, to);
          openPanel('songs');
          coach('Your captured tune, "' + song.title + '", is now a song in your library with a full lesson ready.');
        } catch (e) { recordError('capture:makeLesson', e); say('That capture could not be turned into a song: ' + e.message, 'no'); }
      }, true);
      // 'Drill the notes': today's four-note-at-a-time drill, unchanged --
      // pitch only, no timing, loaded into DB.custom.
      btn('capDrill', 'Drill the notes', () => { if (!cap.notes.length) { say('Nothing captured yet.', 'no'); return; } DB.custom = cap.notes.map(n => n.m).slice(0, 300); save(); const to = $('capTo').value; setMod(to); customOn = true; renderOpts(); showAll(); coach('Your captured tune is loaded: ' + DB.custom.length + ' notes, four at a time. Each group repeats until it is clean. Press Start.'); });
    }
    if (MODS[mod] && DB.custom && DB.custom.length && hasMasteryScheme(mod)) chk('optCustom', 'Practice my captured melody (' + DB.custom.length + ' notes)', customOn, v => { customOn = v; chunk = 0; task = null; showAll(); });
    if (groovable(mod)) chk('optGroove', t('opt.groove', { beats: S.grooveBpm || 80 }), grooveOn, v => { grooveOn = v; task = null; groove = null; showAll(); });
  }

  // ---------- inputs ----------
  function ioState(cls, text) { $('ioDot').className = 'dot ' + cls; $('ioText').textContent = text; }
  // store/preload.js marks the Store shell. It has no permission box and no address bar, so it can never take the Chrome advice.
  const inStoreShell = () => document.documentElement.getAttribute('data-shell') === 'store';
  const onKitInput = () => !!(MODS[mod] && MODS[mod].input === 'mic+midi');
  let midiOn = false; const needsMic = () => TOOLS[mod] || MODS[mod].input === 'pluck' || MODS[mod].input === 'sustain';
  // "Connected" is earned, not assumed (field reports: status said connected
  // while the keyboard sent nothing). But earning it governs what the app
  // SAYS, never what it listens to -- see the ioBtn handler below. midiPorts
  // holds every state==='connected' port with what open() reported about it;
  // midiHeard holds the ports that have actually delivered a byte, which is
  // better proof than open() and can promote a port open() gave up on. Proof
  // that a keyboard works is scoped to the CURRENT route, never sticky
  // across a device change: "is working" below reads midiHeard against
  // midiPortInputs (the ports wire() just reported), so a never-heard device
  // connected after a proven one is unplugged reports only "found", not the
  // previous device's proof (field report: device B showed "is working"
  // with no note from B ever heard, because a session-wide flag never reset
  // on a route change). midiLog and realMidiHeld back the "MIDI details"
  // readout and hands-together grading. noteState (src/core/note-state.js)
  // is the ground truth for "which port+channel+pitch is down right now" --
  // realMidiHeld stays a flat Set of pitches (line 1198's hands-together
  // grading reads it directly, and that call site is out of this unit's
  // reach) but is only ever cleared of a pitch once noteState says NO port
  // is holding it any more, so one port's note-off (or a blur/unplug
  // releasing that port) can never cancel the SAME pitch held on another
  // port.
  let midiPorts = [], midiPortInputs = [], midiHeard = new Set(), midiLog = [], midiLastAt = new Map(), realMidiHeld = new Set(), midiParsers = new Map(), midiBlinkTimer = null, noteState = createNoteState(), rangeCap = null, lastMidiName = null;
  // kitMicReason: why a drum kit is on the mic, shown until MIDI finds a kit. midiLastError: the browser's own words, for MIDI details and a report. midiRefused keeps the button on "Try MIDI again" through a status refresh.
  let kitMicReason = null, midiLastError = null, midiRefused = false;
  // midiPortInputs is kept parallel to midiPorts rather than held on the port
  // objects themselves: midiPorts is handed to the debug hook and crosses the
  // page boundary by value, and a live MIDIInput does not survive that trip.
  function midiWorks(i) { return midiPorts[i].ok || midiHeard.has(midiPortInputs[i]); }
  // Drops every note noteState says the given port is holding (with no
  // argument, every port) -- a note-off that is never going to arrive
  // because the port vanished (unplugged, or another program took it back)
  // or the page itself stopped listening (window blur, tab hidden). Only
  // drops a pitch from realMidiHeld once noteState confirms no OTHER port
  // still holds it, same rule handleMidiMessage's own note-off follows.
  function releaseNotes(port) { noteState.releaseAll(port).forEach(p => { if (!noteState.isHeld(p)) realMidiHeld.delete(p); }); }
  // Per-port wording: "working" is earned by bytes from THAT port, so a keyboard that has only opened stays "found" even when another one has played.
  function midiStatus() {
    const live = midiPorts.map((p, i) => ({ name: p.name, heard: midiHeard.has(midiPortInputs[i]), works: midiWorks(i) })).filter(p => p.works), join = a => a.join(' and '), heard = live.filter(p => p.heard).map(p => p.name), quiet = live.filter(p => !p.heard).map(p => p.name);
    const found = (names, many) => onKitInput() ? t('io.kitFound', { names: join(names) }) : join(names) + ' found. Press any key on ' + (many ? 'one' : 'it') + '.';
    const foundTxt = quiet.length ? found(quiet, live.length > 1) : '';
    if (!heard.length) return foundTxt;
    return join(heard) + (heard.length > 1 ? ' are working.' : ' is working.') + (quiet.length ? ' ' + found(quiet, quiet.length > 1) : '');
  }
  function ioRefresh() {
    refreshKitAsk();
    const b = $('ioBtn'), detailsBtn = $('midiDetailsBtn'), tcb = $('tunerConnect'); if (tcb) tcb.hidden = micReady;
    if (needsMic()) { b.hidden = micReady; b.textContent = t('tuner.connectMic'); detailsBtn.hidden = true; ioState(micReady ? 'on' : '', micReady ? 'Listening through your microphone.' : 'This one listens through a microphone or audio interface.'); }
    else if (mod === 'ear') { b.hidden = true; detailsBtn.hidden = true; ioState('on', 'Nothing to connect. Turn your sound up.'); }
    else {
      b.hidden = midiOn; b.textContent = midiRefused ? 'Try MIDI again' : 'Connect MIDI'; detailsBtn.hidden = false;
      if (midiOn) { ioState('on', midiStatus()); }
      else if (kitMicReason && micReady && onKitInput()) ioState('on', kitMicReason + ' ' + t('io.kitOnMic'));
      else ioState('', t(mod === 'rhy' ? 'io.padOptional' : 'io.keysOptional'));
    }
    if (!$('midiDetails').hidden) renderMidiDetails();
    $('midiRangeBtn').hidden = detailsBtn.hidden || onKitInput(); renderMidiRange();
    refreshInputProof();
  }
  // Blinks #midiActDot on ANY MIDI byte -- exercise running or not -- so a
  // learner whose note is not being judged (nothing running, or heard
  // outside the drawn octave, see onNote() above) still gets visible proof
  // the keyboard itself is reaching the page.
  function midiBlink() { const dot = $('midiActDot'); dot.hidden = false; dot.classList.add('on'); clearTimeout(midiBlinkTimer); midiBlinkTimer = setTimeout(() => dot.classList.remove('on'), 150); }
  function renderMidiDetails() {
    const lines = midiPorts.length ? [] : ['No MIDI input has been seen yet.'];  // midiLog is cleared with the last port (wire()), so old bytes never sit under this line
    midiPorts.forEach((p, i) => lines.push(p.name + ' -- state: ' + p.state + ', connection: ' + p.connection + (p.ok ? ', opened.' : ', open failed: ' + (p.error || 'unknown reason') + (midiHeard.has(midiPortInputs[i]) ? ', but it is sending messages anyway.' : '.'))));
    if (midiLastError) lines.push('Last MIDI error: ' + midiLastError);
    if (midiDoubled) lines.push('Double hits ignored: ' + midiDoubled);
    const learnedMap = onKitScreen() && lastMidiName ? ((DB.prefs.kit || {}).midiMaps || {})[deviceKey(lastMidiName)] : null; if (learnedMap && typeof learnedMap === 'object') lines.push('Learned pad list in use for ' + deviceKey(lastMidiName) + ': ' + Object.keys(learnedMap).length + ' notes');
    if (midiLog.length) { lines.push(''); lines.push('Last messages heard (hex):'); midiLog.forEach(h => lines.push(h)); }
    $('midiDetailsText').textContent = lines.join('\n');
  }
  $('midiDetailsBtn').addEventListener('click', function () { this.blur(); const el = $('midiDetails'); el.hidden = !el.hidden; if (!el.hidden) renderMidiDetails(); });
  // F13: "Set my keyboard's range" -- lowest key, then highest key, kept per keyboard name in DB.prefs.midiRange (src/core/midi-range.js).
  const midiDevName = input => input.name || 'MIDI device';
  function activeMidiRange() { const r = DB.prefs.midiRange || {}, names = [lastMidiName].concat(midiPorts.map(p => p.name)); for (const n of names) if (n && r[n]) return { name: n, range: r[n] }; return null; }
  const midiRangeText = r => t('range.line', { low: nname(r.low, true), high: nname(r.high, true), keys: rangeKeys(r) });
  function renderMidiRange() { const a = activeMidiRange(); $('midiRangeLine').textContent = a ? midiRangeText(a.range) : ''; $('midiRangeClear').hidden = !a; }
  // A key press that arrives twice within RANGE_DOUBLE_MS is one press: the repeat is neither "not higher" mid-walk nor a played note once the walk is done.
  const RANGE_DOUBLE_MS = 120; let rangeLast = null;
  const rangeEcho = (note, at) => !!rangeLast && rangeLast.note === note && at - rangeLast.at >= 0 && at - rangeLast.at < RANGE_DOUBLE_MS;
  function rangeNote(input, evt, at) {
    const s = captureNote(rangeCap, evt.note, evt.velocity); if (s === rangeCap) return; rangeCap = s; rangeLast = { note: evt.note, at: at };
    if (s.step === 'done') { (DB.prefs.midiRange || (DB.prefs.midiRange = {}))[midiDevName(input)] = s.range; lastMidiName = midiDevName(input); rangeCap = null; save(); renderMidiRange(); coach(midiRangeText(s.range)); }
    else coach(t(s.reason === 'too-narrow' ? 'range.tooNarrow' : s.reason === 'not-higher' ? 'range.notHigher' : 'range.high'));
  }
  $('midiRangeBtn').addEventListener('click', function () { this.blur(); rangeCap = rangeCap ? null : startCapture(); rangeLast = null; if (rangeCap) coach(t('range.low')); else renderMidiRange(); });
  $('midiRangeClear').addEventListener('click', function () { this.blur(); const a = activeMidiRange(); if (a) { delete DB.prefs.midiRange[a.name]; save(); } renderMidiRange(); });
  // ---------- MIDI out: "Play it for me" ----------
  // The state and the stop/end rules live in src/core/midi-out-player.js; midiOut.busy() is what handleMidiMessage reads to drop the keyboard's own echo.
  const midiOut = createMidiOutPlayer({ now: () => performance.now(), setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: id => clearTimeout(id), scheduleSong, playOnOutput });
  function midiOutSelected() { return midiOut.selected(); }
  function midiOutRefresh(access) {
    const all = []; if (access && access.outputs && access.outputs.forEach) access.outputs.forEach(p => all.push(p));
    midiOut.setPorts(all.filter(p => p.state === 'connected'));
    const sel = $('midiOutSelect'), lab = $('midiOutLabel'); if (!sel) return;
    while (sel.options.length > 1) sel.remove(1);
    midiOut.ports().forEach((p, i) => { const o = document.createElement('option'); o.value = p.id; o.textContent = describeOutputs([p]).names[0]; sel.appendChild(o); });
    sel.value = midiOut.selectedId(); sel.hidden = lab.hidden = !midiOut.ports().length;
  }
  function midiOutStop() { midiOut.stop(); }
  function midiOutPlay(song, partIndex, onEnd) { return midiOut.play(song, partIndex, onEnd); }
  $('midiOutSelect').addEventListener('change', function () { midiOut.select(this.value); });
  // One raw MIDI message from an opened port: blink, log it for the details
  // readout, parse it (createMidiParser keeps running status per port), and
  // feed note-on/off into onNote()/the real held-note set.
  // A pad the player taught the kit set-up sheet arrives as the General MIDI note of its piece, so every kit listener below (trainer, Songs drum practice, reference) hears the right drum. Only a kit, or Songs while the part being practised is a percussion part (it plays on the kit whatever is selected), reads a device's learned map.
  let kitLearnSink = null;
  const kitLearn = { listen: fn => { kitLearnSink = fn; return () => { if (kitLearnSink === fn) kitLearnSink = null; }; } };
  const onKitScreen = () => (MODS[mod] && MODS[mod].kit) || (panels.current() === 'songs' && songsPractisingKit());
  const gmDrumName = n => { const p = pieceForMidi(n); return p === null ? 'no drum' : kitName(p); }; // what the standard General MIDI drum map calls this device note
  const kitNote = (input, note) => onKitScreen() ? kitNoteFor(DB.prefs.kit, input.name, note) : note;
  // A kit sends one strike as several notes (src/core/midi.js createHitGuard). Channel 10 (9 here) is the drum channel, so a kit is guarded on the Rhythm screen too, and a keyboard keeps every fast repeat outside the kit screens.
  const DRUM_CHANNEL = 9, hitGuard = createHitGuard({ bleeds: padBleeds });
  const midiDrumInputs = new WeakSet(); // inputs that have sent a note on the drum channel this session: a drum kit (isMidiKit)
  let midiDoubled = 0;
  // A sustain pedal (CC64) is a foot button in Songs: each press (value
  // crossing 64 going down; a half-pedal wobble while down is not a second
  // press) presses the step's Your turn / Stop and check, else its Next.
  const pedalDown = new Map();
  function onPedal(input, value) {
    const down = value >= 64, was = pedalDown.get(input); pedalDown.set(input, down);
    if (down && !was && panels.current() === 'songs' && !songsHandsFree('try', 'pedal')) songsHandsFree('next', 'pedal');
  }
  // A hi-hat pedal that sends only CC4 (a position, not a note), saved as such for this device by the set-up walk-through (many pedals send CC4 beside a note, which would count twice, so an unflagged device's CC4 is never a hit): while a kit is the instrument, a value rising through 64 is one hi-hat-pedal hit. Falling, or staying above 64, is not a hit, and a crossing within the quiet gap of the last one (each restarting it) is the same press, like the set-up walk-through's own wait.
  const hatCc = new Map();
  function onHatPedal(input, value) {
    const s = hatCc.get(input) || { above: false, last: -Infinity }, rise = value >= 64 && !s.above, at = performance.now(); s.above = value >= 64; hatCc.set(input, s);
    if (!rise) return;
    const gap = at - s.last < LEARN_QUIET_MS; s.last = at; if (gap || rangeCap) return;
    if (kitLearnSink && kitLearnSink(input.name, null, 'pedal')) return; // the kit set-up walk-through is learning the pedal; it is not a hit
    if (MODS[mod] && MODS[mod].kit && pedalCc4Only(DB.prefs.kit, input.name)) { lastMidiName = midiDevName(input); onNote(44, true, 'midi'); } // 44 is the pedal's own note, read straight (a learned map must not remap it)
  }
  function handleMidiMessage(input, ev) {
    const d = ev.data; if (!d || !d.length) return;
    midiBlink();
    // A byte arriving is the ground truth open() was only ever a proxy for.
    // Whatever open() reported, this port is demonstrably delivering, so stop
    // warning about a program that plainly is not in the way.
    midiHeard.add(input); if (midiPortInputs.indexOf(input) !== -1) midiOn = true;
    const at = Number.isFinite(ev.timeStamp) ? ev.timeStamp : performance.now(), prevAt = midiLastAt.get(input); midiLastAt.set(input, at);  // gap since this port's previous message, so a player can size a double-hit filter window
    midiLog.unshift(Array.from(d).map(b => b.toString(16).padStart(2, '0')).join(' ') + (prevAt === undefined ? '' : '  +' + Math.max(0, Math.round(at - prevAt)) + ' ms')); if (midiLog.length > 8) midiLog.length = 8;
    ioRefresh();
    if (midiOut.busy()) return; // the keyboard is playing a song back for the learner and echoes its own notes as input -- not the learner playing, so not judged
    let parser = midiParsers.get(input); if (!parser) { parser = createMidiParser(); midiParsers.set(input, parser); }
    parser.feed(d).forEach(evt => {
      if (evt.type === 'cc') { if (evt.controller === 64) onPedal(input, evt.value); else if (evt.controller === 4) onHatPedal(input, evt.value); return; }
      if (evt.type === 'on' && evt.channel === DRUM_CHANNEL) midiDrumInputs.add(input);
      if (evt.type === 'on' && rangeEcho(evt.note, at)) return; // the second copy of a doubled key press, during or just after the range walk-through
      if (rangeCap) { if (evt.type === 'on') rangeNote(input, evt, at); return; } // the range walk-through is learning a key; it is not an answer
      if (evt.type === 'on') lastMidiName = midiDevName(input);
      if (evt.type === 'on' && kitLearnSink && kitLearnSink(input.name, evt.note)) return; // the kit set-up walk-through is learning this pad; it is not a hit
      const note = kitNote(input, evt.note), remapped = evt.type === 'on' && onKitScreen() && pieceForMidi(note) !== pieceForMidi(evt.note); // a learned note is read as its piece's canonical GM note, so compare pieces: a pad taught as the piece GM already calls it is not a change
      if (remapped && midiLog.length) { midiLog[0] += ' -> ' + kitName(pieceForMidi(note)) + ' (learned, GM ' + gmDrumName(evt.note) + ')'; if (!$('midiDetails').hidden) renderMidiDetails(); }
      if (evt.type === 'on' && (evt.channel === DRUM_CHANNEL || onKitScreen()) && hitGuard.drop({ port: input, channel: evt.channel, note, velocity: evt.velocity, at })) { midiDoubled++; if (!$('midiDetails').hidden) renderMidiDetails(); return; } // the kit's own echo of a hit already heard; its note-off still passes
      if (evt.type === 'on') { proofHeard(note); noteState.noteOn(input, evt.channel, note); realMidiHeld.add(note); kitHatShared = hatSharedNote(DB.prefs.kit, input.name) === evt.note; kitRawNote = remapped ? evt.note : null; try { onNote(note, true, 'midi'); } finally { kitHatShared = false; kitRawNote = null; } } else { noteState.noteOff(input, evt.channel, note); if (!noteState.isHeld(note)) realMidiHeld.delete(note); onNoteOff(note, 'midi'); }
    });
  }
  const canOpenMic = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const NO_MIC_API_MSG = 'This browser cannot open a microphone here. Open the standalone copy in Chrome.'; // one message for Connect and Start when getUserMedia is missing
  function connectMic() { openMic().then(ioRefresh).catch(e => { recordError('mic:connect', e); ioState('off', micErrorMessage(e)); }); }
  // Start on a mic instrument asks for the mic FIRST (the browser's own prompt), then begins: an exercise that cannot hear only ever says "Time." and "You stepped away". Blocked or unavailable: say so and do not start.
  function startAfterMic() {
    if (!MODS[mod]) return;
    if (askInstrumentFirst()) return;
    if (!needsMic() || micReady) { startSession(); return; }
    const m = mod, blocked = e => { recordError('mic:start', e); const msg = e && e.name === 'NotAllowedError' ? 'The microphone was blocked, so I could not start. Press "Set up input", then "Connect microphone", and allow it in your browser.' : micErrorMessage(e); ioState('off', msg); if (mod === m) coach(msg); };
    if (!canOpenMic()) { const msg = NO_MIC_API_MSG; ioState('off', msg); coach(msg); return; }
    ensureAudio(); openMic().then(() => { ioRefresh(); if (!sess && mod === m) startSession(); }).catch(blocked);
  }
  // A drum kit falls back to the mic (kick/snare/hi-hat only, see listenDrums()) rather than leaving Connect a dead end, and always says why: done silently, the status line read "MIDI is optional" while the learner's kit went unheard.
  function kitFallbackToMic(reason) {
    openMic().then(() => { kitMicReason = reason; ioRefresh(); }).catch(e => { recordError('mic:connect', e); ioState('off', reason + ' ' + t('io.kitMicBlocked')); });
  }
  // One MIDI access for the page, kept as the promise so a second press while the first request is still open shares it. A refused or failed request is dropped, so the next press asks again (Chrome asks on every request); a granted one is reused, never a second connection to leave open.
  let midiAccessP = null;
  function connectMidi() {
    if (!midiAccessP) { const p = navigator.requestMIDIAccess(); midiAccessP = p; p.catch(() => { if (midiAccessP === p) midiAccessP = null; }); }
    midiAccessP.then(a => {
      midiLastError = null; midiRefused = false;
      const wire = () => {
        midiOutRefresh(a);
        const inputs = []; a.inputs.forEach(i => inputs.push(i));
        if (!inputs.some(i => i.state === 'connected')) kitMidiHit = false; // the e-kit is gone: an acoustic kit's mic counts again
        // A port this app had open that is gone: onstatechange no longer lists
        // it at all (unplugged, or Windows handed its note port back to a DAW),
        // or still lists it but reads anything other than 'connected'. Null its
        // onmidimessage -- a stale MIDIInput otherwise keeps a listener wired
        // to a port the status strip no longer names -- release whatever notes
        // noteState says it was holding, exactly as if it had sent every one of
        // them a note-off on its way out, and forget it ever delivered a byte
        // so a replug has to be heard again before the status says "working".
        // The listener loop below re-attaches to every LISTED port in this same
        // call, so for a listed disconnected port the null is overwritten: the
        // release and the midiHeard delete are what act there.
        midiPortInputs.forEach(i => { if (inputs.indexOf(i) === -1 || i.state !== 'connected') { i.onmidimessage = null; releaseNotes(i); midiHeard.delete(i); } });
        // Listen to EVERY input, whatever open() goes on to report. Web MIDI
        // opens a port implicitly when onmidimessage is assigned, so this is
        // how the app heard keyboards before open() was introduced, and a port
        // that genuinely cannot deliver simply never fires -- a listener on it
        // costs nothing. Gating the listener on open() instead lost real
        // keyboards: MIDI ports are exclusive on Windows, so a DAW or the
        // keyboard's own utility holding the note port of a multi-port device
        // left the app opening only the idle sibling, reporting "found", and
        // hearing nothing. open() below decides only what the status SAYS.
        inputs.forEach(i => { i.onmidimessage = ev => handleMidiMessage(i, ev); });
        const connected = inputs.filter(i => i.state === 'connected');
        Promise.all(connected.map(i => i.open().then(() => ({ input: i, ok: true }), e => ({ input: i, ok: false, error: (e && e.message) || 'could not be opened' })))).then(results => {
          midiPorts = results.map(r => ({ name: r.input.name || 'MIDI device', state: r.input.state, connection: r.input.connection, ok: r.ok, error: r.error }));
          midiPortInputs = results.map(r => r.input); if (!midiPorts.length) { midiLog.length = 0; midiLastAt.clear(); midiDoubled = 0; }
          midiOn = results.some((r, i) => r.ok || midiWorks(i));
          if (connected.length) kitMicReason = null;
          ioRefresh();
          // No MIDI input at all: an e-kit was tried and genuinely is not
          // there. A kit whose e-kit IS found never reaches the fallback, so
          // this can never fight real MIDI note-ons for the same tap.
          if (!connected.length && onKitInput() && canOpenMic()) kitFallbackToMic(t('io.kitNotFound'));
          else if (!connected.length && onKitInput()) ioState('off', t('io.kitNotFound') + ' ' + t('io.kitMicBlocked'));
          else if (!connected.length) ioState('off', 'No MIDI device is plugged in. Plug it in and it will be picked up. Screen and computer keys still work as practice, not proof a real keyboard works.');
          else if (!midiOn) ioState('off', onKitInput() ? t('io.kitBusy') : 'Another program may be using this keyboard. Close it and press Connect again.');
        });
      };
      wire(); a.onstatechange = wire;
    }).catch(e => {
      // Chrome 124+ asks on every requestMIDIAccess(): a dismissed/blocked prompt is NotAllowedError, so say that and keep Connect there to ask again. SecurityError is the embedded/iframe case, the only one the standalone copy fixes. Anything else (InvalidStateError: no MIDI backend) is not a permission problem.
      // The Store shell answers MIDI itself, with no box and no address bar, so a refusal there is the app's fault and the Chrome advice would send the learner looking for controls that do not exist.
      const n = e && e.name, store = inStoreShell(), kit = onKitInput(), tail = kit ? '' : ' Screen and computer keys still work as practice, not proof a real keyboard works.';
      midiLastError = (n || 'Error') + ': ' + ((e && e.message) || 'no message'); if (store) recordError('midi:connect', e); // in a browser this is the learner's own answer or a browser limit, not an app fault
      const refusedByStore = t('io.storeMidiRefused', { device: t(kit ? 'io.deviceKit' : 'io.deviceKeyboard') });
      let reason;
      if (n === 'NotAllowedError') { midiRefused = true; const b = $('ioBtn'); b.hidden = false; b.disabled = false; b.textContent = 'Try MIDI again'; reason = store ? refusedByStore : 'Chrome asked to use your MIDI devices and the answer was no (or the box was closed). Click Try MIDI again to ask again; if Chrome no longer asks, click the icon left of the address bar and allow MIDI.'; }
      else if (n === 'SecurityError') reason = store ? refusedByStore : 'MIDI was blocked here. Open the standalone copy in Chrome.';
      else reason = store ? t('io.storeMidiNoService') : 'This browser could not reach MIDI on this computer.';
      if (kit && canOpenMic()) kitFallbackToMic(reason);
      else ioState('off', reason + tail);
    });
  }
  $('ioBtn').addEventListener('click', () => {
    ensureAudio();
    if (needsMic()) { if (!canOpenMic()) { ioState('off', NO_MIC_API_MSG); return; } connectMic(); return; }
    if (!navigator.requestMIDIAccess) {
      // A drum kit still has the mic to fall back on even when this browser
      // cannot read MIDI at all (needsMic() stays false for 'mic+midi' so an
      // e-kit is tried FIRST; see the empty-inputs branch below for the same
      // fallback when MIDI is readable but nothing is plugged in).
      if (onKitInput() && canOpenMic()) { kitFallbackToMic(t('io.kitNoMidiApi')); return; }
      ioState('off', 'This browser cannot read MIDI. Use Chrome or Edge. Screen and computer keys still work as practice, not proof a real keyboard works.'); return;
    }
    connectMidi();
  });
  // "Set up input" reveals the whole io strip (Connect, the Input select,
  // Check my microphone, MIDI details, the level meter). #ioBtn and the rest
  // stay in the DOM and clickable while the sheet is closed -- this only
  // toggles [hidden] on the wrapper, never removes or recreates the controls
  // -- so a test (or a learner already mid-flow) that reaches #ioBtn directly
  // still works with the sheet collapsed.
  // a11y (item 2, setup-sheet-focus): every OTHER toggle button in this file
  // blurs itself on click -- fine when the click only ever hides that one
  // button. This one instead REVEALS a whole sheet of new controls right
  // where the button was, so blurring dropped a keyboard user's focus to
  // <body> on every single toggle, forcing a Tab-from-the-top just to reach
  // what they themselves just opened (or, on close, anything at all). Focus
  // now stays on the button both ways -- exactly where a keyboard user's
  // next Tab/Shift-Tab expects it, whether they are about to move INTO the
  // sheet or back OUT into the page.
  $('setupBtn').addEventListener('click', function () { const el = $('setupSheet'), open = el.hidden; el.hidden = !open; this.setAttribute('aria-expanded', String(open)); });
  if ($('micDeviceSelect')) $('micDeviceSelect').addEventListener('change', function () {
    // The room floor belongs to the device that was measured: drop it (and its marker) so the new device gets its own check, and advance micGen so any measurement still running for the old stream is discarded.
    DB.prefs.inputDeviceId = this.value || null; micGen++; DB.prefs.noiseFloor = null; DB.prefs.noiseFloorV = null; applyGates(gatesFor(null)); save();
    if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; micReady = false; }
    if (needsMic()) openMic().then(ioRefresh).catch(() => ioState('off', 'That microphone could not be opened.'));
  });
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', refreshMicDevices);
  if ($('calibrateBtn')) $('calibrateBtn').addEventListener('click', function () { this.blur(); calibrateNoiseFloor(); });
  document.addEventListener('keydown', ev => {
    // A file picker is a <label> for a hidden file input (Restore a backup, Open a recording): Enter or Space opens the chooser, as a click does.
    if (ev.target.matches && ev.target.matches('label.file-label[for]') && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); const input = document.getElementById(ev.target.htmlFor); if (input) input.click(); return; }
    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return; const tag = ev.target.tagName; if (tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && ev.target.type !== 'checkbox') || ev.target.isContentEditable) return;
    // Hands-free song practice: Space presses the open step's Your turn / Stop and check, Enter its Next. A focused control keeps its own Space/Enter.
    if (panels.current() === 'songs' && (ev.key === ' ' || ev.key === 'Enter') && !(ev.target.closest && ev.target.closest('button, a[href], summary, input, [role="button"]')) && songsHandsFree(ev.key === ' ' ? 'try' : 'next')) { ev.preventDefault(); return; }
    if (calRun && mod !== 'rhy' && ev.key === ' ' && tag !== 'BUTTON') { ev.preventDefault(); ensureAudio(); onTap(ev); return; }
    if (mod === 'rhy' && (ev.key === ' ' || ev.key.length === 1)) { if (tag === 'BUTTON' && ev.key === ' ' && ev.target.id !== 'tapPad') return; ev.preventDefault(); ensureAudio(); onTap(ev); return; }
    if (MODS[mod] && MODS[mod].kit && KIT_KEYS[ev.key.toLowerCase()]) { ev.preventDefault(); ensureAudio(); onHit(KIT_KEYS[ev.key.toLowerCase()], tapAudioTime(ev), 'key'); return; }
    if (mod === 'ear' && task && task.choices && /^[1-9]$/.test(ev.key)) { const id = task.choices[+ev.key - 1]; if (id) answer(id, 'computer-key'); return; }
    if (mod === 'kbd' && PCKEYS[ev.key.toLowerCase()] !== undefined) { ev.preventDefault(); ensureAudio(); const m = PCKEYS[ev.key.toLowerCase()]; noteState.noteOn('computer-key', 0, m); tone(m, now() + 0.01, 0.5, 0.15); onNote(m, true, 'computer-key'); }
  });
  // The keydown above has no matching note-off, so a computer key held down
  // while the browser drops the key event (alt-tab away mid-press is the
  // common way) never released it -- noteState is the same held-note ledger
  // MIDI note-off, window blur and tab-hidden already clear into.
  document.addEventListener('keyup', ev => { if (mod === 'kbd' && PCKEYS[ev.key.toLowerCase()] !== undefined) { const m = PCKEYS[ev.key.toLowerCase()]; noteState.noteOff('computer-key', 0, m); onNoteOff(m, 'computer-key'); } });
  cv.addEventListener('pointerdown', ev => { const r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) * cv.width / r.width, y = (ev.clientY - r.top) * cv.height / r.height; ensureAudio(); if (MODS[mod] && MODS[mod].kit && kitBox) { const p = pieceAt(x, y, kitBox, DB.prefs.kit, requiredKitPieces()); if (p) onHit(p, tapAudioTime(ev), 'click'); } if (mod === 'kbd') { const k = keyRects.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); if (k) { tone(k.m, now() + 0.01, 0.5, 0.15); onNote(k.m, true, 'screen'); } } if (mod === 'tuner') { const play = playRects.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); if (play) { tone(play.m, now() + 0.02, 1.6, 0.2); return; } const row = rowRects.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); if (row) tunerLock = tunerLock === row.idx ? null : row.idx; } });
  // item 3 (Wave W, w-fixes): keyboard path onto the same canvas piano -- arrow keys move the focus cursor, Enter/Space plays the focused key.
  cv.addEventListener('keydown', ev => { if (mod !== 'kbd') return; const order = kbdOrder(); if (!order.length) return; if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') { ev.preventDefault(); kbdFocusIdx = Math.min(order.length - 1, kbdFocusIdx + 1); } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') { ev.preventDefault(); kbdFocusIdx = Math.max(0, kbdFocusIdx - 1); } else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); const k = order[Math.min(kbdFocusIdx, order.length - 1)]; if (k) { ensureAudio(); tone(k.m, now() + 0.01, 0.5, 0.15); onNote(k.m, true, 'screen'); } } });
  $('tapPad').addEventListener('pointerdown', ev => { ev.preventDefault(); ensureAudio(); onTap(ev); });
  $('replayBtn').addEventListener('click', function () { this.blur(); if (task && !task.done) { playRef(task); lastInputAt = now(); } });
  $('showMeBtn').addEventListener('click', function () { this.blur(); const e = cur(); if (!task || task.done || !e) return; if (!e.failed && !e.helped) { e.helped = true; e.reveal = true; } say('Shown. This one is help, not a test: no credit and no penalty.', ''); refreshPrompt(); });
  $('kbdLower').addEventListener('click', function () { if (kbdZoom) kbdWinIdx = Math.max(0, kbdZoom.idx - (kbdZoom.n - 1)); draw(); }); // F18: slide the zoomed phone keyboard
  $('kbdHigher').addEventListener('click', function () { if (kbdZoom) kbdWinIdx = Math.min(KBD_WHITES.length - kbdZoom.n, kbdZoom.idx + (kbdZoom.n - 1)); draw(); });
  $('playBtn').addEventListener('click', function () { this.blur(); if (!sess) startAfterMic(); else if (paused) resume(); else takeBreak('user'); });
  $('endBtn').addEventListener('click', function () { this.blur(); endOrWin(); });
  $('winBtn').addEventListener('click', () => { if (!sess) return; const id = winCandidate(); if (!id) { endSession(); return; } sess.winId = id; resume(); coach(t('coach.winGo', { name: inf(id).short })); }); $('endBtn2').addEventListener('click', endSession); $('backBtn').addEventListener('click', resume);
  $('snoozeBtn').addEventListener('click', () => { sess.snoozeUntil = Date.now() + 5 * 60000; sess.tiredFor = 0; S.ready = Math.min(S.ready, 0.6); pauseInfo = { at: Date.now(), secs: 0 }; resume(); coach('Five more minutes, then I will ask again. I have eased off the pace meanwhile.'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) takeBreak('hidden'); if (document.hidden) { flushSave(); releaseNotes(); runTeardown('hidden'); } else { audioParked = false; refreshModelClock(); resumeAudio(); ioRefresh(); } wakeLock.handleVisibilityChange(document); });
  // A hidden tab is a pause the learner might return to; pagehide (real tab
  // close, navigation, reload) never comes back, so it gets the same
  // teardown -- a hidden tab that goes straight to being closed must not
  // leave the mic/AudioContext running just because visibilitychange already
  // ran once. runTeardown() is idempotent (each stopper is a no-op once
  // already run), so a hidden tab that is THEN closed safely runs it twice.
  // Kept next to this listener rather than in the flushSave/writeDB pagehide
  // wiring above, which an unrelated unit also edits.
  window.addEventListener('pagehide', () => { audioParked = true; runTeardown('pagehide'); });
  // now() is actx.currentTime, so a context the teardown stopper suspended
  // above freezes the app clock solid -- nextTaskAt, scheduled against that
  // frozen now(), can never become due again. The visible branch above
  // covers a plain tab switch; a bfcache restore (Back/Forward Cache) instead
  // fires pageshow with persisted:true and NO visibilitychange at all on some
  // browsers, so resumeAudio() (a no-op unless actx exists and is suspended)
  // needs its own call here too, or a learner returning from history
  // navigation gets the same frozen clock this whole fix exists to prevent.
  window.addEventListener('pageshow', ev => { if (ev.persisted) { audioParked = false; resumeAudio(); } });
  // A held note has no way to send its own note-off once the window itself
  // loses focus (alt-tab, another app grabbing the keyboard) -- release
  // everything noteState is holding rather than leave a phantom note "held"
  // until some later, unrelated message happens to clear that same pitch.
  window.addEventListener('blur', () => releaseNotes());
  function jump(dl) { const nl = Math.max(1, S.level + dl); if (nl === S.level) { coach('You are already on level 1: ' + D().name + '. That is the easiest level.'); return; } S.level = nl; S.ready = 0.3; task = null; say(''); coach((dl < 0 ? 'Moved down' : 'Skipped ahead') + ' to level ' + S.level + ': ' + D().name + '.'); save(); if (mod === 'kbd') renderOpts(); showAll(); }
  $('easierBtn').addEventListener('click', function () { this.blur(); jump(-1); }); $('harderBtn').addEventListener('click', function () { this.blur(); jump(1); });
  $('resetBtn').addEventListener('click', function () { this.blur(); if (!confirm(t('reset.confirm', { name: MODS[mod].name }))) return; if (sess) endSession(); DB.mods[mod] = S = freshModel(); recent = []; streak = 0; coach(t('reset.progressCleared', { name: MODS[mod].name })); save(); showAll(); });
  $('optNames').addEventListener('change', function () { DB.prefs.names = this.checked; save(); renderOpts(); }); // the practice Show labels own up to names off
  $('optStand').addEventListener('change', function () { DB.prefs.stand = this.checked; save(); applyStand(); }); // F8: the prompt reads 1.5x while practising (styles.css body.practising.stand)
  // Theme J1: 'system' removes the attribute so styles.css's own
  // prefers-color-scheme media query decides; 'light'/'dark' pin it,
  // overriding the OS setting either way (see src/styles.css).
  function applyTheme(t) { if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); }
  $('optTheme').addEventListener('change', function () { DB.prefs.theme = this.value; applyTheme(this.value); applyAccent(); save(); });
  // The idle coach line was written in the old language; rewrite it (only it: a live session's line is left as is).
  function applyNoteNaming() { DB.prefs.noteNaming = { system: $('optNoteSystem').value, accidentals: $('optAccidentals').value }; setNoteNaming(DB.prefs.noteNaming); save(); showAll(); }
  $('optA4').addEventListener('change', function () { DB.prefs.a4 = sanitizeA4(Number(this.value)); setReferencePitch(DB.prefs.a4); this.value = DB.prefs.a4; save(); });
  $('optNoteSystem').addEventListener('change', applyNoteNaming); $('optAccidentals').addEventListener('change', applyNoteNaming);

  function setMod(m) {
    if (sess) endSession(); mod = m; if (micStream && !(TOOLS[m] || (MODS[m] && /^(pluck|sustain|mic)/.test(MODS[m].input)))) { const pm = $('practiceMeter'); if (pm) pm.hidden = true; micStream.getTracks().forEach(t => t.stop()); micStream = null; micReady = false; micGen++; } if (MODS[m]) { S = DB.mods[m]; DB.prefs.mod = m; } customOn = false; grooveOn = false; groove = null; task = null; bar = null; heard = null; cap.on = false; if (m === 'tuner' && !tunerPicked && TUNINGS[DB.prefs.mod] && DB.prefs.mod !== 'chrom') tunerKind = DB.prefs.mod; tunerState = null; tunerLock = null; diagInputFrames = []; diagLastState = null; $('tuneDrift').hidden = true;
    if (pitchWorkletNode && MODS[m] && MODS[m].fmin && MODS[m].fmax) { lastWorkletRangeSent = { fmin: MODS[m].fmin, fmax: MODS[m].fmax }; pitchWorkletNode.port.postMessage({ type: 'range', fmin: MODS[m].fmin, fmax: MODS[m].fmax }); }
    if (pitchWorkletNode && actx) { const neededFrameSize = frameSizeForInstrument(instrumentById[m], actx.sampleRate); if (neededFrameSize !== lastWorkletFrameSize) { lastWorkletFrameSize = neededFrameSize; pitchWorkletNode.port.postMessage({ type: 'frameSize', frameSize: neededFrameSize }); } }
    document.querySelectorAll('#picker button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mod === m && (instrumentChosen || !booting)))); // at first boot nothing is picked, so nothing claims to be pressed
    updateNavInstrumentLabel(); cv.classList.toggle('kit', !!(MODS[m] && MODS[m].kit)); cv.classList.toggle('tuner', m === 'tuner');
    // U2: a returning learner whose saved mod is a variant (e.g.
    // 'ukulele-low-g') lands with that variant's family disclosure already
    // open and the variant itself pressed, mirroring the toolsGroup line
    // above -- never with the variant hidden and only the parent visible.
    if (VARIANT_PARENTS[m]) { const variantGroup = document.querySelector('.picker-variant-group[data-mod-group="' + VARIANT_PARENTS[m] + '"] .variant-toggle'); if (variantGroup) variantGroup.open = true; }
    // R10 P4: the idle stage used to restate the just-picked instrument/tool
    // name here in giant uppercase display type -- a near-illegible dark-on-
    // dark ghost sitting over the stage background that read as a rendering
    // glitch, and purely redundant with the picker button already showing
    // pressed. The canvas's own "PRESS START" and the picker's pressed state
    // are enough; #prompt stays empty until a real exercise names one.
    $('prompt').textContent = ''; $('hint').textContent = ''; $('choices').hidden = true; say(''); if (MODS[m]) coach(idleCoachLine());
    renderOpts(); ioRefresh(); showAll(); if (!booting) instrumentChosen = true; if (instrumentChosen) { revealStage(); save(); }
    refreshTuneFirst(); refreshInputProof(); refreshKitAsk();
  }
  // Two visual tiers inside the one #picker container (kept as a single id
  // so every existing `#picker button` selector -- setMod's aria-pressed
  // sync, openPanel's cross-picker clearing -- still finds every button with
  // no change there): real instruments render straight into #picker as
  // before, most prominent; TOOLS (Tuner, Capture a melody), the two
  // pseudo-mods that read as tools to a learner rather than instruments to
  // pick up (TOOL_MOD_IDS: 'ear', 'rhy'), and the four panel tools
  // (PANEL_TOOL_IDS: Ear training, How to play it, Music theory, Metronome) render into
  // a quieter nested .picker-tools group instead. P2b-3: this group is a
  // plain, always-visible group now, not a shut-by-default <details> -- once
  // the instrument sheet itself is open (setInstrumentSheetOpen), everything
  // inside it, tools included, is visible with no second disclosure to find.
  function buildPickerButton(m, o) { const b = document.createElement('button'); b.type = 'button'; b.dataset.mod = m; b.style.setProperty('--c', o.color); b.setAttribute('aria-pressed', 'false'); b.appendChild(document.createTextNode(o.name)); const sm = document.createElement('small'); sm.textContent = o.tag; b.appendChild(sm); if (instrumentById[m]) { const chip = document.createElement('span'); chip.className = 'cap-chip'; chip.textContent = capabilityChipKeys(capabilityFor(instrumentById[m])).map(k => t(k)).join(' · '); b.appendChild(chip); } b.addEventListener('click', () => { b.blur(); closePanel(); pickerAsSheet = true; setMod(m); setInstrumentSheetOpen(false); if (document.activeElement === document.body) focusNavInstrument(); }); return b; }
  // A panel tool button (Ear training / How to play it / Music theory)
  // shares buildPickerButton's look (--c colour dot, <small> tag line) but
  // opens a registered panel instead of selecting a mod, and shuts the
  // instrument sheet on click exactly like picking an instrument does --
  // both leave the learner looking at what they just chose, not an empty
  // sheet still hanging open behind it.
  function buildPanelToolButton(p) { const b = document.createElement('button'); b.type = 'button'; b.dataset.panel = p.id; b.style.setProperty('--c', p.color || '#93a0bd'); b.setAttribute('aria-pressed', 'false'); b.appendChild(document.createTextNode(p.name)); const sm = document.createElement('small'); sm.textContent = p.tag || ''; b.appendChild(sm); b.addEventListener('click', () => { b.blur(); openPanel(p.id); setInstrumentSheetOpen(false); focusPanelHeading(); }); return b; }
  // U2: children[parentId] lists the variant ids grouped under it, built
  // from VARIANT_PARENTS rather than a second hand-written map, so the two
  // stay impossible to drift apart.
  function variantChildrenByParent() { const out = {}; Object.keys(VARIANT_PARENTS).forEach(v => { const p = VARIANT_PARENTS[v]; (out[p] = out[p] || []).push(v); }); return out; }
  // P2b-1: reads the currently-pressed instrument button's own label
  // straight out of the real DOM (rather than a second `mod`/`MODS[mod]`
  // lookup that could drift from what setMod() actually marked pressed) and
  // writes it into the nav Instrument button, e.g. "Instrument: Guitar".
  // The one way to change instrument now: replaces the old collapsed
  // "<Instrument> — change instrument" summary line inside the picker
  // itself with a single always-visible nav control. A no-op before
  // setMod()'s first call finishes marking a button pressed.
  function updateNavInstrumentLabel() {
    const btn = $('navInstrument'); if (!btn) return;
    // A fresh profile has SOME mod pressed (setMod(mod) always runs at boot,
    // on the model default) even though nothing has genuinely been chosen
    // yet -- pickerAsSheet, not "is anything pressed", is what tells a
    // first-time visitor ("Choose an instrument") apart from a real choice
    // ("Instrument: <name>"), same distinction hasSavedMod always drew.
    const pressed = pickerAsSheet && document.querySelector('#picker button[aria-pressed="true"]');
    btn.textContent = pressed ? t('nav.instrument', { name: pressed.firstChild.textContent }) : t('nav.chooseInstrument');
  }
  // Toggled by the nav Instrument button (routeTo('instrument')) and by
  // buildPickerButton's own click handler, which always shuts the sheet
  // again once a real choice is made -- never touches aria-current, since
  // the instrument sheet is not one of the nav's three destinations.
  function setInstrumentSheetOpen(open) {
    const box = $('picker'); if (box) box.hidden = !open;
    const btn = $('navInstrument'); if (btn) btn.setAttribute('aria-expanded', String(open));
  }
  // Closing the sheet hides the button that had focus, which would drop focus to <body>: put it on the nav Instrument button (where the sheet opened from) instead.
  function focusNavInstrument() { const b = $('navInstrument'); if (b) b.focus(); }
  // A tool panel (Ear training / How to play it / Music theory) opened from the sheet announces itself the way the nav screens do (F2): focus lands on its heading.
  function focusPanelHeading() { const h = $('panelHost').querySelector('h2'); if (h) { if (!h.hasAttribute('tabindex')) h.tabIndex = -1; h.focus(); } else focusNavInstrument(); }
  function buildPicker() {
    const box = $('picker'), instrumentIds = MOD_IDS.filter(m => TOOL_MOD_IDS.indexOf(m) < 0), toolIds = TOOL_MOD_IDS.concat(Object.keys(TOOLS)), children = variantChildrenByParent();
    // Escape closes the sheet from anywhere inside it and puts focus back on the nav Instrument button (the other dismissible surfaces -- panels, the break card -- already do).
    if (!box.dataset.escWired) box.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !ev.defaultPrevented && !box.hidden) { ev.preventDefault(); setInstrumentSheetOpen(false); focusNavInstrument(); } });
    box.dataset.escWired = '1';
    // Each variant family renders as ONE top-level control (the parent
    // button, always visible and independently selectable -- e.g. "Ukulele"
    // still reaches mod 'uke') plus a quiet <details> disclosure beside it
    // holding the variant buttons, shut by default so the ten real
    // instrument choices stay the thing a learner sees first. A variant id
    // is skipped from the flat top-level loop entirely (VARIANT_PARENTS[m]
    // check) -- it only ever renders inside its family's disclosure.
    //
    // P2b-1: the row itself always renders straight into #picker now --
    // #picker IS the chooser sheet the nav Instrument button opens and
    // shuts (setInstrumentSheetOpen()), so there is exactly one disclosure
    // controlling visibility, not the old #picker-always-visible plus a
    // second <details>#pickerCollapse nested inside it for a returning
    // learner. Which state the sheet starts in (shut for a returning
    // learner, open for a first-time visitor) is decided once at boot from
    // hasSavedMod, see the setInstrumentSheetOpen() call in the boot
    // sequence below.
    instrumentIds.filter(m => !VARIANT_PARENTS[m]).forEach(m => {
      const kids = children[m];
      if (!kids) { box.appendChild(buildPickerButton(m, MODS[m])); return; }
      const group = document.createElement('span'); group.className = 'picker-variant-group'; group.dataset.modGroup = m;
      group.appendChild(buildPickerButton(m, MODS[m]));
      const toggle = document.createElement('details'); toggle.className = 'variant-toggle';
      // Same "build the label from the data" rule as the tools summary
      // below: naming the variants by hand would go stale the first time
      // one is renamed or a third is added.
      const summary = document.createElement('summary'); const full = t('picker.variants') + ' ' + kids.map(v => MODS[v].name).join(', '); const fullSpan = document.createElement('span'); fullSpan.className = 'variant-full'; fullSpan.textContent = full; const moreSpan = document.createElement('span'); moreSpan.className = 'variant-more'; const moreSeen = document.createElement('span'); moreSeen.setAttribute('aria-hidden', 'true'); moreSeen.textContent = t('picker.more'); const moreName = document.createElement('span'); moreName.className = 'visually-hidden'; moreName.textContent = t('picker.moreFor', { instrument: MODS[m].name }); moreSpan.append(moreSeen, moreName); summary.append(fullSpan, moreSpan); summary.title = full; toggle.appendChild(summary); // phone: CSS shows the short "More…" chip instead of the clipped list
      const list = document.createElement('div'); list.className = 'variant-buttons';
      kids.forEach(v => list.appendChild(buildPickerButton(v, MODS[v])));
      toggle.appendChild(list);
      if (kids.indexOf(mod) >= 0) toggle.open = true;
      group.appendChild(toggle);
      box.appendChild(group);
    });
    // P2b-3: a plain labelled group, not a <details> -- always visible the
    // moment the instrument sheet itself is open, no second disclosure a
    // learner has to find. Tuner/Capture a melody/Interval drill/Rhythm
    // (toolIds) plus the four panel tools (PANEL_TOOL_IDS -- Ear training,
    // How to play it, Music theory, Metronome) all live here now.
    const toolsGroup = document.createElement('div'); toolsGroup.className = 'picker-tools'; toolsGroup.id = 'pickerTools'; toolsGroup.setAttribute('role', 'group'); toolsGroup.setAttribute('aria-labelledby', 'pickerToolsLabel');
    const label = document.createElement('span'); label.id = 'pickerToolsLabel'; label.className = 'picker-tools-label'; label.textContent = t('picker.tools'); toolsGroup.appendChild(label);
    toolIds.forEach(m => toolsGroup.appendChild(buildPickerButton(m, MODS[m] || TOOLS[m])));
    PANEL_TOOL_IDS.forEach(id => { const p = panels.list().find(pp => pp.id === id); if (p) toolsGroup.appendChild(buildPanelToolButton(p)); });
    box.appendChild(toolsGroup);
  }
  // The tuner tool knows which instrument's open strings it is listening
  // for (tunerKind); the melody-capture tool deliberately does not (it hears
  // anything sung, hummed, whistled or played), so it keeps the generic
  // fallback range -- see src/audio/range.js.
  setInterval(() => { if (!TOOLS[mod] || !micReady || !anTime) return; const buf = new Float32Array(anTime.fftSize); anTime.getFloatTimeDomainData(buf); const toolRange = mod === 'tuner' ? rangeForInstrument(instrumentById[tunerKind]) : FALLBACK_RANGE; const r = yin(buf, actx.sampleRate, toolRange.fmin, toolRange.fmax, gates.pitch), fr = { rms: r.rms, freq: r.freq && r.clarity > 0.8 ? r.freq : 0 }; if (r.rms > AUDIO_HEARD_RMS_FLOOR) audioHeardTicks++; if (fr.freq) fr.midi = fmidi(fr.freq); meterUpdate(fr.rms); toolPitch(fr, 0.05); }, 50);

  // ---------- backups: a downloadable copy of the whole DB, plus the saved song library
  // (E9: db.v now feeds migrateDB; song library shares the exact store learn/songs/editor
  // panels use, same fallback-to-memory pattern as src/ui/learn.js:92-93) ----------
  // A new version never interrupts practice: the notice waits for the session to end.
  let updateWaiting = false;
  function applyStand() { $('optStand').checked = DB.prefs.stand; document.body.classList.toggle('stand', DB.prefs.stand); }
  function showUpdateIfIdle() { if (updateWaiting && !document.body.classList.contains('practising')) $('updateReady').hidden = false; }
  // `copy` (the kept unreadable text) is passed only by the start-up notice; every other call hides the save-the-copy button.
  let unreadableCopy = null;
  function showBackupNudge(text, copy) { $('backupNudgeText').textContent = text; unreadableCopy = typeof copy === 'string' && copy ? copy : null; $('backupNudgeSaveCopy').hidden = unreadableCopy === null; $('backupNudge').hidden = false; }
  function saveUnreadableCopy() {
    if (unreadableCopy === null) return;
    const blob = new Blob([unreadableCopy], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'band-coach-unreadable-progress.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    coach(t('backup.unreadableSaved'));
  }
  function noteBackupMade(t) { lastBackupAt = t; try { localStorage.setItem(BACKUP_AT_KEY, String(t)); } catch (e) {} }
  function backupLibrary() { try { return createLibrary(indexedDbStore(indexedDB, APP_NAMES.songsDb)); } catch (e) { return createLibrary(memoryStore()); } }
  // Songs' backing recordings (src/song/backing-store.js), in a backup only when the learner ticks the box.
  function backupBackings() { try { return createBackingStore(indexedDbStore(indexedDB, BACKING_DB)); } catch (e) { return createBackingStore(memoryStore()); } }
  async function doExportProgress() {
    const includeBackings = !!($('backupIncludeBackings') && $('backupIncludeBackings').checked);
    return exportBackup({ library: backupLibrary, exportProgressFile, db: DB, appVersion: APP_VERSION, now: Date.now, backings: backupBackings, includeBackings, maxBytes: MAX_IMPORT_BYTES });
  }
  async function saveBackup() {
    const env = await doExportProgress();
    const blob = new Blob([JSON.stringify(env)], { type: 'application/json' });
    const outcome = backupSaveOutcome(env, blob.size, MAX_IMPORT_BYTES);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'band-coach-progress.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (outcome.counted) { noteBackupMade(Date.now()); $('backupNudge').hidden = true; }
    coach(t(outcome.messageId, outcome.params));
  }
  async function doImportProgress(textOrChecked) {
    const r = await restoreBackup(textOrChecked, { library: backupLibrary, backings: backupBackings, importProgressFile, en, applyProfile, writeDB,
      // The profile as it is now, current instrument included, so Undo can put it back.
      snapshot: () => { if (MODS[mod]) DB.mods[mod] = S = sanitizeModel(mod, S, modelNow); return JSON.parse(JSON.stringify(DB)); } });
    if (r.undo) { restoreUndoProfile = r.undo; $('restoreUndo').hidden = false; }
    coach(t(r.say.id, r.say.params));
    return r.ret;
  }
  // Replaces DB, prefs, theme and mod with a restored (or un-restored) profile. The measured latency belongs to this device, so it is kept.
  function applyProfile(db) {
    const priorLatencyMs = DB && DB.latencyMs;
    modelNow = Date.now(); DB = sanitizeDB(db, undefined, modelNow); DB.latencyMs = num(priorLatencyMs, DB.latencyMs, 0, 300); if (!Array.isArray(DB.custom)) DB.custom = [];
    $('optNames').checked = DB.prefs.names; applyStand(); $('optTheme').value = DB.prefs.theme; applyTheme(DB.prefs.theme); applyLocale(DB.prefs.locale); setNoteNaming(DB.prefs.noteNaming); setReferencePitch(DB.prefs.a4); $('optNoteSystem').value = DB.prefs.noteNaming.system; $('optAccidentals').value = DB.prefs.noteNaming.accidentals; $('optA4').value = DB.prefs.a4; setMod(DB.prefs.mod);
  }
  let restoreUndoProfile = null;
  $('restoreUndoBtn').addEventListener('click', () => {
    if (!restoreUndoProfile) return;
    const db = restoreUndoProfile; restoreUndoProfile = null; $('restoreUndo').hidden = true;
    applyProfile(db);
    coach(writeDB() ? t('backup.undone') : t('storage.saveFailed'));
  });
  $('eraseAllBtn').addEventListener('click', function () { this.blur(); if (!confirm(t('erase.confirm'))) return; if (sess) endSession(); erasing = true; if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; } eraseAll({ storage: store.storage, session: window.sessionStorage, indexedDB: window.indexedDB, caches: window.caches }).then(r => { if (r.ok) location.reload(); else { erasing = false; coach(t("erase.partial")); } }); });
  $('backupSaveBtn').addEventListener('click', function () { this.blur(); saveBackup(); });
  function restoreQuestion(exportedAt) {
    if (exportedAt == null) return t('backup.confirmRestore');
    let date; try { date = new Date(exportedAt).toLocaleDateString(DB.prefs.locale, { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) { return t('backup.confirmRestore'); }
    return t('backup.confirmRestoreDated', { date });
  }
  $('backupRestoreInput').addEventListener('change', function () {
    const file = this.files && this.files[0]; this.value = '';
    if (!file) return;
    if (checkFileSize(file, 'backup')) { coach(t('backup.err.tooLarge')); return; } // before a FileReader is built
    const reader = new FileReader();
    // Check the file before asking: a file that is not a backup is refused with the reason, and the "replace your progress" confirm is only raised for one that can be restored.
    reader.onload = () => { const text = String(reader.result), check = importProgressFile(text); if (!check.ok) { coach(t(check.errorId)); return; } if (confirm(restoreQuestion(check.exportedAt))) doImportProgress(check); };
    reader.onerror = () => coach(t('backup.readError'));
    reader.readAsText(file);
  });
  $('backupNudgeSaveCopy').addEventListener('click', saveUnreadableCopy);
  $('backupNudgeDismiss').addEventListener('click', () => { $('backupNudge').hidden = true; });
  $('updateReload').addEventListener('click', () => location.reload());
  // The preview of main (src/core/app-names.js) never offers an update: its worker serves the
  // newest preview on each load, and the released copy is not an update to it.
  if (!PREVIEW) { try { watchForUpdate(navigator.serviceWorker, () => { updateWaiting = true; showUpdateIfIdle(); }); } catch (e) { /* no service worker here */ } }
  // The preview says so on every screen: a fixed label that takes no taps, first in the page for a screen reader.
  if (PREVIEW) {
    const badge = document.createElement('div'); badge.id = 'previewBadge'; badge.className = 'preview-badge'; badge.setAttribute('role', 'note');
    badge.textContent = 'PREVIEW: test copy, not the release';
    document.body.insertBefore(badge, document.body.firstChild); document.body.classList.add('is-preview');
    $('updateCheckBtn').hidden = true; $('updateCheckResult').hidden = true;
  }
  // The Run sheet (src/ui/run-sheet.js): preview and test builds only. The build flag is tested here itself, not through PREVIEW, so a release build drops this call and the bundler drops the module with it (tests/release/run-sheet-excluded.test.mjs).
  /* global __PREVIEW__ */
  if (typeof __PREVIEW__ !== 'undefined' && __PREVIEW__ === true) mountRunSheet({ kit: () => DB.prefs.kit, midiPorts: () => midiPorts.map(p => p.name), midiAccess: () => midiAccessP, connectMidi: () => { ensureAudio(); connectMidi(); }, openKitSetup, micReady: () => micReady, openMic: () => { ensureAudio(); return openMic(); }, songsChanged: () => { if (panels.current() === 'songs') panels.close(); }, openDrumSong: id => { if (mod !== 'drum-kit') setMod('drum-kit'); requestOpenSong(panelApi, id, undefined, 'drum-kit'); openPanel('songs'); } });
  // F16: the hosted copy offers Install when the browser allows it (src/core/install-offer.js); the button sits at the foot of Settings so appearing moves no other control.
  const installOffer = watchForInstall(window, (ready) => { $('installBtn').hidden = !ready; });
  $('installBtn').addEventListener('click', () => { if (installOffer) installOffer.install().then(() => {}, () => {}); });
  // ---------- Copy diagnostics (src/core/diagnostics.js)
  $('diagCopyBtn').addEventListener('click', async () => {
    const text = buildDiagnostics({ version: APP_VERSION, userAgent: navigator.userAgent, errors: getErrors(), capabilities: { microphone: !!navigator.mediaDevices, midi: !!navigator.requestMIDIAccess, audioWorklet: !!window.AudioWorkletNode, songStorage: !!window.indexedDB } });
    const ok = await new Promise(r => r(navigator.clipboard.writeText(text))).then(() => true, () => false);
    $('diagCopyResult').textContent = t(ok ? 'diag.copied' : 'diag.manual'); $('diagCopyText').textContent = text; $('diagCopyText').hidden = false;
  });

  // ---------- check for updates: a file:// copy can never rewrite or replace itself (browser
  // security, not a missing feature), so the honest alternative is a button that ASKS and answers
  // in place -- never on load, on a timer, on focus, or otherwise unprompted (src/core/update-check.js
  // carries the comparison/fetch policy and is unit-tested on its own; this only wires the button).
  (function () {
    const updBtn = $('updateCheckBtn'), updResult = $('updateCheckResult');
    if (!updBtn || !updResult) return;
    function appendUpdateLink(href) {
      const a = document.createElement('a'); a.href = href; a.rel = 'noopener'; a.textContent = t('update.downloadLinkText'); updResult.appendChild(a);
    }
    // The note is network text: textContent only, never innerHTML.
    function appendUpdateNotes(notes) { if (typeof notes !== 'string' || !notes) return; const p = document.createElement('p'); p.className = 'update-notes'; p.textContent = t('update.whatsNew') + ' ' + notes; updResult.appendChild(p); }
    function renderUpdateResult(r) {
      updResult.textContent = '';
      if (r.status === 'dev') { updResult.textContent = t('update.devBuild', { version: DEV_VERSION }); return; }
      if (r.status === 'up-to-date') { updResult.textContent = t('update.upToDate', { version: r.latestVersion }); return; }
      if (r.status === 'behind') { updResult.textContent = t('update.behind', { version: r.latestVersion }); appendUpdateLink(r.downloadUrl); appendUpdateNotes(r.notes); return; }
      updResult.textContent = t('update.error'); appendUpdateLink(r.downloadUrl);
    }
    updBtn.addEventListener('click', function () {
      this.blur();
      if (updBtn.disabled) return; // a second press while one is in flight must not start another request
      updBtn.disabled = true; updResult.textContent = t('update.checking');
      checkForUpdate({ currentVersion: APP_VERSION, fetchImpl: typeof fetch === 'function' ? fetch : undefined })
        .then(renderUpdateResult, () => renderUpdateResult({ status: 'error', downloadUrl: FALLBACK_DOWNLOAD_URL }))
        .then(() => { updBtn.disabled = false; });
    });
  })();

  // ---------- feature panels (src/ui/panels.js): learn, songs, ear, theory, history, fingerings, play-along ----------
  // A panel unit registers ONE panel by replacing its own slot:panel line
  // below; everything it needs from the app goes through panelApi.
  const panels = createPanels({ onEscape: () => { closePanel(); const nb = $('navInstrument'); if (document.activeElement === document.body && nb) nb.focus(); } });
  const panelApi = {
    db: () => DB, save: save, mod: () => mod, setMod: m => { closePanel(); setMod(m); }, instrument: id => instrumentById[id || mod], windTransposition: () => { const k = WIND_KINDS[DB.prefs.wind || 'bb']; return k[2] === 'bass' ? 0 : k[1]; }, // wind: the learner's B flat/E flat/F choice (theory panel only; the shared record stays concert)
    audio: () => { ensureAudio(); return actx; }, openMic: openMic, analysers: () => ({ time: anTime, freq: anFreq }), gates: () => gates, midiConnected: () => midiPorts.length > 0, // a MIDI port is plugged in (Songs' drum kit stops counting the mic once it hears a real hit, and only while this holds)
    midiKitConnected: () => midiPortInputs.some(input => isMidiKit(DB.prefs.kit, { name: input.name, drumChannel: midiDrumInputs.has(input) })), // a connected port is a drum kit (learned pads or a channel-10 note): Songs builds the kit's steps for MIDI and stops counting unnamed mic onsets
    tone: tone, click: click, now: now, say: say, coach: coach, recordError: recordError, close: () => closePanel(),
    drum: (piece, at) => drumHit(piece, at),
    // openPanel(id): P2b-3, lets one panel open a sibling panel directly --
    // first user, the Songs panel's "Add a song" row (src/ui/songs.js),
    // opening Learn this/Record a tune/Play Along the same way a nav click
    // or a Tools-group panel button does.
    openPanel: id => openPanel(id),
    openKitSetup: () => openKitSetup(),
    // store(id): this panel's saved data, kept in DB.panels[id] (plain JSON, 256 KB max; see sanitizePanelData)
    store: id => ({ get: () => (DB.panels && DB.panels[id]) || null, set: obj => { if (!DB.panels) DB.panels = {}; DB.panels[id] = obj; save(); } }),
    // creditNote(instrumentId): a panel-judged correct note feeds THAT
    // instrument's streak and level-up path (e.g. a song practised on
    // guitar credits guitar even if keyboard is still showing on the main
    // screen), same as credit() does for a built-in drill (no session log
    // update, since no session runs while a panel is open). streak is
    // global UI state (the run of right answers behind the level-up check), so it always ticks;
    // evaluate() reads/writes the CURRENT mod's S and D() (its own level
    // thresholds), so it only runs when instrumentId is the mod actually
    // showing -- crediting a different instrument's readiness must not
    // silently level up whatever happens to be on screen.
    creditNote: (instrumentId) => {
      streak++;
      const id = MODS[instrumentId] ? instrumentId : mod;
      if (id === mod) { S.ready = clamp(S.ready + S.gain, 0, 1); evaluate(); }
      else { const other = DB.mods[id]; if (other) other.ready = clamp(other.ready + (other.gain || 0.05), 0, 1); }
      save();
    },
    // logSession(): see the logSession() helper near endSession() above --
    // lets a panel (a finished song lesson) leave its own row in DB.sessions.
    logSession: rec => logSession(rec),
    // logEvent(): see the logEvent() helper near logSession() above -- lets
    // a panel (a judged song step) leave its own row in DB.events.
    logEvent: ev => logEvent(ev),
    // midiProof(): live proof this page load has actually heard a MIDI byte
    // -- same test src/core/pathway.js's caller at startSession (2020) uses,
    // exposed here so a mounted panel (the keyboard pathway panel) can ask
    // the same question pathwayState needs without reaching past the API.
    midiProof: () => midiPortInputs.some(i => midiHeard.has(i)),
    // micProof(): the microphone is connected this page load -- the live
    // half of a mic instrument's first-week 'setup' step (F19).
    micProof: () => micReady,
    // midiOut: "Play it for me" (see midiOutPlay near handleMidiMessage) -- ready() is true only once the learner has picked a connected output.
    midiOut: { ready: () => !!midiOutSelected(), playing: () => midiOut.busy(), play: (song, partIndex, onEnd) => midiOutPlay(song, partIndex, onEnd), stop: () => midiOutStop() },
  };
  //
  //
  // slot:panel:w-songs
  registerSongs(panels);
  //
  registerEditor(panels);
  //
  //
  registerEar(panels);
  registerMetronome(panels);
  //
  //
  registerTheory(panels);
  //
  //
  registerHistory(panels);
  //
  //
  registerFingerings(panels);
  //
  //
  registerPlayalong(panels);
  //
  //
  registerPathway(panels);
  //
  //
  // slot:panel:w-fixes
  //
  //
  function openPanel(id) {
    if (sess) endSession(); task = null;
    document.querySelectorAll('#picker button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.panel === id)));
    $('settingsView').hidden = true; $('mainArea').hidden = true; $('panelHost').hidden = false; $('panelSay').textContent = ''; $('panelSay').hidden = false;
    try { panels.open(id, $('panelHost'), panelApi); } catch (e) { recordError('panel:' + id, e); say('That screen could not open.', 'no'); }
    updateNavState();
  }
  function closePanel() {
    $('settingsView').hidden = true;
    if (!panels.current()) { $('mainArea').hidden = false; updateNavState(); return; }
    panels.close(); $('panelHost').hidden = true; $('panelSay').hidden = true; $('mainArea').hidden = false;
    document.querySelectorAll('#picker button[data-panel]').forEach(b => b.setAttribute('aria-pressed', 'false'));
    updateNavState();
  }
  // P2b-2: Settings is a fourth real nav destination (unlike Instrument,
  // it claims aria-current) that shows #settingsView instead of a panel --
  // closePanel() first so any open panel (Songs/Progress/etc) is shut the
  // same way Practice shuts it, then #settingsView replaces #mainArea.
  // F10: once there is a logged session worth keeping, ask the browser not to clear it when space runs low (src/core/storage-keep.js); Settings reports the answer.
  function storageManager() { try { return navigator.storage; } catch (e) { return null; } }
  function askToKeep() { requestKeep(storageManager()).then(() => {}, () => {}); }
  function refreshKeepStatus() {
    const out = $('keepStatus');
    readKeep(storageManager()).then((r) => {
      if (!r) { out.hidden = true; return; }
      out.textContent = !r.kept ? t('settings.keepNo') : r.kb == null ? t('settings.keepYesNoSize') : t('settings.keepYes', { kb: r.kb });
      out.hidden = false;
    }, () => { out.hidden = true; });
  }
  // F16: how old this copy is, from the build date stamped into the file (src/core/copy-age.js); filled before the view shows, so nothing moves.
  function refreshCopyAge() {
    const out = $('copyAge'), meta = document.querySelector('meta[name="band-coach-built"]');
    const days = copyAgeDays(meta && meta.content, Date.now());
    out.hidden = days == null;
    if (days != null) out.textContent = days === 0 ? t('settings.copyAgeToday') : days === 1 ? t('settings.copyAgeOne') : t('settings.copyAge', { days });
  }
  function openSettings() {
    closePanel(); refreshKeepStatus(); refreshCopyAge();
    $('mainArea').hidden = true; $('panelHost').hidden = true; $('settingsView').hidden = false;
    updateNavState();
  }
  // P2a: maps the currently open panel (if any) onto one of the nav's three
  // destinations -- 'songs' and 'history' are the only panels with a nav
  // button of their own; any other open panel (theory, ear, a panel reached
  // only through the old picker) means no destination is "current", same as
  // a screen the nav doesn't know about.
  // P3-11: 'editor' (Edit notes) and 'playalong' (Play along) are reached
  // only from inside Songs, so they count as Songs too -- otherwise opening
  // either would make the nav go dark, which reads as "you left Songs"
  // even though there is no other screen to go "back" to.
  // The keyboard path panel is reached only from Practice's keyboard options, so it counts as Practice for the same reason.
  function navDestFor(panelId) { return panelId === 'pathway' ? 'practice' : (panelId === 'songs' || panelId === 'editor' || panelId === 'playalong') ? 'songs' : panelId === 'history' ? 'progress' : panelId ? null : 'practice'; }
  // P2b-2: Settings isn't a panel (panels.current() knows nothing about it),
  // so the nav's notion of "current" has to check #settingsView first.
  function currentDest() { return !$('settingsView').hidden ? 'settings' : navDestFor(panels.current()); }
  function updateNavState() {
    const dest = currentDest();
    document.querySelectorAll('#mainNav button[data-route]').forEach(b => { if (b.dataset.route === dest) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });    refreshKitAsk();
  }
  // routeTo() is the nav bar's only entry point: 'practice' closes whatever
  // panel is open, 'songs'/'progress' open the panel that destination maps
  // to. Re-pressing the destination already showing is a no-op guarded
  // BEFORE calling openPanel -- openPanel() unconditionally ends a running
  // session, so without this guard clicking Songs again while Songs is
  // already open would silently end the learner's session for nothing.
  // P2b-1: 'instrument' is not one of those three destinations -- it never
  // claims aria-current (navDestFor/updateNavState don't know it exists)
  // and never touches an open panel, closed or otherwise. It only flips
  // whether the chooser sheet (#picker) is shown, so a learner can open it
  // from any screen -- e.g. from Songs -- without losing their place.
  const NAV_PANEL_FOR = { songs: 'songs', progress: 'history' };
  // F2: routeTo() now reports whether it actually changed screen (true) or
  // hit one of its own no-op guards (false) -- buildNav()'s click handler
  // uses that to decide whether focus should move at all (see
  // focusDestination() below). Instrument always reports true: unlike the
  // other four destinations it has no "already there" guard, only open vs
  // shut, and both are a real, focus-worthy state change.
  function routeTo(dest) {
    if (dest === 'instrument') { setInstrumentSheetOpen($('picker').hidden); return true; }
    // P3-11: navDestFor() now maps editor/playalong onto 'songs' too, so
    // currentDest() === 'songs' while either is open -- the no-op guard
    // below would otherwise swallow "press Songs from Edit notes/Play
    // along" as if Songs were already showing. Only the actual songs panel
    // counts as "already there"; every other case (including re-pressing
    // Songs while Songs is open) still hits the guard unchanged.
    if (dest === 'songs' && panels.current() !== 'songs') { openPanel('songs'); return true; }
    // The keyboard path panel counts as Practice too (navDestFor), so pressing Practice there goes back to the exercise.
    if (dest === 'practice' && panels.current() === 'pathway') { closePanel(); return true; }
    if (dest === currentDest()) return false;
    if (dest === 'practice') { closePanel(); return true; }
    if (dest === 'settings') { openSettings(); return true; }
    const panelId = NAV_PANEL_FOR[dest]; if (!panelId) return false;
    openPanel(panelId); return true;
  }
  // F2: the heading each destination's own screen focuses once routeTo()
  // actually moves there -- 'practice' has no heading of its own inside
  // #mainArea (the stage is a live exercise display, not a titled screen),
  // so a genuine "Songs -> Practice" navigation leaves focus on the nav
  // button the browser already put it on for a real click/Enter/Space,
  // same as the no-op case below; that is an honest landing (you can see
  // and hear the exercise start), never a silent drop to <body>.
  const DEST_HEADING_ID = { songs: 'songsHeading', progress: 'historyHeading', settings: 'settingsTitle' };
  function focusDestination(dest, routed, navBtn) {
    if (!routed) return; // no-op guard: leave focus exactly where the press left it (the nav button)
    if (dest === 'instrument') { const h = $('pickerHeading'); if (!$('picker').hidden && h) h.focus(); else navBtn.focus(); return; }
    const h = $(DEST_HEADING_ID[dest]); if (h) h.focus();
  }
  function buildNav() {
    $('mainNav').setAttribute('aria-label', t('nav.label'));
    document.querySelectorAll('#mainNav button[data-route]').forEach(b => b.addEventListener('click', () => { focusDestination(b.dataset.route, routeTo(b.dataset.route), b); }));
    updateNavState();
  }
  // A boot step that throws used to leave a blank or half-wired page with no word to the learner; say so, with the error text, instead (and record it, so the error log, console and release gate see the failed boot too).
  try { loadDB(); applyLocale(DB.prefs.locale); if (!Array.isArray(DB.custom)) DB.custom = []; $('optNames').checked = DB.prefs.names; applyStand(); $('optTheme').value = DB.prefs.theme; applyTheme(DB.prefs.theme); $('optNoteSystem').value = DB.prefs.noteNaming.system; $('optAccidentals').value = DB.prefs.noteNaming.accidentals; $('optA4').value = DB.prefs.a4; buildPicker(); pickerAsSheet = hasSavedMod; instrumentChosen = hasSavedMod; setInstrumentSheetOpen(!hasSavedMod); buildNav(); setMod(mod); if (loadedCorrupt) { let kept = null; try { kept = store.storage.getItem(KEY + '.corrupt'); } catch (e) {} showBackupNudge(t('side.dataUnreadable'), kept); } booting = false; requestAnimationFrame(frame);
    if (store.blocked) { saveFailedShown = true; $('settingsSay').textContent = t('storage.saveFailed'); $('mainSay').textContent = t('storage.saveFailed'); }
  } catch (e) { recordError('boot', e); const p = document.createElement('div'); p.id = 'bootFailed'; p.setAttribute('role', 'alert'); p.style.cssText = 'padding:12px;margin:8px;border:2px solid #c0392b;background:#fff;color:#111'; p.textContent = t('boot.failed', { error: (e && e.message) || String(e) }); document.body.insertBefore(p, document.body.firstChild); }
  const hook = !__DEBUG_HOOK__ ? null : { state: () => S, db: () => DB, sess: () => sess, task: () => task, cur: cur, note: onNote, answer: answer, tap: onTap, bar: () => bar, playing: () => playing, setMod: setMod, testSource: testSource, heard: () => heard, yin: yin, cap: () => cap, tuner: () => tunerState, tunerLock: () => tunerLock, deaf: () => deafWindow.isDeaf(), deafUntil: () => deafWindow.until(), exportProgress: doExportProgress, importProgress: doImportProgress, audioNow: audioNow, modelNow: () => modelNow, plan: () => sessionPlan, planProgress: () => planProgress,
    // levelDef(): D() -- a test's seam onto a mix level's limit/bpm.
    levelDef: () => D() };
  // Debug-hook slots: replace ONLY your own line with
  //   if (__DEBUG_HOOK__) Object.assign(hook, { … });
  if (__DEBUG_HOOK__) Object.assign(hook, { errors: getErrors });
  // startWithoutMic(): a session on the frames a test injects, with no live mic (Start opens one first; the fake device's tone would mix in).
  if (__DEBUG_HOOK__) Object.assign(hook, { startWithoutMic: () => { instrumentChosen = true; revealStage(); startSession(); } });
  if (__DEBUG_HOOK__) Object.assign(hook, { pitchFrame: (fr, dt) => onPitch(fr, dt) });
  if (__DEBUG_HOOK__) Object.assign(hook, { testPluck: testPluck, pitchWorkletActive: () => !!pitchWorkletNode });
  if (__DEBUG_HOOK__) Object.assign(hook, { testDrumHit: testDrumHit, kitHit: onHit, beatCue: () => lastCue });
  //
  if (__DEBUG_HOOK__) Object.assign(hook, { gates: () => gates, calibrate: calibrateNoiseFloor, devices: () => micDevices, pitchWorkletGate: () => lastWorkletGateSent, monoRoute: () => lastMonoRoute,
    // Test-only seam (mic-gate-and-capture): drives the exact same
    // gatesFor()+applyGates() path calibrateNoiseFloor() uses, without the
    // real 3-second quiet-room listen -- lets a characterization test set a
    // known noise floor deterministically and assert on the worklet's own
    // behaviour (whether a quiet frame's pitch reaches the page), not on
    // fabricating a pass.
    setNoiseFloorForTest: floor => { DB.prefs.noiseFloor = floor; applyGates(gatesFor(floor)); save(); } });
  if (__DEBUG_HOOK__) Object.assign(hook, { micOpen: () => micReady, audioExists: () => !!actx, audioSuspended: () => !!(actx && actx.state === 'suspended'), teardownRuns: () => teardownRunCount });
  if (__DEBUG_HOOK__) Object.assign(hook, { pitchClocks: () => [lastPitchAt, lastWorkletPitchAt] });
  //
  if (__DEBUG_HOOK__) Object.assign(hook, { judgeChord: judgeChord, chroma: chroma });
  if (__DEBUG_HOOK__) Object.assign(hook, { groove: () => groove, grooveLast: () => grooveLast, grooveBpm: () => S.grooveBpm, grooveOn: v => { grooveOn = !!v; task = null; groove = null; }, grooveInject: (midi, atAudioTime) => { const fire = () => { if (audioNow() >= atAudioTime) onNote(midi, true); else setTimeout(fire, 4); }; fire(); } });
  //
  if (__DEBUG_HOOK__) Object.assign(hook, { fretView: () => fretViewLast, stageCue: stageCue, inf: inf, refreshPrompt: refreshPrompt });
  if (__DEBUG_HOOK__) Object.assign(hook, { kbdTarget: () => kbdTargetDbg });
  if (__DEBUG_HOOK__) Object.assign(hook, { showMe: () => $('showMeBtn').click() });
  //
  if (__DEBUG_HOOK__) Object.assign(hook, { midi: () => ({ on: midiOn, ports: midiPorts, log: midiLog.slice(), held: Array.from(realMidiHeld), doubled: midiDoubled }), heldNotes: () => noteState.heldPitches() });
  //
  // slot:hook:rhythm-vocab
  //
  if (__DEBUG_HOOK__) Object.assign(hook, { lastStaff: () => lastStaff, setNotate: v => { DB.prefs.notate[mod] = v; save(); } });
  // slot:hook:notation-wire
  //
  // slot:hook:a11y
  if (__DEBUG_HOOK__) Object.assign(hook, { reducedMotion: () => reducedMotion });
  if (__DEBUG_HOOK__) Object.assign(hook, { panels: () => panels.list().map(p => p.id), openPanel: openPanel, closePanel: closePanel, panelOpen: () => panels.current(), registerPanel: def => panels.register(def) });
  //
  //
  // slot:hook:w-songs
  if (__DEBUG_HOOK__) Object.assign(hook, { songsNote: forwardSongNote, songsNoteAt: forwardSongNoteAt, songsRecordStart: songsRecordStartSec });
  if (__DEBUG_HOOK__) Object.assign(hook, { songsStrumAt: songsStrumAt }); // strum-along: a chroma frame (+ strum) at an offset into the current try
  //
  // P3-12: the recording debug seams now live in the Songs record door
  // (src/ui/songs/record-door.js), not the editor panel; the hook's own
  // names (editorSetFrames/editorRecording) are unchanged so tests change
  // little.
  if (__DEBUG_HOOK__) Object.assign(hook, { editorSetFrames: __editorSetDebugFrames, editorSong: __getDebugSong, editorRecording: __editorIsRecording });
  //
  //
  if (__DEBUG_HOOK__) Object.assign(hook, { ear: __earTestHook });
  //
  //
  if (__DEBUG_HOOK__) Object.assign(hook, { theoryCurrentQuestion: theoryCurrentQuestion });
  //
  //
  // slot:hook:w-history
  //
  //
  // slot:hook:w-fingerings
  //
  //
  // slot:hook:w-playalong
  //
  //
  if (__DEBUG_HOOK__) Object.assign(hook, { flash: () => ({ bad: flashBad, good: flashGood }), pitchWorkletRange: () => lastWorkletRangeSent, pitchWorkletFrameSize: () => lastWorkletFrameSize, kbdFocus: kbdFocusInfo });
  // item B2 (Wave kbd): the raw keyRects the last frame drew, for a test to
  // check row grouping, hit-rect size and hand marks without guessing the
  // layout formula itself.
  if (__DEBUG_HOOK__) Object.assign(hook, { kbdRange: () => kbdRange(), kbdKeys: () => keyRects.map(k => ({ m: k.m, x: k.x, y: k.y, w: k.w, h: k.h, black: k.black, row: k.row, hand: k.hand, mark: k.mark })) });
  // item D2 (Wave kbd): the full-keyboard overview drawKbdOverview() set last
  // frame, or null when nothing drew one (non-kbd mods) -- a deep-cloned
  // snapshot, same as kbdKeys(), so a test can hold one frame's value past
  // the next draw() without it changing under it.
  if (__DEBUG_HOOK__) Object.assign(hook, { kbdOverview: () => kbdOverviewRect ? JSON.parse(JSON.stringify(kbdOverviewRect)) : null });
  if (__DEBUG_HOOK__) Object.assign(hook, { audioHeardTicks: () => audioHeardTicks });
  if (__DEBUG_HOOK__) Object.assign(hook, { rangeHeld: () => rangeTest && rangeTest.curMidi !== null ? { stage: rangeTest.stage, midi: rangeTest.curMidi, ms: performance.now() - rangeTest.curSince } : null });
  if (__DEBUG_HOOK__) Object.assign(hook, { kitBox: () => kitBox, kitLabels: () => kitLabels, kitPieces: () => kitPieces });
  if (__DEBUG_HOOK__) Object.assign(hook, { micHits: () => drumMicHits.slice() });
  if (__DEBUG_HOOK__) Object.assign(hook, { tones: () => toneTrail.slice() });
  if (__DEBUG_HOOK__) window.__coach = hook;

  // Boot is over. Announce it so anything driving the page has a condition to
  // wait on instead of a guess: the markup (#cv and friends) is present long
  // before this line runs, so "the document loaded" never meant "the app is
  // ready". Set in the release build too — the download is driven by the
  // release gate the same way.
  document.documentElement.setAttribute('data-coach-ready', '1');

})();
