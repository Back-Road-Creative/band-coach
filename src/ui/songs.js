// Songs panel (Wave W, unit "songs"): a song list (built-in starter tunes
// plus the learner's own saved songs), a way to add a song from a file, and
// a step-by-step practice lesson built by src/song/lesson.js.
//
// Teacher challenge lists (Wave I, unit I6, src/song/challenge.js): the same
// file input also accepts a teacher-authored .json challenge (a titled list
// of songs). Importing one adds every song to the library and shows it as
// its own list with a "N of M songs passed" line, each song's own pass
// state remembered in api.store('songs-progress') (a song counts as passed
// the moment its own practice lesson reaches the end, whole-piece step
// included -- see the `stepIndex >= plan.steps.length` branch of
// renderPractice()). "Export as a challenge" turns the learner's own saved
// library into a downloadable .json a teacher can hand to another student.
//
// Band packs (src/song/band-pack.js): the same file input also accepts a
// .bandpack file -- a whole band's set list, plus optionally who plays which
// part of each song, handed around as one zip. Importing one adds every song
// to the library the same way a challenge does, and shows any part
// assignments read-only (plain text, no editing here). "Share with your
// band" bundles the learner's own saved library into a downloadable
// .bandpack with no assignments -- file exchange only, same as a challenge,
// no network/server/account (plan D6).
//
// Registered via register(panels) -> panels.register({ id: 'songs', ... }),
// following the panel-frame contract in src/ui/panels.js / the "feature
// panels" block of src/app.js.
//
// Note capture during practice:
//  - The current instrument's `input` (src/instruments/*.js) is 'midi' for
//    only one ready instrument (kbd). Its notes never reach the microphone,
//    so they are read off src/app.js's own key-press pipeline: app.js's
//    onNote() forwards every played note to forwardNote() below (the ONE
//    permitted line in onNote(), see the author brief), and this panel
//    subscribes to that with onMidiNote() while a step is being recorded.
//  - Every other ready instrument is 'mic': pitch is read here directly,
//    on this panel's own timer, from api.openMic() + api.analysers().time
//    through yin() (src/audio/yin.js), gated by api.gates().pitch, with
//    src/audio/onset.js picking out the moment of each new attack so a
//    held or re-attacked note is not counted twice.

import { yin } from '../audio/yin.js';
import { freqToMidi, referencePitch } from '../core/pitch.js';
import { createOnsetDetector } from '../audio/onset.js';
import { rangeForInstrument } from '../audio/range.js';
import { starterGrooves, starterById } from '../song/starter/index.js';
import { startersForKind } from '../song/starter/for-kind.js';
import { createLibrary, memoryStore, indexedDbStore } from '../song/library.js';
import { validateSong, songBarCount, barsOf, MAX_SONG_BARS } from '../song/model.js';
import { buildLessonPlan, nextStep, creditFor, DRUM_ORDER_TEMPO_TAG, upgradeLegacyDrumEntry } from '../song/lesson.js';
import { INSTRUMENTS } from '../instruments/index.js';
import { capabilityFor } from '../instruments/capability.js';
import { importerFor, checkFileSize } from './songs/import-route.js';
import { passesRule, firstCorrection, phraseSec } from './songs/practice.js';
import { createSongClock } from '../song/clock.js';
import { phaseOf, repairFor, interludeAfter, addReview, dueReviews, dropReviews, sanitizeReviewQueue } from '../core/teaching.js';
import { barHeat, worstBars } from '../song/bar-heat.js';
import { dimsFromStep, assessmentLines } from './songs/assessed.js';
import { createLoopBackingTransport, applyAttemptToTransport, backingBpm, rateLabel, barLoopStep, BAR_LOOP_START_RATE } from './songs/loop-backing.js';
import { MIN_SPEED, MAX_SPEED, SPEED_STEP, sanitizeSpeedLedger, speedKey, speedFor, withSpeed, recordClean, bestForSong, atSpeed } from './songs/my-speed.js';
import { mapMasteryKeys } from './songs/mastery.js';
import { parseChallenge, buildChallenge } from '../song/challenge.js';
import { writeBandPack, readBandPack } from '../song/band-pack.js';
import { exportMidi } from '../song/export-midi.js';
import { exportMusicXml } from '../song/export-musicxml.js';
import { exportAbc } from '../song/export-abc.js';
import { makeEvent, isIndependentOk } from '../core/learning-events.js';
import { t } from '../core/i18n.js';
import { guideSpec, clicksThrough } from '../core/beat-cues.js';
// Whether the clock counts on this step, for the judge and for the beat guide alike.
import { isTimedStep, buildCueList } from '../song/cue-list.js';
import { cuePieces, cueNames, untimedCues, orderCue } from '../song/cue-follow.js';
import { judgePitch } from '../core/judge.js';
// Part C: wait mode, live marks and the end on its own, on the step's one cue list.
import { createTryRun, heldExtrasOnly, extrasOnly } from './songs/try-run.js';
import { marksRow, marksRest, marksSpace, stripMarks, padMark } from './songs/try-marks.js';
import { resumeRuns, waitAllowed } from '../song/wait-gate.js';
import { judgeTry, verdictOf, cueMarks } from '../song/live-marks.js';
import { playChoice, kitPicture, fretPicture, keysPicture, chordBoxes, sayCue, followCues } from './songs/play-view.js';
import { kitLayout } from '../instruments/how/drum-kit.js';
import { holdsCue } from '../song/wait-clock.js';
import { createBeatGuide } from './songs/beat-guide.js';
import { classifyAddFile, ADD_ACCEPT } from './songs/add-source.js';
import { createRecordDoor, transcribeAudioFile, refuseNoNotes } from './songs/record-door.js';
import { renderReview, makeHandoffs } from './songs/review.js';
import { requestOpenInEditor } from './editor.js';
import { el, fileButton } from './dom.js';
// Gap 2: backing tracks under song lessons.
import { createBackingStore, BACKING_DB } from '../song/backing-store.js';
import { alignedSong } from '../song/backing-align.js';
import { createBackingController } from './songs/backing-ui.js';
import { muteSection } from './songs/mute-part.js';
import { draftDrumChart, draftCheckList } from '../song/drum-draft.js';
import { muteOffer } from '../core/mute-gates.js';
import { FEATURES } from '../core/features.js';
import { renderPlayItOnCards, requestOpenSong, OPEN_REQUEST_STORE_ID } from './songs/open-request.js';
import { sanitizeStatusLedger, markDraft, markChecked, statusFor, statusLabel, plainImportWarning } from './songs/song-status.js';
import { layoutSong } from './editor/layout-song.js';
import { drawPrimitives } from '../notation/draw-canvas.js';
import { drawSVGRows } from '../notation/draw-svg.js';
import { instrumentSetup } from './fingerings/setup.js';
import { renderHowInline } from './fingerings.js';
import { arrangeFor, songForArrangement } from '../song/arrange/index.js';
import { staffView, renderStepView, tabView, renderTab, fingeringLine, kitView } from './songs/step-view.js';
import { createDrumCapture } from './songs/drum-capture.js';
import { pieceForMidi } from '../instruments/drum-kit.js';
import { hatPartner } from '../instruments/how/kit-presets.js';
import { fidelityReport } from '../song/eval/fidelity.js';
import { lessonKey, sanitizeLessonList, sanitizeLessonEntry, rememberLesson, findLesson, resultsTail } from '../song/lesson-resume.js';
import { handsAvailable, stepForHands } from '../song/hand-filter.js';
import { name as noteName } from '../core/note-names.js';
// --- Strum-along (Gap 3): chord-chart lessons judged by chord + strum ---
import { buildChordLessonPlan, isChordSong, canStrum } from '../song/chord-lesson.js';
import { judgeStrumAttempt, strumCorrection } from '../song/strum.js';
import { parseChordChart, chartToSong } from '../song/chord-chart.js';
import { strumView, renderStrumView } from './songs/strum-view.js';
import { chroma as chordChroma } from '../audio/chords.js';
// --- end Strum-along ---

import { playedEventFrom, extendHeldEvent, countInFor, pushMidiEvent, closeOpenMidiEvents, withStoredIds, alreadyInLibraryNote, difficultyLabel, fidelityNoticeText, applyMasteryCredit, summarizePracticeSession, songLatencyMs, latencyAdjusted } from './songs/session-helpers.js';
import { APP_NAMES } from '../core/app-names.js';

// Families the Play view draws a picture for (src/ui/songs/play-view.js), beside
// the drum kit: a fretboard for the guitar family, a keyboard for keys.
const PICTURED = ['fretted', 'keys'];

export { renderPlayItOnCards, requestOpenSong };

// P3-9 Print: the same pitch-class-to-key-name tables editor.js keeps (not exported there) --
// see songHeader()'s Print button below for the one place this file needs a key name.
const PC_TO_MAJOR_KEY = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PC_TO_MINOR_KEY = ['Cm', 'C#m', 'Dm', 'D#m', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'A#m', 'Bm'];

// Every playable ('ready') instrument record, for the "Play it on…" row --
// same source src/app.js reads for notation/mic-range/how-to-play, so this
// panel never invents an instrument list of its own.
const READY_INSTRUMENTS = INSTRUMENTS.filter((i) => i.status === 'ready');

// P3-4: one "Add a song" button, at the very top of this panel, replaces the
// old three-panel Add-a-song row (Record a tune / Learn this / Play Along --
// each of those still exists as its own registered panel, reached now only
// from a song's own "Edit notes"/"Play along" hand-offs, see below). Pressing
// it reveals a section with the SAME record door and review screen "Learn
// this" (src/ui/learn.js) uses (src/ui/songs/record-door.js,
// src/ui/songs/review.js -- both P3-2/P3-3 moves out of learn.js), so adding
// a song never leaves the Songs panel at all.
//
// ---------------------------------------------------------------------------
// onNote() forwarding (the one permitted src/app.js line)
// ---------------------------------------------------------------------------

const noteListeners = [];

// The live `practice` object for the currently mounted Songs panel, or null
// -- mountSongsPanel keeps this in sync at its own two reassignment points
// (starting/closing a practice session) so recordStartSec() below can read
// it without mountSongsPanel exporting anything else about its internals.
let currentPractice = null;

// The audio-clock instant (api.now()'s units) the current practice attempt
// is judged from -- 0 before a recording has ever started, and reset each
// time one does (src/ui/songs.js's own startRecording(), one beat after the
// count-in's last click). A characterization test used to approximate this
// by polling the DOM for "recording has begun" and then sampling audioNow()
// itself; that samples a moment close to, but never exactly, the value the
// app already computed, and a busy runner widens the gap. Reading it here
// is exact and needs no clock of its own.
export function recordStartSec() { return currentPractice ? currentPractice.recordStartSec : null; }

// True while the part being practised is a percussion part (the drum-kit instrument): src/app.js applies a learned pad map only then.
export function practisingKit() { return !!(currentPractice && currentPractice.instrument && currentPractice.instrument.kit); }

// Called from the single added line in src/app.js's onNote(). Fires for
// every played note (MIDI keyboard, on-screen keys, computer keys) whether
// or not the app's own built-in drill is running, so a song practice step
// can hear key presses while no built-in task is active.
// `atAudioSec` (optional, api.now()'s units) stamps the note at that exact
// audio-clock instant instead of "now"; only forwardNoteAt() below passes it.
// `source` (optional) is whatever src/app.js's onNote() was told played the
// note -- 'midi' for a real MIDI note-on, 'computer-key' for the physical
// keyboard, undefined for a caller (the debug hook, an existing test) that
// never passes one. A canvas tap or a main-app mic note never gets here:
// src/app.js's openPanel() hides the canvas and clears the drill task the
// moment this panel opens. Every existing
// caller of forwardNote/forwardNoteAt keeps working with no fourth
// argument, same as before this parameter existed.
export function forwardNote(midi, exact, atAudioSec, source, sharedHat) {
  for (const fn of noteListeners.slice()) {
    try { fn(midi, exact, atAudioSec, source, sharedHat); } catch (e) { /* one bad listener must not break the others */ }
  }
}

// Debug-hook only (window.__coach.songsNoteAt): a note stamped `offsetSec`
// after the current attempt's own start (recordStartSec()), so a test can
// play "the note on beat one" with zero lateness however busy the runner is
// -- the call itself may land late, the note's timestamp does not.
export function forwardNoteAt(midi, offsetSec, exact, source) {
  const start = recordStartSec();
  if (start === null) return;
  forwardNote(midi, exact === undefined ? true : exact, start + offsetSec, source);
}

// --- Strum-along: debug-hook only (window.__coach.songsStrumAt) ---
// A chroma frame stamped `offsetSec` after the current try's start, and
// optionally a strum onset at the same moment, delivered to a strum-along
// try exactly as the microphone loop delivers them -- so a test can play
// "a G chord strummed on beat one" with no lateness however busy the runner.
let strumListener = null;
export function forwardStrumAt(offsetSec, frameChroma, isOnset) {
  if (!strumListener) return false;
  strumListener(offsetSec, frameChroma, !!isOnset);
  return true;
}
// --- end Strum-along ---

// Hands-free practice (src/app.js's Space/Enter keydown and its sustain
// pedal): presses the open step's own button, exactly as a click would --
// 'try' is "Your turn" / "Stop and check" / "Practice again", 'next' is
// Next. True when a button was pressed. A pedal ('pedal' source) never
// presses the try button while a keyboard part is recording: there the
// pedal is the player's sustain, not a button.
let handsFreeTarget = null;
export function handsFree(kind, source) { return handsFreeTarget ? handsFreeTarget(kind, source) : false; }
// The kit set-up changed (src/app.js, "Set up my kit"): an open lesson's kit picture is drawn again at
// once, with the new layout, type, hand and pieces, not at the next step.
let kitRedraw = null;
export function kitChanged() { if (kitRedraw) kitRedraw(); }

function onMidiNote(fn) {
  noteListeners.push(fn);
  return () => {
    const i = noteListeners.indexOf(fn);
    if (i >= 0) noteListeners.splice(i, 1);
  };
}

// ---------------------------------------------------------------------------
// step description in plain words
// ---------------------------------------------------------------------------

const STEP_WORDS = {
  listen: 'Listen',
  rhythm: 'Clap the rhythm',
  pitches: 'Play the notes, any speed',
  'drum-order': 'Play the drums in order, any speed',
  'phrase-slow': 'Play it slowly',
  'tempo-ladder': 'Play it up to speed',
  chain: 'Play the phrases together',
  whole: 'Play the whole piece',
};

// Strum-along steps (src/song/chord-lesson.js, strum: true) reuse the
// lesson's own kinds where the flow is the same, with their own words.
const STRUM_STEP_WORDS = {
  'chord-shapes': 'Play the chord shapes in order, any speed',
  'chord-change': 'Change chords on the beat',
  'phrase-slow': 'Strum the pattern slowly',
  'tempo-ladder': 'Strum it up to speed',
  whole: 'Strum the whole song',
};

function stepTitle(step, kit) {
  if (step.strum) return STRUM_STEP_WORDS[step.kind] || step.kind;
  if (kit && step.kind === 'rhythm') return t('play.drumRhythm'); // judged on the drums too, not a clap
  return STEP_WORDS[step.kind] || step.kind;
}

// The decider: shows the notice only when the CURRENT instrument is the
// keyboard (api.mod()/api.instrument(), same pattern as review.js's own
// per-instrument checks) -- every other instrument, or none set, stays
// silent, since fitToInstrument's numbers are meaningless for an
// instrument the learner isn't even playing.
function fidelityNoticeFor(song, api) {
  const instrument = api.instrument ? api.instrument(api.mod()) : null;
  if (!instrument || instrument.id !== 'kbd') return '';
  const part = song.parts && song.parts[0];
  if (!part) return '';
  const report = fidelityReport(null, song, part.id, instrument);
  return fidelityNoticeText(report);
}

function stepHint(step) {
  if (step.strum) return step.kind === 'chord-shapes' ? 'Strum each chord in order and let it ring. Speed does not matter yet.' : 'Strum along at ' + step.bpm + ' beats a minute.';
  if (step.kind === 'listen') return t('songs.hint.listen');
  if (step.kind === 'pitches') return 'Play the notes in order. Speed does not matter yet.';
  if (step.kind === 'drum-order') return 'Play the drums in order. Speed does not matter yet.';
  if (step.kind === 'tempo-ladder') return 'Play along at ' + step.bpm + ' beats a minute.';
  if (step.bpm) return 'Play along at ' + step.bpm + ' beats a minute.';
  return 'Play along.';
}

// Bar length in ticks for the song's OPENING metre only -- the same
// simplification src/song/lesson.js's own private barTicks() makes (a metre
// change elsewhere in the song is not this readout's concern), just placing
// a tempoMap change's tick on a bar number a learner can find on the page.
function barTicksFor(song) {
  return song.ticksPerQuarter * song.metre.num * (4 / song.metre.den);
}

// Plain words for a step whose phrase crosses one or more tempoMap changes
// (renderPractice above, via practice.clock.changesBetween). A change's bpm
// is scaled by the step's own tempoScale (src/song/lesson.js's bpmAt) so a
// phrase-slow/tempo-ladder step reports the tempo IT will actually play the
// change at, not the song's raw tempoMap number -- the same scaling
// src/ui/songs/practice.js's phraseSec already applies to the timing itself.
function tempoChangeText(step, changes, song) {
  const parts = changes.map((c) => {
    const bpm = Math.round(c.bpm * step.tempoScale);
    const bar = Math.floor(c.tick / barTicksFor(song)) + 1;
    const direction = bpm < step.bpm ? 'slowing' : 'speeding up';
    return direction + ' to ' + bpm + ' at bar ' + bar;
  });
  return 'Tempo: ' + step.bpm + ', ' + parts.join('; ') + '.';
}

// Plain words for a repair step's dim (src/core/teaching.js repairFor) --
// what practice.js's failedDimension decided was the FIRST thing wrong,
// turned into the same kind of everyday phrase firstCorrection already uses
// for the failure message itself, just short enough to sit in a title.
const REPAIR_DIM_WORDS = {
  pitch: 'the missed note',
  onset: 'the late note',
  tune: 'the pitch centre',
  hold: 'holding the note',
};

function repairTitle(step) {
  return 'Fix one thing: ' + (REPAIR_DIM_WORDS[step.dim] || 'this part');
}

// ---------------------------------------------------------------------------
// panel
// ---------------------------------------------------------------------------

// P3-5: written by hide() below when Add a song was busy (the mic door
// counting-in/recording, or a file's recording still being analysed) at the
// moment a learner left Songs -- read once by the very next show(), then
// cleared, same one-shot store-and-clear precedent as OPEN_REQUEST_STORE_ID
// (src/ui/songs/open-request.js), so "your last recording was stopped before it finished" is
// something the learner is told, not something that just silently vanished.
const ADD_STATE_STORE_ID = 'songs-add-state';

function readFile(file, route) {
  return new Promise((resolve, reject) => {
    const tooBig = checkFileSize(file, route.kind); // before a FileReader is built
    if (tooBig) return reject(new Error(tooBig));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('the file could not be read'));
    reader.onload = () => resolve(reader.result);
    if (route.readAs === 'bytes') reader.readAsArrayBuffer(file);
    else reader.readAsText(file);
  });
}

function mountSongsPanel(hostEl, api) {
  // Same rule as the trainer's kitMidiHit (src/app.js): after a real MIDI hit the
  // mic only hears the e-kit echo, so listenDrumKit stops counting it. Held here, not
  // per listen, so it outlives a retry or the next step; cleared when no MIDI port is connected.
  let kitMidiHit = false;
  const kitMicOff = () => { if (kitMidiHit && !api.midiConnected()) kitMidiHit = false; return kitMidiHit; }; // the e-kit is gone: an acoustic kit's mic counts again
  let library;
  try {
    library = createLibrary(indexedDbStore(indexedDB, APP_NAMES.songsDb));
  } catch (e) {
    library = createLibrary(memoryStore());
  }

  // Gap 2: each song's backing recording, kept in its own database (src/song/backing-store.js).
  let backingStoreImpl;
  try {
    backingStoreImpl = createBackingStore(indexedDbStore(indexedDB, BACKING_DB));
  } catch (e) {
    backingStoreImpl = createBackingStore(memoryStore());
  }
  let pendingBacking = null;
  const backing = createBackingController({
    api, say: (text, kind) => say(text, kind), backings: backingStoreImpl, prefs: api.store('songs-backing'),
    onChange: () => {
      if (!practice || practice.recording || practice.countingIn || !practiceSection || practiceSection.hidden) return;
      // A lesson opened before the list of backing tracks had loaded: start it again with its track.
      if (FEATURES.backingTracks && !practice.backing && !practice.backingNote && practice.baseSong && backing.has(practice.baseSong.id)) {
        startPractice(practice.baseSong, practice.partId, practice.instrument, { mode: practice.mode, strum: practice.strum });
        return;
      }
      // Only a lesson with a backing shows anything that depends on the list or the output device;
      // re-drawing any other lesson would only take focus (and an open panel) away from the learner.
      if (practice.backing) renderPractice();
    },
  });

  const store = api.store('songs');
  // { [songId]: true } for every song whose lesson has been played through
  // to the end at least once -- the ledger a loaded challenge reads its
  // "N of M songs passed" line from (plan D7: a ledger of pass/fail, no
  // XP or leagues).
  const progressStore = api.store('songs-progress');
  // Draft/Checked status per song, saved through Add a song (P3-4/P3-5:
  // src/ui/songs/song-status.js). Read fresh every time through
  // sanitizeStatusLedger() -- never trusted as already-clean, the same rule
  // every other api.store() read in this file follows.
  const statusStore = api.store('song-status');
  // Delayed reviews (src/core/teaching.js interludeAfter/addReview): a passed
  // passage with no next section to carry the skill into is queued here and
  // offered once, at the top of that song's lesson in a LATER app session
  // (sessionStartedAt is this panel's own start -- entries older than it are
  // "next session"). Always read through sanitizeReviewQueue, never trusted.
  const reviewStore = api.store('songs-review');
  const sessionStartedAt = Date.now();
  const reviewQueue = () => sanitizeReviewQueue(reviewStore.get());
  // "My speed" (F12, src/ui/songs/my-speed.js): each song+part's chosen
  // speed and its best clean Check speed. Read through the sanitizer only.
  const speedStore = api.store('songs-speed');
  const speedLedger = () => sanitizeSpeedLedger(speedStore.get());
  function songStatusLedger() { return sanitizeStatusLedger(statusStore.get()); }
  function setSongStatus(fn, songId, opts) {
    statusStore.set(opts !== undefined ? fn(songStatusLedger(), songId, opts) : fn(songStatusLedger(), songId));
  }
  // The challenge currently being shown in challengeSection, or null.
  let currentChallenge = null;

  // practice state for the currently chosen song+part, or null
  let practice = null; // { song, partId, instrument, plan, results, stepIndex, recording, playedEvents, recordStartSec, stop, assistance, lessonKey, resumeRate, mode, lastCheckVerdict }
  // The "Notes heard so far" paragraph from the last renderPractice(), when
  // a recording is possible for the current step. Captured notes update its
  // text in place (updateCount()) instead of rebuilding practiceSection, so
  // a learner tabbed onto the record button keeps keyboard focus while
  // playing a phrase.
  let countEl = null;
  // A9: the current lesson's own <h3> (practice.song.title), rebuilt on
  // every renderPractice() call -- kept so startPractice() can focus it
  // exactly once, when a session actually begins, without renderPractice()
  // itself (called again on every step advance) needing to know why.
  let practiceHeadingEl = null;

  hostEl.innerHTML = '';
  // FIRST inside the container, ahead of even the heading -- adding a song
  // is the thing a learner arriving from the nav's Songs button is most
  // likely to want before they have any songs of their own to pick from.
  // The wrapper keeps the same `add-song-row` class the old three-button row
  // used, so it stays the panel's first child either way.
  let addSongOpen = false;
  // P3-5: destroyed guards an in-flight save/render from writing to a
  // torn-down instance's DOM/store once this mount is gone for good (Play
  // Along's own destroyed flag, src/ui/playalong.js:135, is the precedent);
  // analysing is true only while a picked audio file is being decoded and
  // transcribed (the window the Cancel button below is shown for).
  let destroyed = false;
  let analysing = false;
  const addSongToggleBtn = el('button', {
    type: 'button', text: t('songs.addRow'), 'aria-expanded': 'false',
    onclick: () => toggleAddSong(),
  });
  // "Play a real song": how a real song gets in (its tab or sheet music file), right with the button.
  const realSongGuide = el('p', { class: 'panel-songs-real' }, [el('strong', { text: t('songs.real.title') }), document.createTextNode(' ' + t('songs.real.body'))]);
  const addSongRow = el('div', { class: 'add-song-row', role: 'group', 'aria-label': t('songs.addRow') }, [addSongToggleBtn, realSongGuide]);
  hostEl.appendChild(addSongRow);

  // Focus target once the section opens (plain-language equivalent of a
  // dialog's own initial focus, without an actual <dialog> -- this section
  // never traps focus or blocks the rest of the panel).
  const { label: importLabel, input: importInput } = fileButton({ id: 'songsFileInput', text: t('songs.chooseFile'), accept: ADD_ACCEPT });
  const fileKinds = el('p', { class: 'panel-songs-file-kinds small', text: t('songs.fileKinds') });
  // P3-12: moved from Edit notes' own file-import path (src/ui/editor.js) --
  // off by default, since multipitch detection (src/song/transcribe.js's
  // opts.polyphonic) costs real accuracy on a single clean melody line, so a
  // learner importing just one instrument should get the plain monophonic
  // path unless they ask for more.
  const polyphonicCheckbox = el('input', { type: 'checkbox', id: 'songsPolyphonic' });
  const polyphonicLabel = el('label', { for: 'songsPolyphonic', class: 'panel-songs-poly' }, [polyphonicCheckbox, document.createTextNode('Recording file has more than one note at a time')]);
  const importMsg = el('div', { class: 'panel-songs-msg', role: 'status' });
  // E6c: a single-song notation import's own plain-words notice for what
  // changed to fit the KEYBOARD specifically (fidelityNoticeFor above) --
  // hidden and empty whenever there is nothing to say, or the current
  // instrument isn't the keyboard. Never reused by resultEl's own
  // review/reasses re-render (renderAddReview/renderReview), so a later
  // Learn/Rehearse/Check screen swap never clears or overwrites it.
  const fidelityMsg = el('p', { class: 'panel-songs-fidelity', role: 'status', hidden: 'hidden' });
  // Read-only part assignments from the last imported band pack -- one line
  // per song that carries an assignment (a song with no assignment gets no
  // line at all). Cleared at the top of every handleFile() so it never shows
  // a stale pack's assignments after a different file is picked.
  const bandPackPartsEl = el('div', { class: 'panel-songs-band-pack-parts-list' });
  // The shared review screen (src/ui/songs/review.js) a recording or a score
  // lands on, reusing its own `panel-learn-result` class unchanged -- every
  // characterization test that already proved that screen (learn-this.test.
  // mjs, learn-handoffs.test.mjs) keeps working the same way here.
  const resultEl = el('div', { class: 'panel-learn-result' });
  resultEl.hidden = true;

  // The mic door (src/ui/songs/record-door.js), Songs' only caller: its own
  // ids/classes are the literal panel-songs-* names (songsBpm, panel-songs-
  // beat, panel-songs-record-btn, panel-songs-meter, ...).
  const door = createRecordDoor(api, {
    say,
    onStart() { resultEl.hidden = true; resultEl.innerHTML = ''; },
    onTake: onMicTake,
  });

  // P3-5: shown only while a picked audio file is being decoded and
  // transcribed (handleFile's audio branch below) -- pressing it bumps the
  // door's own generation counter (door.cancel(), src/ui/songs/record-door.js),
  // which is what actually stops the in-flight analysis from being saved;
  // this button only reports that decision, plain-language, the instant a
  // learner makes it.
  const addSongCancelBtn = el('button', {
    type: 'button', class: 'panel-songs-cancel-btn', text: 'Cancel', hidden: 'hidden',
    onclick: () => {
      door.cancel();
      analysing = false;
      addSongCancelBtn.hidden = true;
      say(t('songs.say.stopped'));
    },
  });

  // Strum-along: type a chord chart ("G C G D", or "| G | C D |") and go
  // straight to its strum-along lesson -- saved to your songs like any other.
  const chartLabel = el('label', { for: 'songsChordChart', text: 'Type a chord chart, one chord a bar (for example: G C G D)' });
  const chartInput = el('textarea', { id: 'songsChordChart', rows: '2', spellcheck: 'false' });
  const chartTitleLabel = el('label', { for: 'songsChordChartTitle', text: 'Name' });
  const chartTitleInput = el('input', { type: 'text', id: 'songsChordChartTitle', value: 'My chord chart' });
  const chartBtn = el('button', { type: 'button', class: 'panel-songs-chart-btn', text: 'Strum along to this chart', onclick: () => { addChordChart(); } });
  const addSongSection = el('section', { class: 'add-song-section', hidden: 'hidden', 'aria-label': 'Add a song' }, [
    importLabel, fileKinds, polyphonicLabel,
    addSongCancelBtn, door.el, el('div', { class: 'panel-songs-chart' }, [chartLabel, chartInput, chartTitleLabel, chartTitleInput, chartBtn]), importMsg, fidelityMsg, bandPackPartsEl, resultEl,
  ]);

  async function addChordChart() {
    const parsed = parseChordChart(chartInput.value);
    if (!parsed.ok) { say(t('songs.say.chartProblem', { problem: parsed.errors[0] }), 'no'); return; }
    const title = chartTitleInput.value.trim() || 'My chord chart';
    const song = chartToSong(parsed, { id: 'chord-chart', title });
    let storedId;
    try { storedId = await library.add(song, { now: Date.now() }); } catch (e) { say(t('songs.say.chartNotSaved', { reason: e && e.message ? e.message : String(e) }), 'no'); return; }
    say(t('songs.say.chartSaved', { title }), 'ok');
    await refreshList();
    openSong(await library.get(storedId), storedId);
  }
  hostEl.appendChild(addSongSection);

  function toggleAddSong() {
    addSongOpen = !addSongOpen;
    addSongSection.hidden = !addSongOpen;
    addSongToggleBtn.setAttribute('aria-expanded', String(addSongOpen));
    if (addSongOpen) importInput.focus();
  }

  // F2 (src/app.js's focusDestination()): id + tabindex so a real nav
  // activation of Songs can focus this heading instead of dropping focus to
  // <body>.
  const heading = el('h2', { text: t('nav.songs'), id: 'songsHeading', tabindex: '-1' });
  const intro = el('p', { class: 'panel-songs-intro', text: 'Pick a tune to practice, or add your own from a file.' });

  // "Carry on: <title>" (P5-3): shown above the list, only while no lesson
  // is open, only for the most recent saved place still short of the last
  // step -- never auto-opened (that would hide the list from a learner who
  // came here to pick something else instead), and silently absent when the
  // song it names cannot be found any more, same rule checkOpenRequest()
  // below already follows.
  const carryOnBtn = el('button', { type: 'button', class: 'panel-songs-carry-on', hidden: 'hidden' });

  const listSection = el('section', { 'aria-label': 'Your songs' });
  const listUl = el('ul', { class: 'panel-songs-list' });
  listSection.appendChild(listUl);

  const challengeSection = el('section', { class: 'panel-songs-challenge', hidden: 'hidden' });

  const exportTitleLabel = el('label', { for: 'challengeTitleInput', text: 'Challenge title' });
  const exportTitleInput = el('input', { type: 'text', id: 'challengeTitleInput', value: 'My songs' });
  const exportBtn = el('button', { type: 'button', text: 'Export as a challenge', onclick: exportChallenge });
  const exportMsg = el('div', { class: 'panel-songs-export-msg', role: 'status' });
  // "Share with your band" (plan-adjacent to the challenge export above):
  // bundles the same library songs into a .bandpack instead, with no part
  // assignments (those are made band-side, once, by whoever hands the pack
  // out -- this panel only ever shows assignments read-only, see
  // bandPackPartsEl). Disabled until the library has at least one song, so a
  // learner can't download an empty pack.
  const shareBtn = el('button', { type: 'button', text: 'Share with your band', onclick: shareBandPack, disabled: 'disabled' });
  const shareMsg = el('div', { class: 'panel-songs-share-msg', role: 'status' });
  const exportSection = el('section', { 'aria-label': 'Export a challenge' }, [
    exportTitleLabel, exportTitleInput, exportBtn, exportMsg, shareBtn, shareMsg,
  ]);
  // P3-8: challengeSection and exportSection (both teacher/band-facing, not
  // "practise this song" actions) now sit under one "Assignments" heading,
  // moved out from between the song list and the practise section so a
  // learner opening a song sees their own one-row action set (songHeader,
  // below) first. challengeSection/exportSection themselves keep every id,
  // class and button text unchanged -- the characterization tests that
  // already proved them (songs-challenge.test.mjs, songs-band-pack.test.mjs)
  // still select the SAME elements, just nested one level deeper.
  const assignmentsSection = el('section', { class: 'panel-songs-assignments' }, [
    el('h3', { text: 'Assignments' }),
    challengeSection,
    exportSection,
  ]);

  // P3-8: one row of plain actions (Edit notes, Play along, Export, Share,
  // Save a copy) for the song currently open, filled by songHeader() below.
  // Lives OUTSIDE practiceSection (renderPractice()/openSong() both wipe
  // practiceSection.innerHTML on every render/song switch -- see those
  // functions' own comments -- so a header living inside it would be wiped
  // right along with the step it was just rendered for).
  const songHeaderSection = el('section', { class: 'panel-songs-song-actions panel-songs-song-top', hidden: 'hidden' });
  // The song's file actions (Export, Share, Save a copy, Print, Download sheet), one tap each, BELOW
  // the lesson, so on a phone the lesson starts near the top; shown and hidden with the row above.
  const songMoreSection = el('section', { class: 'panel-songs-song-actions panel-songs-song-more', hidden: 'hidden', 'aria-label': t('songs.fileActions') });

  const practiceSection = el('section', { class: 'panel-songs-practice', hidden: 'hidden' });
  kitRedraw = () => { if (practice && practice.instrument.kit && !practiceSection.hidden && practice.kitPic) renderPractice(); };
  handsFreeTarget = (kind, source) => {
    if (practiceSection.hidden) return false;
    if (source === 'pedal' && kind === 'try' && practice && practice.recording && practice.instrument.input === 'midi') return false;
    // "Wait for me": while a try waits, Space and the foot switch press Skip this one.
    if (kind === 'try' && practice && practice.run && practice.run.wait && practice.recording && !practice.countingIn) kind = 'skip';
    const btn = practiceSection.querySelector('button[data-hands-free="' + kind + '"]');
    if (!btn || btn.disabled) return false;
    btn.click();
    return true;
  };

  // A9: heading/intro/Carry-on/the song list/Assignments, together, used to
  // sit ahead of practiceSection in the DOM (append order below), which put
  // every saved song's row, the whole Assignments block and the "Play it
  // on…" instrument row above an open song's own lesson -- 3.9 phone
  // screens of scrolling before a learner who just picked a song saw so
  // much as its title (measured at 390x844: the lesson heading landed at
  // y=2984 on a document 3458px tall). Wrapping them in one <details>,
  // closed the moment a song opens (songHeader() below), keeps every one of
  // them a single click away (the native disclosure triangle) while putting
  // songHeaderSection/practiceSection -- appended below, so they render
  // ahead of this <details> -- first on screen; nothing here loses an id,
  // class or listener, so every existing selector (including #songsHeading,
  // F2's own nav-focus target) still finds exactly the same element.
  const libraryDetails = el('details', { class: 'panel-songs-library', open: 'open' });
  const librarySummary = el('summary', { text: t('songs.libraryToggle') });
  libraryDetails.appendChild(librarySummary);
  libraryDetails.appendChild(heading);
  libraryDetails.appendChild(intro);
  libraryDetails.appendChild(carryOnBtn);
  libraryDetails.appendChild(listSection);
  // Teacher tools (challenge list, export, band pack) sit in their own closed disclosure under the list, so a first visit leads with the songs and Add a song.
  const teachersDetails = el('details', { class: 'panel-songs-teachers' }, [el('summary', { text: t('songs.forTeachers') }), assignmentsSection]);
  libraryDetails.appendChild(teachersDetails);

  // P3-9: the hidden sheet Print draws a song's notation into, appended to hostEl once (not
  // to songHeaderSection, which songHeader() below clears on every open song -- same reasoning
  // as history.js's own #historyPrintReport living outside the section it prints from).
  let printSheetEl = null;

  hostEl.appendChild(songHeaderSection);
  hostEl.appendChild(practiceSection);
  hostEl.appendChild(songMoreSection);
  hostEl.appendChild(libraryDetails);

  function say(text, kind) {
    importMsg.textContent = text;
    importMsg.dataset.state = kind || 'ok'; // .panel-songs-msg[data-state="no"] is --bad, like the verdict line
    if (typeof api.say === 'function') api.say(text, kind);
  }

  // A judged try's verdict is also kept on the practice so the lesson itself can show it next to
  // Your turn: #panelSay (api.say's mirror) sits above the panel, which the scroll to the song heading
  // pushes off-screen, and importMsg lives in the hidden Add-a-song section.
  // The lesson shows the verdict; #panelSay keeps it only for screen readers (visually hidden), so it
  // is not on screen twice and its arrival does not push the page down.
  function sayVerdict(text, kind) {
    importMsg.textContent = text;
    importMsg.dataset.state = kind || 'ok';
    if (typeof api.say === 'function') api.say(text, (kind || '') + ' visually-hidden');
    practice.lastVerdict = { text, kind };
  }

  const verdictLine = () => el('p', { class: 'panel-songs-verdict', 'data-state': practice.lastVerdict.kind, text: practice.lastVerdict.text });
  // Where no marks row has the line for it (renderMarksSlot): under the lesson's controls.
  function renderVerdict() {
    if (practice.lastVerdict && !practice.verdictInSlot) practiceSection.appendChild(verdictLine());
  }

  // The library read is async and mount + show() each call this back to back, so
  // the saved rows are swapped only AFTER the read, in one synchronous block: an
  // overlapping call can never leave a saved song appended twice. The starter rows
  // are rebuilt only when the instrument changes (the drum kit lists the practice
  // grooves, any other instrument the starters that fit it, then the rest marked
  // as not fitting), so a row the learner has focused or pressed meanwhile stays in
  // the page (and Escape still reaches the panel).
  async function refreshList() {
    const kind = api.mod();
    if (listUl.dataset.starters !== kind) {
      listUl.dataset.starters = kind;
      listUl.querySelectorAll('li:not([data-saved])').forEach((li) => li.remove());
      const firstSaved = listUl.firstChild;
      const add = (song, note) => { const li = songRow(song, null); if (note) li.appendChild(el('span', { class: 'panel-songs-notall', text: t('songs.list.notAllNotes') })); listUl.insertBefore(li, firstSaved); };
      startersForKind(kind, INSTRUMENTS).forEach(({ song, notAll }) => add(song, notAll));
    }
    let saved = [];
    // A failed read lists only the built-in songs, so say why rather than let the list look empty.
    try { saved = await library.list(); } catch (e) { saved = []; say(t('songs.say.listUnreadable', { reason: e && e.message ? e.message : String(e) }), 'no'); }
    listUl.querySelectorAll('li[data-saved]').forEach((li) => li.remove());
    saved
      .slice()
      .sort((a, b) => a.title.localeCompare(b.title))
      .forEach((meta) => { const li = songRow(meta, meta.id); li.dataset.saved = ''; listUl.appendChild(li); });
    // "Share with your band" packs up the library's own saved songs (same
    // as "Export as a challenge"), so it stays disabled with nothing to pack.
    if (saved.length) shareBtn.removeAttribute('disabled');
    else shareBtn.setAttribute('disabled', 'disabled');
  }

  // Remove a saved song: a first tap only asks ("Remove ... for good?"), a second tap deletes the
  // song, its Draft/Checked label and its Carry-on place; Keep puts the row back. Starter tunes
  // are built in, so only library rows get one.
  function removeControl(meta, libraryId) {
    const box = el('span', { class: 'panel-songs-remove-box' });
    function ask() {
      box.innerHTML = '';
      box.appendChild(el('span', { text: 'Remove "' + meta.title + '" for good? ' }));
      const yes = el('button', { type: 'button', class: 'panel-songs-remove-yes', text: 'Yes, remove it', onclick: async () => {
        try { await library.remove(libraryId); } catch (e) { say(t('songs.say.removeFailed', { reason: e && e.message ? e.message : String(e) }), 'no'); return; }
        const ledger = songStatusLedger(); delete ledger[libraryId]; statusStore.set(ledger);
        say(t('songs.say.removed', { title: meta.title }), 'ok');
        await refreshList(); renderCarryOn();
      } });
      const keep = el('button', { type: 'button', class: 'panel-songs-remove-keep', text: 'Keep it', onclick: idle });
      box.appendChild(yes); box.appendChild(keep); keep.focus();
    }
    function idle() {
      box.innerHTML = '';
      box.appendChild(el('button', { type: 'button', class: 'panel-songs-remove', text: 'Remove', 'aria-label': 'Remove ' + meta.title, onclick: ask }));
    }
    idle();
    return box;
  }

  function songRow(songOrMeta, libraryId) {
    const li = el('li', { class: 'panel-songs-row' });
    const btn = el('button', {
      type: 'button',
      text: songOrMeta.title,
      onclick: async () => {
        const song = libraryId ? await library.get(libraryId) : songOrMeta;
        if (!song) { say(t('songs.say.notFound'), 'no'); return; }
        openSong(song, libraryId);
      },
    });
    li.appendChild(btn);
    // Draft/Checked status (P3-4, src/ui/songs/song-status.js): a plain
    // label in its OWN element, never appended into the title button's own
    // text, so the title stays exactly what the learner typed/imported and
    // a screen reader announces the status as a separate fact. A starter
    // tune (no libraryId) and a library song with no ledger entry get no
    // label at all, rather than an empty one.
    if (libraryId) {
      const label = statusLabel(statusFor(songStatusLedger(), libraryId));
      if (label) li.appendChild(el('span', { class: 'panel-songs-status', text: label }));
      li.appendChild(removeControl(songOrMeta, libraryId));
    }
    const best = bestForSong(speedLedger(), songOrMeta.id);
    if (best !== null) li.appendChild(el('span', { class: 'panel-songs-speed-best', text: t('songs.speed.best', { pct: best }) }));
    // P3-8: no more per-row Save-as/export controls here -- MIDI/MusicXML/
    // ABC now live inside the open song's own Export action (songHeader,
    // songExportControls() below is reused there instead).
    return li;
  }

  // "Save as…": one small button per exporter (src/song/export-midi.js,
  // export-musicxml.js, export-abc.js -- all pure functions, a Song object
  // in, file bytes/text out), rendered into the open song's action row on
  // Export press (P3-8 -- was a per-row control until then, see songRow()'s
  // own comment above). `songOrMeta`/`libraryId` follow the same pattern
  // openSong()'s own callers use to get a full Song: a starter tune already
  // IS one, a library row needs library.get() first since the list only
  // holds lightweight metadata (title/id/etc, no notes) -- but by the time
  // this runs, openSong() has already resolved a full Song either way.
  const EXPORT_FORMATS = [
    { label: 'MIDI', ext: 'mid', mime: 'audio/midi', build: exportMidi },
    { label: 'MusicXML', ext: 'musicxml', mime: 'application/vnd.recordare.musicxml+xml', build: exportMusicXml },
    { label: 'ABC', ext: 'abc', mime: 'text/vnd.abc', build: exportAbc },
  ];

  function songExportControls(songOrMeta, libraryId) {
    const span = el('span', { class: 'panel-songs-export' });
    EXPORT_FORMATS.forEach((format) => {
      const btn = el('button', {
        type: 'button',
        class: 'panel-songs-export-btn',
        text: format.label,
        title: 'Save "' + songOrMeta.title + '" as ' + format.label,
        onclick: async () => {
          const song = libraryId ? await library.get(libraryId) : songOrMeta;
          if (!song) { say(t('songs.say.notFound'), 'no'); return; }
          let data;
          try {
            data = format.build(song);
          } catch (e) {
            say(t('songs.say.saveAsFailed', { format: format.label, reason: e && e.message ? e.message : String(e) }), 'no');
            return;
          }
          const fileBase = (song.title || 'song').replace(/[^\w.-]+/g, '_') || 'song';
          triggerDownload([data], format.mime, fileBase + '.' + format.ext);
        },
      });
      span.appendChild(btn);
    });
    return span;
  }

  // Renders (or re-renders, e.g. after a song is marked passed) the loaded
  // challenge's own list: title, who it is from, an optional note, the
  // "N of M songs passed" summary, and one button per song that opens it
  // straight into practice via the SAME openSong() a starter/library row
  // uses -- a challenge song is a real Song object throughout, never a
  // separate code path.
  function renderChallenge(challenge) {
    currentChallenge = challenge;
    const progress = progressStore.get() || {};
    const passedCount = challenge.songs.filter((s) => progress[s.id]).length;
    challengeSection.hidden = false;
    teachersDetails.open = true; // a loaded challenge is the thing the learner just asked for
    challengeSection.innerHTML = '';
    challengeSection.appendChild(el('h3', { text: challenge.title }));
    if (challenge.from) challengeSection.appendChild(el('p', { text: 'From: ' + challenge.from }));
    if (challenge.note) challengeSection.appendChild(el('p', { text: challenge.note }));
    challengeSection.appendChild(el('p', {
      class: 'panel-songs-challenge-progress',
      text: passedCount + ' of ' + challenge.songs.length + ' songs passed',
    }));
    const ul = el('ul', {});
    challenge.songs.forEach((song) => {
      const passed = !!progress[song.id];
      const li = el('li', {}, [
        // A challenge song's id is already the id it was stored under in the
        // library (D2's withStoredIds reconciliation ran before this list
        // was built), so it is a real libraryId, not null -- the header's
        // Edit notes/Save a copy/Share all need a real id to act on.
        el('button', { type: 'button', text: song.title + (passed ? ' (passed)' : ''), onclick: () => openSong(song, song.id) }),
      ]);
      ul.appendChild(li);
    });
    challengeSection.appendChild(ul);
  }

  // Marks `songId` passed in the ledger (idempotent) and, if it belongs to
  // the currently displayed challenge, re-renders that list so the "N of M"
  // count and the song's own row update right away.
  function markSongPassed(songId) {
    const progress = progressStore.get() || {};
    if (!progress[songId]) {
      progress[songId] = true;
      progressStore.set(progress);
    }
    if (currentChallenge && currentChallenge.songs.some((s) => s.id === songId)) renderChallenge(currentChallenge);
  }

  // "Export as a challenge": bundles every song currently in the learner's
  // own saved library (not the built-in starter tunes, which every copy of
  // the app already ships with) into one .json file a teacher hands to a
  // student, via a Blob + a hidden a[download] click -- the same pattern a
  // "save my work" button uses anywhere in a browser, no server involved
  // (plan D6).
  async function exportChallenge() {
    let songs = [];
    try { songs = await library.exportAll(); } catch (e) {
      exportMsg.textContent = 'Your saved songs could not be read from this browser\'s storage, so nothing was exported: ' + (e && e.message ? e.message : String(e));
      return;
    }
    if (!songs.length) {
      exportMsg.textContent = 'Add some songs to your library first, then export them as a challenge.';
      return;
    }
    const title = exportTitleInput.value.trim() || 'My songs';
    let json;
    try {
      json = buildChallenge(title, songs);
    } catch (e) {
      exportMsg.textContent = 'That challenge could not be built: ' + (e && e.message ? e.message : String(e));
      return;
    }
    const fileName = (title.replace(/[^\w.-]+/g, '_') || 'challenge') + '.challenge.json';
    triggerDownload([json], 'application/json', fileName);
    exportMsg.textContent = 'Exported "' + title + '" with ' + songs.length + ' song' + (songs.length === 1 ? '' : 's') + '.';
  }

  // Builds a .bandpack out of `songs` (writeBandPack, src/song/band-pack.js)
  // and triggers its download under `fileName` -- the one piece shareBandPack()
  // (the whole library) and the per-song Share action in songHeader() (P3-8)
  // both need, pulled out here so the two download calls cannot drift apart.
  // Throws on a build failure; each caller phrases its own message for that,
  // since "your whole library" and "this one song" read differently.
  function downloadBandPackOf(name, songs, fileName) {
    const bytes = writeBandPack({ name, songs });
    triggerDownload([bytes], 'application/zip', fileName);
  }

  // "Share with your band": same source list as exportChallenge() above
  // (the learner's own saved library, not the built-in starter tunes), built
  // into a .bandpack instead of a .challenge.json, via src/song/band-pack.js
  // writeBandPack(). No part assignments are made here -- shareBtn stays
  // disabled until the library holds a song (see refreshList()), so this
  // never runs against an empty library.
  async function shareBandPack() {
    let songs = [];
    try { songs = await library.exportAll(); } catch (e) {
      shareMsg.textContent = 'Your saved songs could not be read from this browser\'s storage, so nothing was shared: ' + (e && e.message ? e.message : String(e));
      return;
    }
    if (!songs.length) {
      shareMsg.textContent = 'Add some songs to your library first, then share them with your band.';
      return;
    }
    try {
      downloadBandPackOf('Band pack', songs, 'band-pack.bandpack');
    } catch (e) {
      shareMsg.textContent = 'That band pack could not be built: ' + (e && e.message ? e.message : String(e));
      return;
    }
    shareMsg.textContent = 'Shared ' + songs.length + ' song' + (songs.length === 1 ? '' : 's') + ' as band-pack.bandpack.';
  }

  // Blob + hidden a[download] click -- the same pattern a "save my work"
  // button uses anywhere in a browser, no server involved. Shared by
  // exportChallenge(), shareBandPack() above and songExportControls() below
  // so every download behaves identically.
  function triggerDownload(blobParts, mimeType, fileName) {
    const blob = new Blob(blobParts, { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: fileName });
    a.click();
    // Revoked a moment later, not synchronously: some browsers cancel an
    // in-flight download if the object URL disappears before the click is
    // fully handled.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Decoded audio held only for whichever song this panel most recently
  // saved from a mic take or an opened audio file (onMicTake/handleFile
  // below) -- keyed by the stored library id so songHeader()'s Play along
  // only hands it off when the song ACTUALLY open is the one it belongs to.
  // Never a full per-song cache: the same "audio is far too big for a store,
  // in-memory only, one click-through's worth of lifetime" rule
  // requestPlayalongRecording() (src/ui/playalong.js) already follows.
  let lastAudioRecSongId = null;
  let lastAudioRec = null;

  // Save-a-copy (P3-8): library.add() with the SAME id the song already
  // carries -- normalizeSong (src/song/model.js) requires a non-empty
  // string id, so `id: undefined` throws rather than getting a fresh one
  // assigned. library.add() already collision-renames (song-2, song-3, ...)
  // when that id is already stored, which is exactly the case for a copy of
  // a library song; a starter tune's id has never been stored in the
  // library at all, so its copy simply lands under that same id, no
  // collision. Returns the copy's stored id; refreshList() runs before
  // returning so the new row is visible the moment the caller reports back.
  async function saveCopyOf(song) {
    const copyId = await library.add({ ...song, title: song.title + ' (copy)' }, { now: Date.now() });
    await refreshList();
    return copyId;
  }

  // The layout both "Print" (canvas) and "Download sheet (SVG)" draw from: part 1 of THIS
  // song laid out by layoutSong() at SHEET_WIDTH for the CURRENT instrument's clef.
  // Clef: the same rule clefFor() in editor.js applies to the CURRENT instrument's
  // record (rec.clefs) -- a grand-staff instrument (kbd) gets 'grand', anything else
  // its own first listed clef, 'treble' when no instrument is picked yet.
  // Key name: the same PC-to-key-name table keyName() in editor.js uses, for the same
  // { tonic, mode } shape (src/song/model.js) -- not exported there, so kept here too.
  const SHEET_WIDTH = 340;
  function songSheetLayout(song) {
    const rec = api.instrument(api.mod());
    const clef = rec && Array.isArray(rec.clefs) && rec.clefs.length
      ? (rec.clefs.indexOf('grand') >= 0 ? 'grand' : rec.clefs[0])
      : 'treble';
    const key = song.key
      ? (song.key.mode === 'minor' ? PC_TO_MINOR_KEY[song.key.tonic] : PC_TO_MAJOR_KEY[song.key.tonic])
      : 'C';
    return layoutSong(song, 0, { clef, key, width: SHEET_WIDTH });
  }

  // "Edit notes": a library song goes straight to the editor; a starter
  // tune has no id of its own to edit in place, so its own id rides along
  // under starterId instead (requestOpenInEditor) -- the editor panel
  // (src/ui/editor.js's checkOpenRequest) resolves that through
  // starterSongs itself and saves any edit as a brand new "My copy of…"
  // entry, so editing never touches the shipped starter tune (P3-10;
  // replaces the earlier "save a copy first" stop-gap).
  function headerEditButton(song, libraryId) {
    return el('button', {
      type: 'button', class: 'panel-songs-action-edit', text: 'Edit notes',
      onclick: () => {
        if (libraryId) {
          addSongHandoffs.openEditorPanel(libraryId, []);
        } else {
          requestOpenInEditor(api, null, [], { starterId: song.id });
          api.openPanel('editor');
        }
      },
    });
  }

  // "Play along": hands the SAME decoded recording Play Along would need
  // off to it directly when one is still held in memory for THIS song
  // (see lastAudioRec/lastAudioRecSongId above); otherwise
  // openPlayalongPanel(null) still switches to Play Along, which reads no
  // pending recording as its normal empty state (playalong.js's own
  // `if (!pendingRecording) return`) -- so this never needs a separate
  // api.openPanel() branch to reach the same place.
  function headerPlayAlongButton(libraryId) {
    return el('button', {
      type: 'button', class: 'panel-songs-action-playalong', text: 'Play along',
      onclick: () => {
        const rec = libraryId && libraryId === lastAudioRecSongId ? lastAudioRec : null;
        const opened = addSongHandoffs.openPlayalongPanel(rec);
        if (!opened) say(t('songs.say.openPlayAlong'));
      },
    });
  }

  // "Export": toggles the SAME MIDI/MusicXML/ABC controls songExportControls()
  // has always built (songRow() used to render them into every row up
  // front; now they exist only between one Export press and the next).
  function headerExportButton(song, libraryId) {
    let headerExportEl = null;
    return el('button', {
      type: 'button', class: 'panel-songs-action-export', text: 'Export',
      onclick: () => {
        if (headerExportEl) { headerExportEl.remove(); headerExportEl = null; return; }
        headerExportEl = songExportControls(song, libraryId);
        songMoreSection.appendChild(headerExportEl);
      },
    });
  }

  // "Share": a one-song .bandpack, via the same downloadBandPackOf()
  // shareBandPack() (the whole library) uses -- see that helper's comment.
  function headerShareButton(song) {
    return el('button', {
      type: 'button', class: 'panel-songs-action-share', text: 'Share',
      onclick: () => {
        const fileBase = (song.title || 'song').replace(/[^\w.-]+/g, '_') || 'song';
        try {
          downloadBandPackOf(song.title, [song], fileBase + '.bandpack');
        } catch (e) {
          say(t('songs.say.shareFailed', { reason: e && e.message ? e.message : String(e) }), 'no');
          return;
        }
        say(t('songs.say.shared', { title: song.title, file: fileBase + '.bandpack' }), 'ok');
      },
    });
  }

  // "Save a copy": library.add() under a new title, see saveCopyOf() above.
  function headerSaveCopyButton(song) {
    return el('button', {
      type: 'button', class: 'panel-songs-action-copy', text: 'Save a copy',
      onclick: async () => {
        await saveCopyOf(song);
        say(t('songs.say.copySaved', { title: song.title }));
      },
    });
  }

  // "Print": lays out part 1 of THIS song (src/ui/editor/layout-song.js -- the same call
  // editor.js's own render() makes for the notation canvas) onto a hidden black-on-white
  // sheet (printSheetEl above), then opens the browser's print dialog the same way
  // "Print this week's report" does (src/ui/history.js): styles.css's @media print block
  // scopes its rules to body.printing-song so nothing but this sheet ends up on the page.
  function headerPrintButton(song) {
    return el('button', {
      type: 'button', class: 'panel-songs-action-print', text: 'Print',
      onclick: () => {
        if (!printSheetEl) {
          printSheetEl = el('div', { class: 'songs-print-sheet', 'aria-hidden': 'true' }, [
            el('h1'),
            document.createElement('canvas'),
          ]);
          hostEl.appendChild(printSheetEl);
        }
        printSheetEl.querySelector('h1').textContent = song.title;
        const canvas = printSheetEl.querySelector('canvas');

        const width = SHEET_WIDTH;
        const layout = songSheetLayout(song);
        canvas.width = width;
        canvas.height = layout.barCount * layout.rowHeight;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1.2;
        ctx.font = '20px serif';
        layout.rows.forEach((row) => {
          ctx.save();
          ctx.translate(0, row.y0);
          drawPrimitives(ctx, row.primitives, {});
          ctx.restore();
        });

        // Song mode (styles.css body.printing-song) stays on until the print dialog closes;
        // print() does not block in every browser, so afterprint is what ends it -- the exact
        // pattern history.js uses for body.printing-report.
        document.body.classList.add('printing-song');
        window.addEventListener('afterprint', () => document.body.classList.remove('printing-song'), { once: true });
        window.print();
      },
    });
  }

  // "Download sheet (SVG)": the same rows "Print" draws on canvas, as one standalone SVG
  // file (src/notation/draw-svg.js) with the song title as its <title> and the instrument
  // and part as its <desc>, saved through the shared triggerDownload().
  function headerSheetButton(song) {
    return el('button', {
      type: 'button', class: 'panel-songs-action-sheet', text: t('songs.sheetDownload'),
      onclick: () => {
        let svg;
        try {
          const layout = songSheetLayout(song);
          const rec = api.instrument(api.mod());
          const desc = rec && rec.name ? t('songs.sheetDesc', { instrument: rec.name }) : t('songs.sheetDescNoInstrument');
          svg = drawSVGRows(layout.rows, {}, { width: SHEET_WIDTH, height: Math.max(1, layout.barCount * layout.rowHeight), title: song.title, desc });
        } catch (e) {
          say(t('songs.sheetError', { reason: e && e.message ? e.message : String(e) }), 'no');
          return;
        }
        const fileBase = (song.title || 'song').replace(/[^\w.-]+/g, '_') || 'song';
        triggerDownload([svg], 'image/svg+xml', fileBase + '.svg');
      },
    });
  }

  // songHeader(song, libraryId): the row of plain actions above a song's
  // own practise section (P3-8) -- Edit notes, Play along, Add backing track --
  // and the file actions below it (songMoreSection). `libraryId` is null for a starter tune (not
  // yet saved anywhere a learner owns) and the library's own id otherwise;
  // called fresh every time a song is opened, so songHeaderSection.innerHTML
  // reset below also clears any Export toggle left open from a previous song.
  function songHeader(song, libraryId) {
    songHeaderSection.hidden = false;
    songHeaderSection.innerHTML = '';
    // A9: every real path into a song (a row click via openSong(), a
    // deep-link via checkOpenRequest(), Carry on's own openSong() call)
    // runs through this one function first, so this is the one place that
    // needs to close the library -- reopened by the "Back to songs" button
    // below once the whole piece is finished.
    libraryDetails.open = false;

    // The editor opens built-in songs from starterSongs only, so a groove has no Edit.
    if (!starterGrooves.includes(song)) songHeaderSection.appendChild(headerEditButton(song, libraryId));
    songHeaderSection.appendChild(headerPlayAlongButton(libraryId));
    if (FEATURES.backingTracks) songHeaderSection.appendChild(headerBackingButton(song));
    songMoreSection.hidden = false;
    songMoreSection.replaceChildren(headerExportButton(song, libraryId), headerShareButton(song), headerSaveCopyButton(song), headerPrintButton(song), headerSheetButton(song));
  }

  // A song saved before the length ceiling: say so, keep the list open. Guards openSong() and startPractice() (Carry on, hand-offs).
  function refuseIfTooLong(song) {
    const bars = songBarCount(song);
    if (bars <= MAX_SONG_BARS) return false;
    songHeaderSection.hidden = true; songMoreSection.hidden = true; practiceSection.hidden = true; practiceSection.innerHTML = ''; libraryDetails.open = true;
    say(t('songs.say.tooLong', { title: song.title, bars: bars, max: MAX_SONG_BARS }), 'no');
    return true;
  }

  function openSong(song, libraryId) {
    // A song already mid-recording (Stop and check never clicked) has its
    // mic/MIDI listener subscribed via `practice`, the module-level variable
    // every future note push reads live -- wiping practiceSection below
    // removes the Stop button but, without this, leaves that listener
    // running with nothing left to stop it: a multi-part song (parts list,
    // no auto-start below) or a 0-note song (dead end) never calls
    // startPractice() again to clean it up on its own.
    stopRecording();
    if (refuseIfTooLong(song)) return;
    songHeader(song, libraryId || null);
    practiceSection.hidden = false;
    practiceSection.innerHTML = '';
    practiceHeadingEl = el('h3', { text: song.title, id: 'songsPracticeHeading', tabindex: '-1' });
    practiceSection.appendChild(practiceHeadingEl);
    // Strum-along: a song that carries chord changes, opened on an instrument
    // that can strum, also offers its chords as a lesson of their own (a
    // typed chart, whose only part IS its chords, opens straight into it).
    const strumOffer = isChordSong(song) && canStrum(api.instrument(api.mod())) && !song.parts.some((p) => p.id === 'chords');
    if (song.parts.length > 1 || (strumOffer && song.parts.length === 1)) {
      const partList = el('ul', {});
      song.parts.forEach((part) => {
        const li = el('li', {}, [
          el('button', { type: 'button', text: 'Practice: ' + part.name, onclick: () => startPractice(song, part.id) }),
        ]);
        partList.appendChild(li);
      });
      if (strumOffer) partList.appendChild(el('li', {}, [el('button', { type: 'button', text: 'Strum the chords', onclick: () => startPractice(song, song.parts[0].id, null, { strum: true }) })]));
      practiceSection.appendChild(partList);
      // A9: a multi-part song stops here for the part choice -- startPractice()
      // (and its own focus() call) is never reached until a part is picked, so
      // this heading gets the same one-time focus right here instead.
      practiceHeadingEl.focus();
    } else if (song.parts.length === 1) {
      startPractice(song, song.parts[0].id);
    } else {
      practiceSection.appendChild(el('p', { text: 'This song has no notes to practice yet.' }));
      practiceHeadingEl.focus();
    }
  }

  // `instrumentOverride`, when given (a "Play it on…" card was clicked),
  // starts the lesson on THAT instrument instead of the learner's current
  // main-screen instrument -- picking a card never calls api.setMod(), which
  // would close this panel and jump back to the main screen; it only swaps
  // which instrument this song's lesson is built for. The saved songId/
  // partId/instrumentId, PLUS a small bounded list of saved lesson places
  // (`lessons`, src/song/lesson-resume.js), are restored on the panel's next
  // open: reopening the same song+part+instrument+arrangement+setup+tempo
  // (the seven-field `lessonKey`) lands back on the step it was left on,
  // at the same tempo-ladder rung speed; anything in that key changing
  // starts the lesson fresh, same as today. `opts.fresh` (the "Practise
  // again" button) skips the lookup outright.
  function startPractice(song, partId, instrumentOverride, opts = {}) {
    stopRecording();
    if (refuseIfTooLong(song)) return;
    // ---- Gap 2: backing track (src/ui/songs/backing-ui.js) ----
    // A song with a backing decodes it and lines the chart up with it first, then starts again
    // here with it in opts.backing (null = none, { failed } = could not be used, and why).
    pendingBacking = null;
    if (opts.backing === undefined && practice && practice.backing && practice.baseSong && practice.baseSong.id === song.id) opts = { ...opts, backing: practice.backing };
    if (opts.backing === undefined && FEATURES.backingTracks && backing.has(song.id)) {
      const token = {};
      pendingBacking = token;
      practiceSection.hidden = false;
      practiceSection.innerHTML = '';
      practiceSection.appendChild(el('p', { role: 'status', class: 'panel-songs-backing-wait', text: t('songs.backing.preparing') }));
      backing.prepare(song)
        .then((b) => { if (pendingBacking === token) startPractice(song, partId, instrumentOverride, { ...opts, backing: b }); })
        .catch(() => { if (pendingBacking === token) startPractice(song, partId, instrumentOverride, { ...opts, backing: { failed: t('songs.backing.cannotOpen') } }); });
      return;
    }
    if (practice && practice.backing && opts.backing !== practice.backing) practice.backing.player.destroy();
    // ---- end Gap 2 ----
    practiceSection.hidden = false; // a hand-off skips openSong(), which is what un-hides it for a row click
    // A song lesson has three modes on one control (never saved -- every
    // new open starts in Learn): 'learn' (today's behaviour, assistance
    // 'shown'), 'rehearse' (same views, "Play it" hidden, still 'shown')
    // and 'check' (the whole step view/fingering/hint/"Play it" hidden,
    // assistance 'none'). Anything else opts.mode names collapses to
    // 'learn', same as no mode at all.
    const mode = opts.mode === 'rehearse' || opts.mode === 'check' ? opts.mode : 'learn';
    const assistance = mode === 'check' ? 'none' : 'shown';
    // No instrument named (review's "Practise this") and a percussion part: practise it on the drum kit, not whatever pitched instrument is on the main screen (every note would be skipped).
    const partRec = song.parts.find((p) => p.id === partId);
    if (!instrumentOverride && partRec && partRec.role === 'percussion' && api.instrument('drum-kit')) instrumentOverride = api.instrument('drum-kit');
    const instrumentId = instrumentOverride ? instrumentOverride.id : api.mod();
    const instrument = instrumentOverride || api.instrument(instrumentId);
    if (!instrument) {
      practiceSection.innerHTML = '';
      practiceSection.appendChild(el('p', { text: 'Pick an instrument on the main screen first, then come back here to practice.' }));
      return;
    }
    const saved = store.get();
    const level = saved && saved.songId === song.id && saved.partId === partId && Number.isFinite(saved.level) ? saved.level : 1;
    // Strum-along: a chord song on an instrument that can strum, opened on its
    // chords part (a typed chart) or through "Strum the chords", gets the
    // chord lesson (src/song/chord-lesson.js) instead of the note lesson.
    const strumIt = canStrum(instrument) && isChordSong(song) && (partId === 'chords' || !!opts.strum);
    const makePlan = (sng, lvl) => (strumIt ? buildChordLessonPlan(sng, instrument, { level: lvl }) : buildLessonPlan(sng, partId, instrument, { level: lvl }));
    let plan = makePlan(song, level);
    // arrangement: how THIS instrument's saved setup (capo/tuning,
    // harmonica key, a measured voice range) and the song's own key change
    // what the learner is about to see (P4-6 src/song/arrange/index.js) --
    // built from the fit-to-instrument notes buildLessonPlan just produced,
    // never from the raw song, so a chord reduction or transposing search
    // fitToInstrument already applied is what gets arranged too.
    const setup = instrumentSetup(instrument, { fingeringsStore: api.store('fingerings').get(), prefs: api.db().prefs });
    const arrangement = arrangeFor(plan.fit.notes, instrument, setup, { songKey: song.key });
    // Only a voice arrangement's key move changes what is actually judged
    // (songForArrangement, P4-6): every other family's arrangement is
    // display and advice, so `arrangedSong` is `song` right back and the
    // lesson plan/clock built above stand unchanged. `practice.clock` is
    // built here too (not lazily in renderPractice) so a transposed song
    // keeps ONE source of truth for both the plan and its clock (P4-3
    // caveat) -- a transpose keeps every tick, so the clock's numbers are
    // unchanged either way, only which song they were built from differs.
    const arrangedSong = songForArrangement(song, partId, arrangement);
    if (arrangedSong !== song) plan = makePlan(arrangedSong, level);
    // Gap 2: with a backing, the lesson's tempo follows the recording (src/song/backing-align.js),
    // so every step is played, counted in and judged on the recording's own beats. The saved-place
    // key below still uses the chart's tempo, so adding a track keeps a learner's place.
    const usableBacking = opts.backing && opts.backing.alignment ? opts.backing : null;
    const playSong = usableBacking ? alignedSong(arrangedSong, usableBacking.alignment) : arrangedSong;
    if (usableBacking) plan = makePlan(playSong, level);
    // Hands (H3): only a keyboard part whose notes actually name both hands
    // (handsAvailable, src/song/hand-filter.js) offers a choice at all --
    // every other instrument/song keeps `hands` null, which handSplit()
    // below (and lessonKey/stepForHands) treats exactly like today.
    // Reopening with no explicit opts.hands (a library click, Carry on)
    // defaults to whichever hand this exact song+part+instrument slot was
    // last left on -- rememberLesson()/saveLesson() already share ONE slot
    // between a one-hand and both-hands lesson (setup.split('|')[0]), so
    // this is the same lookup, just read for its hands mark instead of its
    // step/tail. 'both' (or nothing saved yet) falls back to 'both'.
    const twoHand = handsAvailable(arrangedSong, partId, arrangement).length === 2;
    let hands;
    if (opts.hands === 'left' || opts.hands === 'right' || opts.hands === 'both') hands = opts.hands;
    else {
      const savedSlot = sanitizeLessonList((store.get() || {}).lessons)
        .find((e) => e.key.songId === song.id && e.key.partId === partId && e.key.setup.split('|')[0] === instrumentId);
      const handsMatch = savedSlot && /\|hands=(left|right)$/.exec(savedSlot.key.setup);
      hands = handsMatch ? handsMatch[1] : 'both';
    }
    if (!twoHand) hands = null;
    // lessonKey (src/song/lesson-resume.js): the seven fields that together
    // say "this is the same lesson" -- song identity+revision, part,
    // arrangement, the setup that changes what is played, the song's own
    // tempo curve, and the assistance scope (Learn and Rehearse share
    // 'shown'; Check is always 'none'). Unless a fresh start was asked
    // for, a saved place matching this exact key is looked up and resumed;
    // anything in the key differing (a note edit, another part, a capo/
    // tuning/harp-key/instrument change, a tempo change) means no match, so
    // the lesson starts at step 1 with no message, same as always. Check
    // never reads (or, in saveLesson() below, writes) the saved-place list
    // at all, so it always starts at step 1.
    const plainKey = lessonKey({ song: arrangedSong, partId, instrumentId, setup, arrangement, assistance, hands });
    // A drum plan carries the drum-order step; its saves are tagged on the
    // key's tempo field so an older save of the same part (made before that
    // step existed, whose stepIndex counts one step fewer per phrase) is
    // told apart and upgraded onto the same musical step -- see
    // upgradeLegacyDrumEntry (src/song/lesson.js).
    const isDrumPlan = plan.steps.some((s) => s.kind === 'drum-order');
    // A strum-along lesson keeps its own saved place, apart from the same part's note lesson.
    const lessonKeyValue = isDrumPlan ? { ...plainKey, tempo: plainKey.tempo + DRUM_ORDER_TEMPO_TAG } : strumIt ? { ...plainKey, tempo: plainKey.tempo + '#strum' } : plainKey;
    const savedLessons = sanitizeLessonList((store.get() || {}).lessons);
    const legacyDrumCount = plan.steps.filter((s) => s.kind !== 'drum-order').length;
    const foundEntry = mode === 'check' || opts.fresh
      ? null
      : sanitizeLessonEntry(findLesson(savedLessons, lessonKeyValue), plan.steps.length)
        || (isDrumPlan ? upgradeLegacyDrumEntry(plan, sanitizeLessonEntry(findLesson(savedLessons, plainKey), legacyDrumCount)) : null);
    // A saved entry still sitting at step 0 with an empty trailing tail
    // carries no actual progress (every fresh open writes one via
    // saveLesson() below) -- resuming it would be a false "Picking up where
    // you left off." on a lesson nothing was ever attempted on.
    const resumeEntry = foundEntry && (foundEntry.stepIndex > 0 || foundEntry.tail.length > 0) ? foundEntry : null;
    if (resumeEntry && resumeEntry.level !== level) plan = makePlan(playSong, resumeEntry.level);
    // loopTransport/loopTransportStepIndex: the tempo-ladder rung's own
    // src/audio/stretch/loop.js transport (Riff Repeater pattern) -- created
    // fresh the first time renderPractice() sees a given tempo-ladder step
    // index, so a miss/clean-loop's rate change persists across repeat
    // attempts on THE SAME rung but resets when the ladder moves to a
    // different rung (nextStep() dropping back after two misses, or
    // skipping ahead after a clean first try): each rung already has its own
    // fixed bpm, so starting that rung's fine-grained rate back at full
    // speed is the simplest reading of "fresh rung, fresh ladder".
    // repair: null | { step, returnTo } -- a short isolated exercise (see
    // advance() below and src/core/teaching.js repairFor) that a check-phase
    // step's SECOND consecutive fail on the SAME thing drops into. Starting
    // (or re-starting) a lesson here always begins with a fresh object, so
    // switching songs/instruments or hitting "Practise again" clears any
    // repair in progress along with everything else practice-local.
    // clock: the ONE song clock (src/song/clock.js createSongClock) every
    // step's playback (playPhrase), capture judging (finishRecording) and
    // this song's own tempo-change readout (renderPractice below) are timed
    // on -- built once per practice session, not per step, so a phrase
    // crossing a tempoMap change plays, counts in and is judged against the
    // same tempo curve throughout.
    practice = { song: playSong, backing: usableBacking, backingNote: opts.backing && opts.backing.failed ? opts.backing.failed : null, baseSong: song, partId, instrument, instrumentId, plan, arrangement, results: resumeEntry ? resumeEntry.tail.slice() : [], stepIndex: resumeEntry ? resumeEntry.stepIndex : 0, repair: null, interlude: null, transferNote: null, recording: false, countingIn: false, countInTimer: null, playedEvents: [], recordStartSec: 0, stop: null, loopTransport: null, loopTransportStepIndex: null, clock: createSongClock(playSong), strum: strumIt, mode, assistance, hands, lastCheckVerdict: null, lessonKey: lessonKeyValue, resumeRate: resumeEntry ? resumeEntry.rate : null, returnTo: opts.returnTo || null, speedSlot: speedKey(song.id, partId), speed: speedFor(speedLedger(), speedKey(song.id, partId)), speedRecord: null };
    currentPractice = practice;
    if (resumeEntry) say(t('songs.say.resume'), 'ok');
    saveLesson();
    renderPractice();
    // A9: focus moves to the lesson's own heading exactly once, here --
    // where a fresh (or resumed) practice session actually begins -- never
    // from renderPractice() itself, which also reruns on every step advance
    // (Next/Your turn/Stop and check); refocusing the heading on each of
    // those would yank keyboard focus away from the control the learner
    // just pressed. F2's own nav-into-Songs focus (src/app.js, #songsHeading)
    // is unrelated -- this is the SONG's heading, reached only once a
    // specific song is opened.
    // The browser's own focus()-triggered scroll (below) only moves the
    // page when the focused element is NOT already inside the viewport,
    // and even then it picks whichever edge is nearest -- not "top". At a
    // tall/wide-enough viewport (tablet, desktop, 200%-zoomed phone text)
    // the heading can already sit inside view while everything stacked
    // below it (step title, staff, "Play it") still runs off the bottom.
    // Forcing an explicit top alignment here, right after the practice view
    // has rendered and BEFORE focus() runs, is what actually puts the whole
    // lesson -- not just its heading -- inside the first screen at every
    // size; guarded because scrollIntoView is absent from some
    // minimal/test DOM shims.
    if (practiceHeadingEl && typeof practiceHeadingEl.scrollIntoView === 'function') {
      practiceHeadingEl.scrollIntoView({ block: 'start' });
      // Fractional (sub-pixel) layout above the heading can leave the
      // browser's own scrollTop rounded a hair PAST true "start" (e.g. the
      // heading's real document top sits at 876.625px, but scrollTop can
      // only land on 877), which then reads as the heading's top being a
      // fraction of a pixel above the viewport. Nudging back by that exact
      // fraction (never more) keeps the heading's top at or below the
      // viewport's top edge without changing which pixel a person sees.
      const overshoot = practiceHeadingEl.getBoundingClientRect().top;
      // scrollY itself only ever lands on a whole pixel, so a sub-pixel
      // nudge (e.g. -0.375) is silently rounded away to 0 -- floor() picks
      // the nearest WHOLE pixel that still clears the overshoot instead.
      if (overshoot < 0) window.scrollBy(0, Math.floor(overshoot));
    }
    if (practiceHeadingEl) practiceHeadingEl.focus();
  }

  // Replaces the three separate `store.set({...})` writes startPractice()/
  // advance() used to make (one per song open, repair drop and step move):
  // ALWAYS writes the top-level { songId, partId, instrumentId, level }
  // three characterization tests read (w-songs.test.mjs:387-390,
  // songs-feasibility.test.mjs:77, songs-progress-contract.test.mjs:30),
  // plus the bounded `lessons` list (src/song/lesson-resume.js) a finished
  // lesson (stepIndex past the end) is dropped from -- so the NEXT time this
  // song+part+instrument is opened there is nothing to resume.
  function saveLesson() {
    const level = practice.plan.level;
    const prevLessons = sanitizeLessonList((store.get() || {}).lessons);
    // Check never reads (startPractice above) or writes the saved-place
    // list: `lessons` passes through unchanged, so a Check attempt never
    // creates, moves or drops an entry another mode is relying on.
    if (practice.mode === 'check') {
      store.set({ songId: practice.song.id, partId: practice.partId, instrumentId: practice.instrumentId, level, lessons: prevLessons });
      return;
    }
    const finished = practice.stepIndex >= practice.plan.steps.length;
    const sameSlot = (e) => e.key.songId === practice.lessonKey.songId && e.key.partId === practice.lessonKey.partId && e.key.setup.split('|')[0] === practice.lessonKey.setup.split('|')[0];
    const lessons = finished
      ? prevLessons.filter((e) => !sameSlot(e))
      : rememberLesson(prevLessons, {
        key: practice.lessonKey,
        stepIndex: practice.stepIndex,
        tail: resultsTail(practice.results, practice.stepIndex),
        level,
        rate: practice.loopTransport ? practice.loopTransport.getRate() : null,
      });
    store.set({ songId: practice.song.id, partId: practice.partId, instrumentId: practice.instrumentId, level, lessons });
  }

  // "Play it on…" row (plan D8): one card per ready instrument with a
  // feasibility badge (src/song/feasibility.js -- itself built only on
  // fitToInstrument()'s real result, never a guessed score). Shown only on
  // the very first (listen) step of a lesson, before the learner has
  // attempted anything, so the badge is always seen before they commit to
  // an instrument. Computed lazily here, only for the song actually open --
  // never for the whole library up front.
  function renderPlayItOn(song, partId, currentInstrumentId, opts) {
    return renderPlayItOnCards(song, partId, currentInstrumentId, (instrument) => startPractice(song, partId, instrument, { mode: practice.mode, hands: practice.hands }), opts);
  }

  // Shared restart used by the mode control (a click on a DIFFERENT mode
  // button) and "Practise again": if the current lesson has judged steps
  // that were never logged (hide()'s own guard, above), logs that session
  // first, exactly as leaving Songs mid-lesson does, so switching mode or
  // restarting never silently drops a Learn/Rehearse session's practice
  // log row. practice.instrument (never api.mod()) is passed through so a
  // "Play it on…" instrument choice survives a mode switch or restart.
  function restart(mode, fresh, hands = practice.hands) {
    if (practice.judgedCount && !practice.sessionLogged && typeof api.logSession === 'function') {
      const summary = summarizePracticeSession(practice, api.now());
      if (summary) { practice.sessionLogged = true; api.logSession(summary); }
    }
    startPractice(practice.baseSong || practice.song, practice.partId, practice.instrument, { mode, fresh, returnTo: practice.returnTo, hands });
  }

  // The count element's own text for the current practice state: "Counting
  // in…" while the pre-try count-in is still clicking (practice.countingIn,
  // set by startRecording() below and cleared the moment real listening
  // begins), "Notes heard so far: N" once it does, empty otherwise -- shared
  // by updateCount() and renderPractice() so the two never drift apart.
  function countLabel() {
    if (!practice.recording) return '';
    if (practice.countingIn) return 'Counting in…';
    if (practice.strum) return 'Strums heard so far: ' + practice.playedEvents.length;
    return 'Notes heard so far: ' + practice.playedEvents.length;
  }

  function updateCount() {
    if (countEl) countEl.textContent = countLabel();
    else renderPractice();
  }

  // The arrangement line's own text (P4-7): P4-6's `summary` already covers
  // fretted/voice/wind/brass ("Arranged for…"/"Moved…"/"Written for…"),
  // `harpAdvice` covers the one family with no summary of its own
  // (harmonica, which reports a best-fit key instead of a written change);
  // `null` when neither has anything to say (no saved setup, no shift, no
  // written-pitch difference) means this instrument needs no line at all.
  // Arrangement "unplayable" (a note this song's arranger, not the
  // instrument's own range/chord fit, could not place -- e.g. no fingering
  // reaches it under the saved capo/tuning) is appended here rather than to
  // `.panel-songs-warn`, which is reserved for fitToInstrument's own count.
  function arrangementText(arrangement) {
    const base = arrangement.summary != null ? arrangement.summary : arrangement.harpAdvice;
    if (!base) return null;
    if (!arrangement.unplayable.length) return base;
    const n = arrangement.unplayable.length;
    return base + ' ' + n + ' note' + (n === 1 ? ' has' : 's have') + ' no comfortable fingering.';
  }

  function renderPracticeEnd() {
    markSongPassed(practice.song.id);
    practiceSection.appendChild(el('p', { text: 'Nicely done. You have played through the whole piece.' }));
    if (practice.transferNote) practiceSection.appendChild(el('p', { class: 'panel-songs-transfer-note', text: practice.transferNote }));
    // The whole-piece verdict (Check mode only): the same line shown next
    // to the heat strip on a normal step render, below, repeated here so
    // it is still visible once the last step's own strip is replaced by
    // this end screen.
    if (practice.mode === 'check' && practice.lastCheckVerdict) {
      practiceSection.appendChild(el('p', {
        class: 'panel-songs-check-result',
        text: practice.lastCheckVerdict === 'counted' ? t('songs.mode.counted') : t('songs.mode.practiceOnly'),
      }));
    }
    appendSpeedRecord();
    // "Practise again" keeps the mode and returnTo it started with
    // (restart(), above) -- a second run started from the keyboard
    // hand-off must still end with "Back to practice" (C11a), and a
    // second Check run must still be a Check.
    practiceSection.appendChild(el('button', { type: 'button', 'data-hands-free': 'try', text: 'Practice again', onclick: () => restart(practice.mode, true) }));
    practiceSection.appendChild(el('button', {
      type: 'button', text: 'Back to songs',
      onclick: () => { practice = null; currentPractice = null; practiceSection.hidden = true; libraryDetails.open = true; },
    }));
    // 'Back to practice' (C11a): only a lesson opened WITH a returnTo (the
    // kbd practice hand-off) gets this -- a song reached any other way
    // (the library list, Carry on, a challenge) has nothing to return to,
    // so it must not appear there. api.setMod() is closePanel()+setMod()
    // (src/app.js's panelApi), so this both closes Songs and lands back on
    // returnTo's practice screen in one call.
    if (practice.returnTo) {
      const returnTo = practice.returnTo;
      practiceSection.appendChild(el('button', { type: 'button', text: t('kbd.songHandoff.back'), onclick: () => { practice = null; currentPractice = null; api.setMod(returnTo); } }));
    }
  }

  function syncLoopTransport(step, stepIndex) {
    // A tempo-ladder rung gets its own loop-backing transport (see the
    // `practice = {...}` comment in startPractice() above for the reset
    // rule); any other step kind carries none.
    if (step.kind === 'tempo-ladder') {
      if (practice.loopTransportStepIndex !== stepIndex) {
        practice.loopTransport = createLoopBackingTransport();
        practice.loopTransportStepIndex = stepIndex;
        // A resumed lesson's saved ladder rate applies once, to the rung it
        // was left on -- cleared immediately after, so it never re-applies
        // if the ladder later drops back to an earlier rung.
        if (typeof practice.resumeRate === 'number') {
          practice.loopTransport.setRate(practice.resumeRate);
          practice.resumeRate = null;
        }
      }
    } else {
      practice.loopTransport = null;
      practice.loopTransportStepIndex = null;
    }
  }

  // "Step N of M" on every step (a demo or a repair names the plan step it belongs to), and
  // "Play it through": the lesson's own last step, the whole piece, judged by its usual rule.
  function renderStepPlace() {
    const { plan, stepIndex } = practice, last = plan.steps.length - 1;
    const row = el('div', { class: 'panel-songs-step-row' }, [el('span', { class: 'panel-songs-step-count', text: t('songs.stepOf', { n: Math.min(stepIndex, last) + 1, m: plan.steps.length }) })]);
    if (stepIndex < last || practice.interlude || practice.repair) row.appendChild(el('button', { type: 'button', class: 'small', text: t('songs.playThrough'), onclick: playThrough }));
    practiceSection.appendChild(row);
  }
  function playThrough() {
    stopRecording();
    stopFollow();
    practice.interlude = practice.repair = null;
    practice.stepIndex = practice.plan.steps.length - 1;
    saveLesson();
    renderPractice();
  }

  function renderStepHeading(step, stepIndex, plan) {
    if (plan.fit.unplayable.length && stepIndex === 0) {
      practiceSection.appendChild(el('p', {
        class: 'panel-songs-warn',
        text: plan.fit.unplayable.length + ' note' + (plan.fit.unplayable.length === 1 ? '' : 's') + ' in this song cannot be played on this instrument and will be skipped.',
      }));
    }
    if (plan.fit.changes.length) {
      practiceSection.appendChild(el('p', { text: 'This song was ' + plan.fit.changes.join('; ') + ' to fit your instrument.' }));
    }
    renderStepPlace();
    const titleRow = el('h4', { text: stepTitle(step, practice.instrument.kit) + ' (bars ' + (step.bars[0] + 1) + '-' + (step.bars[1] + 1) + ')' });
    if (typeof step.difficulty === 'number') {
      titleRow.appendChild(el('span', {
        class: 'panel-songs-diff-badge',
        'data-difficulty': difficultyLabel(step.difficulty).toLowerCase(),
        text: difficultyLabel(step.difficulty),
      }));
    }
    practiceSection.appendChild(titleRow);
  }

  function renderStepBody(step) {
    // Staff view (P4-8): the step's own bars, on this instrument's clef,
    // in written pitch and written key -- pure layout in staffView(), drawn
    // here so a transposing instrument's arrangementLine caption above
    // (P4-7) and this view's own canvas aria-label never say two different
    // things. Skipped only when the step has no notes at all (a repair step
    // never reaches here; a chained/whole step with real notes always has
    // step.bars).
    // A percussion part (P4-12) gets its own kit staff instead of the
    // pitched staffView -- a drum piece has no pitch/key/transposition for
    // staffView's writtenMidi to resolve.
    // Check hides the whole step view (staff/tab/kit, whose aria-label
    // carries the note names), the fingering line and the step hint -- the
    // no-help attempt is meant to show nothing the learner would otherwise
    // have to recall on their own.
    // Strum-along: chords on the beat, each chord's shape, and the next chord
    // named a beat early while a try runs (src/ui/songs/strum-view.js).
    if (step.strum) {
      practice.strumViewEl = null;
      if (practice.mode !== 'check') {
        renderStrumPlay(step);
        practiceSection.appendChild(el('p', { text: stepHint(step) }));
      }
      return;
    }
    if (step.notes.length && renderPlay(step)) {
      if (practice.mode !== 'check') practiceSection.appendChild(el('p', { text: stepHint(step) }));
      return;
    }
    if (practice.mode !== 'check') {
      if (step.notes.length) {
        renderStepView(practiceSection, staffView(practice.song, step, practice.instrument, practice.arrangement));
      }
      // A step with no Play view picture: a rhythm step (when, not what: no
      // tab, frets or fingers), or an instrument the Play view does not draw.
      // Bowed and harmonica get a one-line fingering caption from the SAME
      // arrangement as arrangementLine above; wind, brass, voice and mallets
      // have nothing more to add.
      const pictured = practice.instrument.kit || PICTURED.includes(practice.arrangement.family);
      if (step.notes.length && !pictured) {
        const fingering = fingeringLine(step, practice.arrangement, practice.instrument, practice.plan.fit.notes);
        if (fingering) practiceSection.appendChild(el('p', { class: 'panel-songs-fingering', text: fingering.text }));
      }
      // "How to play this" (C1b): the SAME Fingerings-panel diagram/
      // description for THIS instrument and the step's earliest-starting
      // note, collapsed by default, right under the step view above. Kept
      // only where the Play view draws no picture (bowed, wind, brass, voice,
      // harmonica, mallets): the fretboard, keyboard and kit pictures replaced
      // it, and on a rhythm step it would give the notes away. Absent for an
      // instrument with no how diagram at all (renderHowInline's own guard).
      if (step.notes.length && !pictured) {
        const active = step.notes.reduce((a, b) => (b.start < a.start ? b : a));
        renderHowInline(practiceSection, practice.instrument, active.midi, instrumentSetup(practice.instrument, { fingeringsStore: api.store('fingerings').get(), prefs: api.db().prefs }));
      }
      practiceSection.appendChild(el('p', { text: stepHint(step) }));
    }
  }

  function renderStepTempo(step) {
    // A phrase whose own span crosses a tempoMap change (practice.clock's
    // changesBetween, src/song/clock.js) is told so before the learner plays
    // it -- never for an untimed (bpm 0, "pitches") step, which has no
    // tempo to name in the first place. Skipped only when nothing (no
    // notes) is judged in the step at all.
    // Gap 2: with a backing the tempo follows the recording beat by beat, so it is named once
    // instead of listing every small change the band makes.
    if (step.bpm > 0 && step.notes.length && backingOn(step)) {
      practiceSection.appendChild(el('p', { class: 'panel-songs-tempo', text: t('songs.backing.tempo', { beats: Math.round(effectiveBpm(step)) }) }));
    } else if (step.bpm > 0 && practice.clock && step.notes.length) {
      const stepEndTick = Math.max(...step.notes.map((n) => n.start + n.dur));
      const changes = practice.clock.changesBetween(step.originTick, stepEndTick);
      if (changes.length) {
        practiceSection.appendChild(el('p', { class: 'panel-songs-tempo', text: tempoChangeText(step, changes, practice.song) }));
      }
    }
    // Plain-word readout of the tempo ladder's own current rate (100% =
    // this rung's written bpm; a miss earlier steps it down, a clean loop
    // steps it back up -- see finishRecording() below and
    // src/ui/songs/loop-backing.js).
    if (step.kind === 'tempo-ladder' && practice.loopTransport) {
      practiceSection.appendChild(el('p', { class: 'panel-songs-rate', text: rateLabel(practice.loopTransport.getRate()) }));
    }
  }

  function renderStepTransport(step) {
    // One .panel-songs-transport row holds the buttons so a phone can keep it on screen (styles.css, F14).
    const bar = el('div', { class: 'panel-songs-transport' });
    practiceSection.appendChild(bar);
    // "Play it" (the demo) is Learn-only -- Rehearse and Check are both
    // meant to be played without hearing it first.
    if (practice.mode === 'learn') {
      const playBtn = el('button', { type: 'button', text: t('songs.step.play'), onclick: () => playPhrase(step) });
      bar.appendChild(playBtn);
    }

    // "Play it for me": plays this part to the MIDI keyboard the learner picked in the io strip. Only once an
    // output is picked (nothing to send to otherwise), and never in Check mode where hearing it gives the answer away.
    if (practice.mode !== 'check' && api.midiOut && api.midiOut.ready()) {
      const song = practice.song, partIndex = Math.max(0, song.parts.findIndex((p) => p.id === practice.partId));
      const label = () => (api.midiOut.playing() ? t('songs.playForMeStop') : t('songs.playForMe'));
      const forMeBtn = el('button', { type: 'button', class: 'panel-songs-play-for-me', text: label(), onclick: () => { if (api.midiOut.playing()) api.midiOut.stop(); else api.midiOut.play(song, partIndex, () => { forMeBtn.textContent = label(); }); forMeBtn.textContent = label(); } });
      bar.appendChild(forMeBtn);
    }

    const split = handSplit(step);
    if (step.passRule && !split.assessed) {
      // The chosen hand rests through this whole step -- nothing to judge,
      // so there is no "Your turn": just listen (if Learn/Rehearse played
      // it above) and move on. See advance()'s `opts.unassessed` branch,
      // which skips credit/mastery/the learning-event row/nextStep's own
      // pass-count entirely for this step.
      practiceSection.appendChild(el('p', {
        class: 'panel-songs-hands-rest',
        text: practice.hands === 'left' ? t('songs.hands.restLeft') : t('songs.hands.restRight'),
      }));
      bar.appendChild(el('button', { type: 'button', 'data-hands-free': 'next', text: t('songs.step.next'), onclick: () => advance(true, null, 0, { unassessed: true }) }));
    } else if (step.passRule) {
      const recordBtn = el('button', {
        type: 'button',
        'data-hands-free': 'try',
        text: practice.recording ? t('songs.step.stopCheck') : t('songs.step.yourTurn'),
        onclick: () => (practice.recording ? finishRecording(step) : startRecording(step)),
      });
      bar.appendChild(recordBtn);
      countEl = el('p', { class: 'panel-songs-count', text: countLabel() });
      bar.appendChild(countEl);
      appendLatencyLine(step);
    } else {
      bar.appendChild(el('button', { type: 'button', 'data-hands-free': 'next', text: t('songs.step.next'), onclick: () => advance(true, null) }));
    }
  }

  function renderModeControl() {
    // The mode control (Learn/Rehearse/Check, on one control -- the mode is
    // chosen per lesson and is not saved). Placed after the transport, on
    // normal step renders only (never here on the end screen or in repair,
    // both of which return early above) -- keeps songs-lesson-first's
    // "Play it within a phone's first screen" unchanged. Clicking a
    // different mode restarts the lesson in it; clicking the current mode
    // does nothing.
    const modeGroup = el('div', { class: 'panel-songs-mode', role: 'group', 'aria-label': t('songs.mode.label') });
    // Literal ids (never built with string concatenation) so the static
    // scan (tests/unit/i18n-app-keys.test.mjs) can see every t() call this
    // file makes.
    const MODE_LABELS = { learn: t('songs.mode.learn'), rehearse: t('songs.mode.rehearse'), check: t('songs.mode.check') };
    for (const m of ['learn', 'rehearse', 'check']) {
      modeGroup.appendChild(el('button', {
        type: 'button',
        'data-mode': m,
        'aria-pressed': String(m === practice.mode),
        text: MODE_LABELS[m],
        onclick: () => { if (m !== practice.mode) restart(m, false); },
      }));
    }
    practiceSection.appendChild(modeGroup);
    const MODE_NOTES = { learn: t('songs.mode.learnNote'), rehearse: t('songs.mode.rehearseNote'), check: t('songs.mode.checkNote') };
    practiceSection.appendChild(el('p', { class: 'panel-songs-mode-note small', text: MODE_NOTES[practice.mode] }));
  }

  // "My speed" (F12): 50-100 % of the written tempo, kept per song+part.
  // The next try's backing, count-in and judging all follow it
  // (effectiveBpm above); changing it never re-renders, so a slider moved
  // with the arrow keys keeps its focus.
  function renderSpeedControl() {
    const wrap = el('div', { class: 'panel-songs-speed' });
    const input = el('input', { type: 'range', id: 'songsMySpeed', min: String(MIN_SPEED), max: String(MAX_SPEED), step: String(SPEED_STEP), value: String(practice.speed) });
    const out = el('output', { for: 'songsMySpeed', text: t('songs.speed.value', { pct: practice.speed }) });
    input.disabled = practice.recording || practice.countingIn;
    input.addEventListener('input', () => { out.textContent = t('songs.speed.value', { pct: input.value }); });
    input.addEventListener('change', () => {
      speedStore.set(withSpeed(speedLedger(), practice.speedSlot, Number(input.value)));
      practice.speed = speedFor(speedLedger(), practice.speedSlot);
    });
    wrap.append(el('label', { for: 'songsMySpeed', text: t('songs.speed.label') }), input, out);
    practiceSection.appendChild(wrap);
  }

  function appendSpeedRecord() {
    const r = practice.speedRecord;
    if (!r) return;
    practiceSection.appendChild(el('p', {
      class: 'panel-songs-speed-record',
      text: r.prev === null ? t('songs.speed.record', { pct: r.speed }) : t('songs.speed.recordUp', { pct: r.speed, prev: r.prev }),
    }));
  }

  function renderHandsControl(step) {
    // Hands (H3): only a two-hand keyboard song ever sets practice.hands to
    // anything but null (startPractice above) -- a melody-only song, or any
    // non-keyboard instrument, shows none of this. Placed below the mode
    // control for the same reason as songs-lesson-first (see the mode
    // control's own comment above): keeps a phone's first screen unchanged.
    if (practice.hands !== null) {
      const handsGroup = el('div', { class: 'panel-songs-hands', role: 'group', 'aria-label': t('songs.hands.label') });
      // Literal ids (never built with string concatenation) so the static
      // scan (tests/unit/i18n-app-keys.test.mjs) can see every t() call this
      // file makes.
      const HAND_LABELS = { both: t('songs.hands.both'), right: t('songs.hands.right'), left: t('songs.hands.left') };
      for (const h of ['both', 'right', 'left']) {
        handsGroup.appendChild(el('button', {
          type: 'button',
          'data-hands': h,
          'aria-pressed': String(h === practice.hands),
          text: HAND_LABELS[h],
          onclick: () => { if (h !== practice.hands) restart(practice.mode, false, h); },
        }));
      }
      practiceSection.appendChild(handsGroup);
      // The prep line: names each hand's own earliest-start note in this
      // step, in the learner's own note-naming preference (src/core/
      // note-names.js) -- omitted for a hand with nothing to play here (the
      // rest line above already says so on a judged step; a listen step with
      // a resting hand just gets no line at all).
      const earliestOf = (hand) => step.notes.filter((n) => (hand === 'lh' ? n.hand === 'lh' : n.hand !== 'lh')).reduce((a, b) => (a == null || b.start < a.start ? b : a), null);
      const rhNote = earliestOf('rh');
      const lhNote = earliestOf('lh');
      const sentences = [];
      if (practice.hands !== 'left' && rhNote) sentences.push(t('songs.hands.startRight', { note: noteName(rhNote.midi, true) }));
      if (practice.hands !== 'right' && lhNote) sentences.push(t('songs.hands.startLeft', { note: noteName(lhNote.midi, true) }));
      if (sentences.length) practiceSection.appendChild(el('p', { class: 'panel-songs-hands-prep', text: sentences.join(' ') }));
    }
  }

  function renderStepFeedback(stepIndex) {
    // A transfer note (advance() below): the passage just passed had no next
    // section, so a review of it was queued for a later session.
    if (practice.transferNote) practiceSection.appendChild(el('p', { class: 'panel-songs-transfer-note', text: practice.transferNote }));
    // A review queued in an EARLIER session, offered on this song's first step
    // (never in Check, which shows the learner nothing to lean on).
    if (stepIndex === 0 && practice.mode !== 'check') {
      dueReviews(reviewQueue(), { songId: practice.song.id, partId: practice.partId, before: sessionStartedAt }).forEach((r) => {
        practiceSection.appendChild(el('p', { class: 'panel-songs-review-due', text: t('songs.review.due', { bars: (r.bars[0] + 1) + '-' + (r.bars[1] + 1) }) }));
      });
    }

    // Check verdict (advance() below sets/clears it): whether the last
    // passed judged try actually counted, or was practice only -- shown
    // next to the heat strip.
    if (practice.mode === 'check' && practice.lastCheckVerdict) {
      practiceSection.appendChild(el('p', {
        class: 'panel-songs-check-result',
        text: practice.lastCheckVerdict === 'counted' ? t('songs.mode.counted') : t('songs.mode.practiceOnly'),
      }));
    }
    appendSpeedRecord();

    // The last judged try's bar-by-bar result (advance() below), kept on
    // screen until the learner starts another try (startRecording() clears
    // it) so they can read it while deciding what to do next.
    renderVerdict();
    // The last try's marks stay in the marks row's own place (renderMarksSlot), with the bar strip.
    if (practice.lastHeat) {
      practiceSection.appendChild(renderBarStrip(practice.lastHeat, practice.lastHeatBars, practice.mode !== 'check'));
    }
    if (practice.lastAssessed) {
      practiceSection.appendChild(renderAssessedList(practice.lastAssessed));
    }
    if (practice.lastTry && practice.lastTry.events.length) {
      practiceSection.appendChild(el('button', { type: 'button', class: 'panel-songs-hear-try', text: t('songs.hearTry'), onclick: playTry }));
    }
  }

  // ---- Gap 2: backing track helpers ----
  // A refusal the backing controller has already put into the learner's language (t()).
  function sayRefusal(text) { say(text, 'no'); }
  function backingOn(step) {
    return !!(practice && practice.backing && !practice.backing.off && step && step.bpm > 0 && step.kind !== 'drum-order' && step.kind !== 'pitches');
  }
  // A drum kit's mic stops counting once an e-kit is connected (kitMicOff); a MIDI instrument never uses it.
  // One rule with listenDrumKit and the try's wait clock (#638): a connected port is an e-kit only when
  // api.midiKitConnected() says so (learned pads or a channel-10 note), so a MIDI keyboard beside an
  // acoustic kit leaves the microphone as the kit, on screen and in the judge.
  function backingUsesMic() {
    if (practice.instrument.kit) return !(kitMicOff() || api.midiKitConnected());
    return practice.instrument.input !== 'midi';
  }
  function practiceLatencyMs() {
    const ms = practice && practice.backing ? backing.latencyMs() : null;
    return ms != null ? ms : songLatencyMs(api.db());
  }
  function stepEndTick(step) {
    const last = step.notes.reduce((m, n) => Math.max(m, n.start + n.dur), step.originTick);
    if (!Array.isArray(step.bars)) return last;
    const bounds = barsOf(practice.song);
    return Math.max(last, bounds[Math.min(step.bars[1] + 1, bounds.length - 1)]);
  }
  function playBackingFor(step, at) {
    backing.playStep(practice.backing, { song: practice.song, originTick: step.originTick, endTick: stepEndTick(step), scale: effectiveBpm(step) / practice.clock.bpmAt(step.originTick), at });
  }
  function restartWithBacking() {
    startPractice(practice.baseSong, practice.partId, practice.instrument, { mode: practice.mode, strum: practice.strum, backing: practice.backing });
  }
  function hearBar1() {
    const b = practice.backing;
    if (!api.audio()) return;
    const bounds = barsOf(practice.song);
    const n = practice.song.metre.num;
    const spb = (60 / practice.clock.bpmAt(0)) * (4 / practice.song.metre.den);
    const at0 = api.now() + 0.15;
    for (let i = 0; i < n * 2; i++) api.click(at0 + i * spb, i % n === 0);
    backing.playStep(b, { song: practice.song, originTick: 0, endTick: bounds[Math.min(1, bounds.length - 1)], scale: 1, at: at0 + n * spb });
  }
  function parseClock(text) {
    const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(String(text || ''));
    return m ? (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]) : NaN;
  }
  function checkbox(label, checked, onchange) {
    const box = el('input', { type: 'checkbox' });
    box.checked = !!checked;
    box.addEventListener('change', () => onchange(box.checked));
    return el('label', { class: 'panel-songs-backing-opt' }, [box, el('span', { text: ' ' + label })]);
  }
  function renderBackingBar() {
    const b = practice.backing;
    if (!b && !practice.backingNote) return;
    const box = el('div', { class: 'panel-songs-backing', role: 'group', 'aria-label': t('songs.backing.group') });
    practiceSection.appendChild(box);
    if (!b) { box.appendChild(el('p', { text: practice.backingNote })); return; }
    box.appendChild(el('p', { text: t('songs.backing.playing', { name: b.record.name }) }));
    backing.summary(b).forEach((line) => box.appendChild(el('p', { class: 'small', text: line })));
    const level = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(b.player.level()) });
    level.addEventListener('input', () => backing.setLevel(b, Number(level.value)));
    level.addEventListener('change', () => renderPractice());
    box.appendChild(el('label', { class: 'panel-songs-backing-level' }, [el('span', { text: t('songs.backing.level') + ' ' }), level]));
    box.appendChild(checkbox(t('songs.backing.guide'), b.guide, (v) => { b.guide = v; }));
    box.appendChild(checkbox(t('songs.backing.click'), b.click, (v) => { b.click = v; }));
    box.appendChild(checkbox(t('songs.backing.off'), b.off, (v) => { b.off = v; renderPractice(); }));
    if (practice.stepIndex === 0 || b.alignment.lowBars.length) {
      const row = el('div', { class: 'panel-songs-backing-nudge', role: 'group', 'aria-label': t('songs.backing.bar1') });
      row.appendChild(el('span', { text: t('songs.backing.bar1') + ' ' }));
      [-0.1, -0.01, 0.01, 0.1].forEach((d) => { const shown = (d > 0 ? '+' : '\u2212') + Math.abs(d) + ' s'; row.appendChild(el('button', {
        type: 'button', text: shown,
        // The spoken name starts with the visible text (WCAG label-in-name), then says what it does.
        'aria-label': shown + ', ' + t(d > 0 ? 'songs.backing.later' : 'songs.backing.earlier', { sec: Math.abs(d) }),
        onclick: () => backing.setAnchor(practice.baseSong, b, 0, b.alignment.offsetSec + d).then((r) => { if (!r.ok) sayRefusal(r.reason); restartWithBacking(); }),
      })); });
      row.appendChild(el('button', { type: 'button', text: t('songs.backing.hearBar1'), onclick: hearBar1 }));
      box.appendChild(row);
    }
    if (b.alignment.lowBars.length) {
      const barIn = el('input', { type: 'number', min: '1', max: String(b.alignment.barStartSec.length - 1), inputmode: 'numeric', size: '4' });
      const timeIn = el('input', { type: 'text', inputmode: 'decimal', size: '7', placeholder: '1:02.50' });
      const pin = () => {
        const bar = Number(barIn.value) - 1, sec = parseClock(timeIn.value);
        if (!Number.isInteger(bar) || bar < 0 || !Number.isFinite(sec)) { say(t('songs.backing.pinBad'), 'no'); return; }
        backing.setAnchor(practice.baseSong, b, bar, sec).then((r) => { if (!r.ok) sayRefusal(r.reason); restartWithBacking(); });
      };
      box.appendChild(el('div', { class: 'panel-songs-backing-pin' }, [
        el('label', {}, [el('span', { text: t('songs.backing.pinBar') + ' ' }), barIn]),
        el('label', {}, [el('span', { text: ' ' + t('songs.backing.pinAt') + ' ' }), timeIn]),
        el('button', { type: 'button', text: t('songs.backing.pin'), onclick: pin }),
      ]));
    }
    if (b.off) return;
    const gate = backing.gateState(b, backingUsesMic());
    if (gate === 'calibrate') {
      box.appendChild(el('p', { class: 'panel-songs-backing-gate', text: t('songs.backing.needCal') }));
      const area = el('div');
      box.appendChild(el('button', { type: 'button', text: t('songs.backing.setTiming'), onclick: (e) => { e.target.disabled = true; backing.calibrate(area, () => renderPractice()); } }));
      box.appendChild(area);
    } else if (gate === 'bleed') {
      box.appendChild(el('p', { class: 'panel-songs-backing-gate', text: b.bleed && !b.bleed.ok ? b.bleed.message : t('songs.backing.needMic') }));
      box.appendChild(el('button', { type: 'button', text: t('songs.backing.checkMic'), onclick: (e) => {
        e.target.disabled = true;
        e.target.textContent = t('songs.backing.checking');
        backing.checkBleed(b).then(() => renderPractice());
      } }));
    }
  }
  function headerBackingButton(song) {
    let box = null;
    const label = () => (backing.has(song.id) ? t('songs.backing.header.change') : t('songs.backing.header.add'));
    const btn = el('button', {
      type: 'button', class: 'panel-songs-action-backing', text: label(),
      onclick: () => {
        if (box) { box.remove(); box = null; return; }
        box = backingControls(song, () => { btn.textContent = label(); });
        songHeaderSection.appendChild(box);
      },
    });
    return btn;
  }
  function backingControls(song, relabel) {
    const box = el('div', { class: 'panel-songs-backing-add', role: 'group', 'aria-label': t('songs.backing.group') });
    box.appendChild(el('p', { class: 'small', text: t('songs.backing.help') }));
    const status = el('p', { role: 'status' });
    const { label: pickLabel, input } = fileButton({ text: t('songs.backing.choose'), accept: 'audio/*,.mp3,.wav,.m4a,.ogg,.flac' });
    const removeSlot = el('div');
    const restartSame = (b) => {
      if (!(practice && practice.baseSong && practice.baseSong.id === song.id)) return;
      if (practice.backing) { practice.backing.player.destroy(); practice.backing = null; }
      startPractice(practice.baseSong, practice.partId, practice.instrument, b === undefined ? { mode: practice.mode, strum: practice.strum } : { mode: practice.mode, strum: practice.strum, backing: b });
    };
    const renderRemove = () => {
      removeSlot.innerHTML = '';
      if (!backing.has(song.id)) return;
      removeSlot.appendChild(el('button', {
        type: 'button', text: t('songs.backing.remove'),
        onclick: async () => { await backing.remove(song.id); status.textContent = t('songs.backing.removed'); relabel(); renderRemove(); restartSame(null); },
      }));
    };
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      status.textContent = t('songs.backing.reading');
      let res;
      try { res = await backing.addFile(song, file); } catch (e) { res = { ok: false, reason: t('songs.backing.cannotOpen') }; }
      input.value = '';
      if (!res.ok) { status.textContent = res.reason; return; }
      status.textContent = t('songs.backing.added', { name: file.name });
      kept();
    });
    const kept = () => { relabel(); renderRemove(); restartSame(undefined); };
    box.appendChild(pickLabel);
    box.appendChild(status);
    box.appendChild(removeSlot);
    renderRemove();
    // Gap 1: Mute a part where the Windows app's separator exists; elsewhere one line says so.
    const offer = muteOffer(FEATURES.muteParts, window.bandCoachSeparator);
    if (offer) box.appendChild(muteSection(offer, { bridge: window.bandCoachSeparator, backing, song, onKept: kept, onDraftDrums: (d) => draftFromDrums(d, song) }));
    return box;
  }
  // ---- end Gap 2 helpers ----

  // Plan Gap 1 item 5: the muted drums become a draft drum chart, saved like an import and opened
  // on the normal review screen with its unsure hits listed (the same order as importAudioFile).
  async function draftFromDrums(d, song) {
    const mono = new Float32Array(d.left.length);
    for (let i = 0; i < mono.length; i++) mono[i] = (d.left[i] + d.right[i]) / 2;
    const r = draftDrumChart({ samples: mono, sampleRate: d.sampleRate, beats: d.beats, downbeats: d.downbeats, title: t('songs.drumDraft.title', { title: song.title }) });
    if (!r.ok) return { ok: false, reason: t(r.reasonKey, r.params) };
    let storedId;
    try { storedId = await library.add(r.song, { now: Date.now() }); } catch (e) { return { ok: false, reason: t('songs.say.songSaveFailed', { reason: e && e.message ? e.message : String(e) }) }; }
    // Hits in the chart that it is unsure of are already listed by the review screen (their low
    // confidence), so they get one summary line; each drum left out gets its own. All of them
    // gate "Practice this", counted one per hit.
    const check = draftCheckList(r.unsure);
    const warnings = check.lines.map((l) => t(l.key, l.params));
    setSongStatus(markDraft, storedId, { needsCheck: check.count, source: 'file', originalAudioKept: false });
    // Muting just restarted the lesson, and its backing may still be decoding: drop that restart
    // (startPractice's pendingBacking token) so the lesson cannot reopen over the review screen.
    pendingBacking = null;
    practice = null; currentPractice = null; practiceSection.hidden = true; songHeaderSection.hidden = true; songMoreSection.hidden = true; libraryDetails.open = true;
    if (!addSongOpen) toggleAddSong();
    renderAddReview({ ...r.song, id: storedId }, warnings, null, check.count);
    const title = resultEl.querySelector('h4');
    if (title) { title.setAttribute('tabindex', '-1'); title.focus(); }
    await refreshList();
    return { ok: true };
  }

  function renderPractice() {
    countEl = null;
    practice.verdictInSlot = false;
    practiceSection.innerHTML = '';
    practice.pics = []; practice.kitPic = practice.cueLineEl = practice.playWrap = null;
    const shown = practice.interlude || (practice.repair && practice.repair.step) || practice.plan.steps[practice.stepIndex];
    if (practice.follow && practice.follow.step !== shown) { stopFollow(); if (!practice.recording && practice.beatGuide) { practice.beatGuide.stop(); practice.beatGuide = null; } }
    if (practice.beatGuide && practice.beatGuide.rest) { practice.beatGuide.stop(); practice.beatGuide = null; }
    practiceHeadingEl = el('h3', { text: practice.song.title, id: 'songsPracticeHeading', tabindex: '-1' });
    practiceSection.appendChild(practiceHeadingEl);
    const arrangementLine = arrangementText(practice.arrangement);
    if (arrangementLine) practiceSection.appendChild(el('p', { class: 'panel-songs-arrangement', text: arrangementLine }));
    renderBackingBar();
    const { plan, stepIndex } = practice;
    if (!plan.steps.length && plan.fit && plan.fit.unplayable.length) {
      // Every note skipped on this instrument: nothing to play, so say so -- never the "played it" end screen or a passed mark. (A part with no notes at all still finishes at once, as before.)
      practiceSection.appendChild(el('p', { text: t('songs.unplayablePart', { name: practice.instrument.name }) }));
      practiceSection.appendChild(renderPlayItOn(practice.song, practice.partId, practice.instrumentId)); // the way out the message promises
      practiceSection.appendChild(el('button', { type: 'button', text: 'Back to songs', onclick: () => { practice = null; currentPractice = null; practiceSection.hidden = true; libraryDetails.open = true; } }));
      return;
    }
    if (stepIndex >= plan.steps.length) {
      renderPracticeEnd();
      return;
    }
    // A drum step takes the screen: a new step brings the lesson panel to the top.
    if (practice.instrument.kit && practice.scrolledFor !== shown) { practice.scrolledFor = shown; requestAnimationFrame(() => practiceSection.scrollIntoView({ block: 'start' })); }
    if (practice.interlude) {
      renderInterlude(practice.interlude);
      return;
    }
    if (practice.repair) {
      renderRepairStep(practice.repair.step);
      return;
    }
    const step = plan.steps[stepIndex];
    syncLoopTransport(step, stepIndex);
    renderStepHeading(step, stepIndex, plan);
    renderStepBody(step);
    if (!practice.beatGuide) practice.beatGuide = restStrip(step);
    attachBeatGuide(); // above the transport, which is fixed to the bottom of a phone's screen
    practice.verdictInSlot = renderMarksSlot(step);
    renderStepTempo(step);
    renderStepTransport(step);
    renderWaitControl(step);
    renderModeControl();
    renderHandsControl(step);
    if (step.kind !== 'drum-order') renderSpeedControl(); // untimed: no tempo to follow, so nothing to slow down
    renderStepFeedback(stepIndex);
    // A9: moved from ahead of titleRow/the notation/the transport (playBtn
    // above) to here, below all of it -- 28 instrument cards used to sit
    // between the song title and "Play it", pushing the transport itself
    // out of a phone's first screen even once the library (above) stopped
    // doing the same. Still exactly one step's worth of scrolling, still
    // shown only on the lesson's first (listen) step, same as before.
    const playOn = stepIndex === 0 && renderPlayItOn(practice.song, practice.partId, practice.instrumentId, { hideAlone: true }); // none when the instrument in use is the only card
    if (playOn) practiceSection.appendChild(playOn);
  }

  // A demo or transfer step (src/core/teaching.js interludeAfter): never
  // judged, no record button, nothing pushed onto practice.results -- "Next"
  // just clears it and the plan step nextStep already picked shows. A demo
  // plays the passage slowly once when it opens (the click that got here
  // is the gesture the audio needs) and again on "Play it slowly".
  function renderInterlude(step) {
    const span = (b) => t('songs.bars', { from: b[0] + 1, to: b[1] + 1 });
    renderStepPlace();
    if (step.kind === 'demo') {
      practiceSection.appendChild(el('h4', { text: t('songs.demo.title') + ' (' + span(step.bars) + ')' }));
      practiceSection.appendChild(el('p', { text: t('songs.demo.body') }));
      if (step.notes.length && !renderPlay(step)) renderStepView(practiceSection, staffView(practice.song, step, practice.instrument, practice.arrangement));
      practiceSection.appendChild(el('button', { type: 'button', text: t('songs.demo.again'), onclick: () => playPhrase(step) }));
      playPhrase(step);
    } else {
      practiceSection.appendChild(el('h4', { text: t('songs.transfer.title') }));
      practiceSection.appendChild(el('p', { text: t('songs.transfer.body', { from: span(step.fromBars), to: span(step.toBars) }) }));
    }
    practiceSection.appendChild(el('button', { type: 'button', 'data-hands-free': 'next', text: t('songs.step.next'), onclick: () => { practice.interlude = null; renderPractice(); } }));
  }

  // A repair step (src/core/teaching.js repairFor) is a handful of notes,
  // not a phrase -- no "Play it on…" cards, no unplayable-note warning, no
  // difficulty badge (repairFor's step never carries one). Just what it is
  // ("Fix one thing: …"), what to do ("Just these notes…"), and the same
  // play/record controls every other passRule'd step gets.
  // The still strip a timed step shows at rest (beat-guide.js `rest`): the same size as the moving
  // one Play it and Your turn bring, so neither moves anything. None where a try draws no runway:
  // an untimed step, a strum step, Check, or after the Play view's guard turned the strip off.
  function restStrip(step) {
    if (practice.recording || !step || !(isTimedStep(step) && step.bpm > 0) || step.strum || practice.guardFailed === step || !step.notes.length) return null;
    const list = stepCueList(step);
    if (!list.allowed.runway || !list.cues.length || list.cues[0].startSec === null) return null;
    return createBeatGuide({ rest: true, countTimes: [], originSec: 0, spec: guideSpec({ song: practice.song, cueList: list, kit: !!practice.instrument.kit, leftHanded: leftHanded(), hands: !!practice.hands }), now: () => 0, latencyMs: 0, click: () => {}, clicksOn: false });
  }
  function attachBeatGuide() {
    if (practice.beatGuide) practice.beatGuide.attach(practice.playWrap || practiceSection, !!practice.playWrap);
  }
  // The marks row's place (try-marks.js), right under the strip, on every step a try will mark: held
  // from the start at the row's fullest size (marksSpace, never seen), with Wait for me's line above
  // it when that is on, so Your turn, the marks coming in and the try ending move nothing below it.
  // At rest it shows the empty row (a dashed box per note) with every word of the key, during a try
  // the live row and Wait for me's line, after a try that try's marks.
  const marksSlotFor = (step) => !!step.passRule && step.notes.length > 0 && handSplit(step).assessed && marksOnFor(step);
  function renderMarksSlot(step) {
    if (!marksSlotFor(step)) return;
    const run = practice.recording ? practice.run : null, list = run ? run.list : stepCueList(step), wait = run ? run.wait : waitOnFor(step);
    const timed = isTimedStep(step) && step.bpm > 0, kit = !!practice.instrument.kit, pitched = !kit && step.kind !== 'rhythm';
    const slot = el('div', { class: 'panel-songs-marks-slot' });
    // Every word the key can show on this step.
    const keys = [timed && 'on-time', (!timed || wait) && 'right', timed && 'early', timed && 'late', 'missed', 'wrong', pitched && 'heard'].filter(Boolean);
    // "Wait for me": what it waits for, and Skip this one (Space and the foot switch press it too).
    if (run && run.wait) {
      practice.waitEl = el('p', { class: 'panel-songs-waiting', 'aria-live': 'polite' });
      slot.appendChild(el('div', { class: 'panel-songs-wait-row' }, [practice.waitEl, el('button', { type: 'button', 'data-hands-free': 'skip', text: t('wait.skip'), onclick: () => { if (practice.run) { practice.run.skip(); practice.lastFed = null; tryTick(); } } })]));
    }
    let shownVerdict = false;
    if (practice.marksView) slot.appendChild(practice.marksView.el);
    else {
      let box;
      if (practice.lastHeat && practice.lastMarks) {
        const row = marksRow(practice.lastMarks.cues, false, practice.lastMarks.right);
        row.update({ cues: practice.lastMarks.marks });
        box = row.el;
        box.classList.add('panel-songs-marks-final');
      } else box = marksRest(list.cues, keys);
      // The last try's result line takes the newest mark's line, right above the marks and Your turn.
      if (practice.lastVerdict) { box.querySelector('.panel-songs-mark-last').replaceWith(verdictLine()); shownVerdict = true; }
      slot.appendChild(box);
    }
    if (wait) {
      const what = list.cues.map((c) => c.label || '').reduce((a, b) => (b.length > a.length ? b : a), '');
      slot.appendChild(el('div', { class: 'panel-songs-wait-row panel-songs-space-wait', 'aria-hidden': 'true' }, [el('p', { class: 'panel-songs-space-waiting', text: t('wait.waiting', { what }) }), el('span', { class: 'panel-songs-space-btn', text: t('wait.skip') })]));
    }
    slot.appendChild(marksSpace(list.cues, keys));
    (practice.playWrap || practiceSection).appendChild(slot);
    return shownVerdict;
  }

  // ---- Play view (plan Part B): ONE cue list per step, built here and handed
  // to the picture, the strip, the tab, the kit staff, the chord boxes, the
  // spoken line, the follower and the guard. No view works out its own targets.
  // Built for the notes this try judges (the chosen hand) and the input in use.
  function stepCueList(step) {
    const timed = isTimedStep(step) && step.bpm > 0;
    practice.cueList = buildCueList({ song: practice.song, step: handSplit(step).step, instrument: practice.instrument, arrangement: practice.arrangement, fitNotes: practice.plan.fit.notes, mode: practice.mode, input: backingUsesMic() ? 'mic' : 'midi', rhythmOnly: step.kind === 'rhythm', timed, tickSec: (tick, origin) => phraseSec(tick, origin, effectiveBpm(step), practice.song.ticksPerQuarter, practice.clock), latencyMs: practiceLatencyMs() });
    return practice.cueList;
  }
  // Left-handed flips the fretboard and the chord boxes left to right (src/core/strings.js flipX); string order, the strip and the tab stay as they are.
  const leftHanded = () => !!instrumentSetup(practice.instrument, { fingeringsStore: api.store('fingerings').get(), prefs: api.db().prefs }).leftHanded;
  // At rest the first beat is NEXT; on the in-order step NOW is the beat to hit.
  function restState(list, step) {
    if (step.kind === 'drum-order' || (practice.order && step.kind === 'pitches')) { const i = practice.order ? practice.order.i : 0; return { now: i < list.cues.length ? i : null, next: i < list.cues.length ? list.cues[i].next : null }; }
    return { now: null, next: list.cues.length ? 0 : null };
  }
  const hasPlayView = (step) => !!(practice.instrument.kit || step.strum || PICTURED.includes(practice.arrangement.family));
  const followedList = (step) => (practice.follow && practice.follow.step === step ? practice.follow : null);
  function playWrap(step, list, withChoice) {
    const failed = practice.guardFailed === step, wrap = practice.playWrap = el('div', { class: 'panel-songs-play' });
    practiceSection.appendChild(wrap);
    if (failed) wrap.appendChild(el('p', { class: 'panel-songs-guard', role: 'status', text: t('play.guard') }));
    else if (withChoice) {
      wrap.appendChild(playChoice(api.db().prefs.playView || 'picture', (v) => {
        if (v === 'picture') delete api.db().prefs.playView; else api.db().prefs.playView = v;
        api.save();
        renderPractice();
        const b = practiceSection.querySelector('[data-play-view="' + v + '"]');
        if (b) b.focus();
      }));
    }
    return failed;
  }
  function cueLine(wrap, state, list) {
    practice.cueLineEl = el('p', { class: 'visually-hidden panel-songs-cue-line', 'aria-live': 'polite' });
    wrap.appendChild(practice.cueLineEl);
    sayCue(practice.cueLineEl, state, list, false);
  }
  // The Play view for a kit, a fretted instrument or a keyboard: the picture by
  // default, the sheet music (kit staff; staff and tab) as a choice. false when
  // this step has none (Check, a rhythm step on a pitched instrument, or an
  // instrument with no picture), so the caller shows what it showed before.
  function renderPlay(step) {
    const run = followedList(step), list = run ? run.list : stepCueList(step);
    const kind = practice.instrument.kit ? 'kit' : list.fretboard ? 'fret' : practice.arrangement.family === 'keys' ? 'keys' : null;
    if (!kind || !list.allowed.picture) return false;
    const failed = playWrap(step, list, FEATURES.playView), wrap = practice.playWrap, view = failed || !FEATURES.playView ? 'sheet' : api.db().prefs.playView || 'picture';
    const state = (run && run.state) || restState(list, step);
    if (view !== 'sheet') {
      let pic;
      if (kind === 'kit') { const pieces = [...new Set(list.cues.flatMap(cuePieces))]; pic = practice.kitPic = kitPicture(kitLayout(api.db().prefs.kit, pieces), pieces); }
      else pic = kind === 'fret' ? fretPicture(list, { leftHanded: leftHanded() }) : keysPicture(list, { hands: !!practice.hands });
      wrap.appendChild(pic.svg);
      if (pic.fit) pic.fit();
      practice.pics.push(pic);
    }
    // Not your kit? The same set-up as "Set up input", one tap from here.
    if (kind === 'kit' && api.openKitSetup) wrap.appendChild(el('button', { type: 'button', class: 'small panel-songs-kit-setup', text: t('kit.setupOpen'), onclick: () => api.openKitSetup() }));
    if (view !== 'picture') {
      if (kind === 'kit') renderStepView(wrap, kitView(practice.song, step, list));
      else renderStepView(wrap, staffView(practice.song, step, practice.instrument, practice.arrangement));
      if (kind === 'fret') { const tab = renderTab(wrap, tabView(step, practice.arrangement, practice.instrument, practice.plan.fit.notes, list, barsOf(practice.song))); if (!failed) practice.pics.push(tab); }
    }
    if (kind === 'keys') {
      const fingering = fingeringLine(step, practice.arrangement, practice.instrument, practice.plan.fit.notes, list);
      if (fingering) wrap.appendChild(el('p', { class: 'panel-songs-fingering', text: fingering.text }));
    }
    // The screen never promises a check the app cannot make: a microphone hears the note, not the string.
    if (kind === 'fret' && backingUsesMic()) wrap.appendChild(el('p', { class: 'panel-songs-mic-note', text: t('play.micString') }));
    practice.pics.forEach((p) => p.show(state, list));
    cueLine(wrap, state, list);
    return true;
  }
  // A strum step: a chord box per chord (NOW solid, NEXT dashed, following the
  // strum cues) above the strum row; the shapes in words stay as the text a
  // screen reader reads. No sheet music choice: a chord chart has none.
  function renderStrumPlay(step) {
    const run = followedList(step), list = run ? run.list : stepCueList(step), failed = playWrap(step, list, false), wrap = practice.playWrap;
    const state = (run && run.state) || restState(list, step);
    const boxes = failed ? null : chordBoxes(list, { leftHanded: leftHanded() });
    if (boxes && boxes.el.childNodes.length) { wrap.appendChild(boxes.el); practice.pics.push(boxes); boxes.show(state, list); }
    practice.strumViewEl = renderStrumView(wrap, strumView(step, practice.instrument, list));
    if (practice.pics.length) practice.strumViewEl.el.querySelector('.panel-songs-strum-shapes').classList.add('visually-hidden');
    cueLine(wrap, state, list);
  }
  // Test hook (debug build only): step to plan step `step` (if given) and, for
  // every cue of the shown step's list, light it on every view on screen and read
  // back each view's stamp and the strip's (built off screen on the same spec),
  // beside the list's own names: an agreement check at every cue without playing.
  if (__DEBUG_HOOK__) window.__songsCueList = () => practice && practice.cueList && JSON.parse(JSON.stringify(practice.cueList));
  if (__DEBUG_HOOK__) window.__songsMicNote = (midi, atSec) => practice && practice.recording && !practice.countingIn && heard({ midi, atSec, source: 'mic' });
  if (__DEBUG_HOOK__) window.__songsShowCue = (i) => { const list = practice.cueList; practice.pics.forEach((p) => p.show({ now: i, next: list.cues[i].next }, list)); };
  if (__DEBUG_HOOK__) window.__songsPlayStamps = ({ step: k } = {}) => {
    if (!practice) return null;
    if (Number.isInteger(k)) { stopFollow(); practice.interlude = practice.repair = null; practice.stepIndex = k < 0 ? practice.plan.steps.length + k : k; renderPractice(); }
    const step = practice.interlude || practice.plan.steps[practice.stepIndex], list = practice.cueList;
    if (!list || !practice.pics.length) return { cues: [] };
    const guide = list.allowed.runway && !step.strum && list.cues[0].startSec !== null ? createBeatGuide({ countTimes: [], originSec: 0, spec: guideSpec({ song: practice.song, cueList: list, kit: !!practice.instrument.kit, hands: !!practice.hands }), now: () => 0, latencyMs: 0, click: () => {}, clicksOn: false, cues: list.cues }) : null;
    const out = list.cues.map((c, i) => {
      const state = { now: i, next: c.next }, after = list.cues[i + 1];
      practice.pics.forEach((p) => p.show(state, list));
      const mid = c.startSec === null ? null : c.startSec + Math.min(c.durSec, after ? after.startSec - c.startSec : Infinity) / 2;
      return { want: { now: cueNames(c).join(' '), next: cueNames(list.cues[c.next]).join(' '), text: c.targets.map((x) => x.letter).filter(Boolean).sort().join(',') }, views: practice.pics.map((p) => ({ ...p.stamp(), count: (p.svg || p.el).querySelectorAll('[data-name].is-now').length })), strip: guide && mid !== null ? guide.stampAt(mid) : null };
    });
    if (guide) guide.stop();
    const rest = restState(list, step);
    practice.pics.forEach((p) => p.show(rest, list));
    return { cues: out };
  };
  function stopFollow() {
    if (practice.follow) practice.follow.stop();
    practice.follow = null;
  }
  // NOW and NEXT follow the music from `originSec`, during the app's own
  // playback and during a try, on the strip's clock.
  function follow(step, list, originSec, now = api.now) {
    stopFollow();
    if (!list.allowed.next) return;
    practice.follow = followCues({
      list, originSec, now, latencyMs: list.latencyMs,
      picture: () => practice.pics, guide: () => practice.beatGuide,
      onCue: (state) => { sayCue(practice.cueLineEl, state, list, true); if (practice.strumViewEl) practice.strumViewEl.cue(state.now); },
      onMismatch: (info) => {
        console.warn('[band-coach] play view: ' + JSON.stringify(info));
        practice.follow = null;
        practice.guardFailed = step;
        if (practice.beatGuide) practice.beatGuide.off();
        renderPractice();
      },
      onEnd: () => {
        practice.follow = null;
        if (!practice.recording && practice.beatGuide) {
          // Back to the still strip in the same place, so the page does not jump when playback ends.
          const still = restStrip(step), playing = practice.beatGuide;
          practice.beatGuide = still && still.takePlaceOf(playing) ? still : null;
          if (!practice.beatGuide) playing.stop();
        }
        const rest = restState(list, step);
        (practice.pics || []).forEach((p) => p.show(rest, list));
        sayCue(practice.cueLineEl, rest, list, false);
      },
    });
    practice.follow.step = step;
  }
  // The app's own playback of a step: the picture (and, on a timed step, the
  // strip) follow it; an untimed step's notes sound one by one (strums 1.2 s apart).
  function followPlayback(step, at0) {
    if (practice.recording) return;
    const held = practice.beatGuide;
    if (held && !held.rest) { held.stop(); practice.beatGuide = null; }
    const list = stepCueList(step);
    if (!list.cues.length || practice.guardFailed === step) return;
    if (list.cues[0].startSec === null) { follow(step, { ...list, cues: untimedCues(list.cues, step.strum ? 1.2 : 0.55) }, at0); return; }
    if (list.allowed.runway && !step.strum) {
      practice.beatGuide = createBeatGuide({ countTimes: [], originSec: at0, spec: guideSpec({ song: practice.song, cueList: list, kit: !!practice.instrument.kit, hands: !!practice.hands }), now: api.now, latencyMs: list.latencyMs, click: api.click, clicksOn: false, cues: list.cues });
      if (!practice.beatGuide.takePlaceOf(held)) attachBeatGuide();
    }
    follow(step, list, at0);
  }
  // The in-order step: NOW is the beat the judge (judgeDrumOrder) gives the
  // next hit to. It takes the hits in order, as many per beat as the beat has
  // drums, right or wrong, so a wrong hit moves NOW on and its beat is marked
  // wrong: the picture shows what the score counts. (Before, a wrong hit left
  // NOW waiting on the right drum while the score had already used it.)
  function orderNote() {
    const o = practice.order, list = practice.cueList;
    if (!o || !list) return;
    const evs = practice.playedEvents, used = (evs.some((e) => e.source === 'midi') ? evs.filter((e) => e.source !== 'mic') : evs).length;
    let i = 0, need = 0;
    if (!practice.instrument.kit) i = orderCue(list.cues, evs, (heardMidi, targetMidi) => judgePitch({ heardMidi, targetMidi, policy: practice.instrument.octavePolicy }).ok);
    else while (i < list.cues.length && need + list.cues[i].targets.length <= used) need += list.cues[i++].targets.length;
    o.i = i;
    const state = restState(list, { kind: 'drum-order' });
    practice.pics.forEach((p) => p.show(state, list));
    sayCue(practice.cueLineEl, state, list, false);
  }

  function renderRepairStep(step) {
    const isLoop = step.kind === 'bar-loop';
    renderStepPlace();
    if (isLoop) {
      practiceSection.appendChild(el('h4', { text: t('songs.loopBar.title', { bar: step.bars[0] + 1 }) }));
      practiceSection.appendChild(el('p', { text: t('songs.loopBar.body') }));
      practiceSection.appendChild(el('p', { class: 'panel-songs-rate', text: rateLabel(practice.repair.transport.getRate()) }));
    } else {
      practiceSection.appendChild(el('h4', { text: repairTitle(step) }));
      practiceSection.appendChild(el('p', { text: 'Just these notes, then back to the phrase.' }));
    }
    attachBeatGuide();
    practice.verdictInSlot = renderMarksSlot(step);
    if (practice.mode !== 'check') {
      practiceSection.appendChild(el('button', { type: 'button', text: t('songs.step.play'), onclick: () => playPhrase(step) }));
    }
    practiceSection.appendChild(el('button', {
      type: 'button',
      'data-hands-free': 'try',
      text: practice.recording ? t('songs.step.stopCheck') : t('songs.step.yourTurn'),
      onclick: () => (practice.recording ? finishRecording(step) : startRecording(step)),
    }));
    countEl = el('p', { class: 'panel-songs-count', text: countLabel() });
    practiceSection.appendChild(countEl);
    appendLatencyLine(step);
    renderVerdict();
    if (practice.lastHeat) {
      practiceSection.appendChild(renderBarStrip(practice.lastHeat, practice.lastHeatBars, false));
    }
    if (practice.lastAssessed) {
      practiceSection.appendChild(renderAssessedList(practice.lastAssessed));
    }
    if (isLoop) practiceSection.appendChild(el('button', { type: 'button', text: t('songs.loopBar.back'), onclick: () => { stopRecording(); practice.repair = null; practice.playedEvents = []; practice.lastHeat = practice.lastHeatBars = practice.lastAssessed = practice.lastVerdict = null; renderPractice(); } }));
  }

  // One small chip per bar of `heat` that falls inside `stepBars` (the just-
  // attempted step's own [fromBar, toBar]) and actually had something judged
  // in it, plus a "Work on bar N next" line naming the single worst bar in
  // the whole heat map (worstBars ranks a bar with nothing judged last, so
  // this always lands on a bar the learner actually played).
  function renderBarStrip(heat, stepBars, loopable) {
    const wrap = el('div', { class: 'panel-songs-bar-strip', 'aria-label': 'Bar-by-bar result' });
    heat
      .filter((h) => h.bar >= stepBars[0] && h.bar <= stepBars[1] && h.grade !== 'none')
      .forEach((h) => {
        wrap.appendChild(el('span', {
          class: 'panel-songs-bar',
          'data-grade': h.grade,
          title: 'Bar ' + (h.bar + 1) + ': ' + h.hits + '/' + h.judged,
          text: String(h.bar + 1),
        }));
      });
    const worst = worstBars(heat, 1)[0];
    if (worst && (worst.grade === 'miss' || worst.grade === 'shaky')) {
      wrap.appendChild(el('p', { class: 'panel-songs-bar-worst', text: 'Work on bar ' + (worst.bar + 1) + ' next.' }));
      const loopStep = loopable ? barLoopStep(practice.plan.steps, worst.bar, barsOf(practice.song), (tk) => practice.clock.bpmAt(tk)) : null;
      if (loopStep) wrap.appendChild(el('button', { type: 'button', class: 'panel-songs-loop-bar', text: t('songs.loopBar', { bar: worst.bar + 1 }), onclick: () => startBarLoop(loopStep) }));
    }
    return wrap;
  }

  // One line per dim (src/ui/songs/assessed.js assessmentLines) naming what
  // the last judged try showed -- ok, miss, or, for a dim this step never
  // grades, plainly Not assessed and why. Sits right under the bar strip
  // until the learner starts another try (startRecording() clears
  // lastAssessed the same moment it clears lastHeat).
  function renderAssessedList(lines) {
    const list = el('ul', { class: 'panel-songs-assessed' });
    lines.forEach((line) => {
      list.appendChild(el('li', { 'data-dim': line.dim, 'data-state': line.state, text: line.text }));
    });
    return list;
  }

  // A tempo-ladder step's EFFECTIVE bpm: its own written rung bpm, scaled by
  // that rung's loop-backing transport rate (the Riff Repeater ladder --
  // src/ui/songs/loop-backing.js backingBpm()) -- 100% until a miss steps it
  // down. Every other step kind plays at its own written bpm unchanged.
  // Used for BOTH the synth backing playback below and the timing judged in
  // finishRecording(), so a learner following a slowed-down backing is
  // judged against the tempo they actually heard, not the rung's full speed.
  // The learner's own "My speed" (F12) scales every timed step on top.
  function effectiveBpm(step) {
    const tr = transportFor(step);
    return atSpeed(tr ? backingBpm(step.bpm, tr.getRate()) : step.bpm, practice.speed);
  }

  // The rate-ladder transport a step plays and is judged at: the plan rung's own, or the
  // bar loop's private one (so Loop bar never resets the rung's rate or the saved lesson rate).
  function transportFor(step) {
    return step.kind === 'bar-loop' ? (practice.repair && practice.repair.transport) : step.kind === 'tempo-ladder' ? practice.loopTransport : null;
  }

  // "Timing adjusted by N ms" under a timed step, only when a Calibrate-timing offset is stored.
  function appendLatencyLine(step) {
    const lat = songLatencyMs(api.db());
    if (step.bpm > 0 && lat > 0) practiceSection.appendChild(el('p', { class: 'panel-songs-latency', text: t('songs.latency', { ms: Math.round(lat) }) }));
  }

  // "Loop bar N": the worst bar on its own, from the lowest ladder rung, in the off-plan repair slot.
  function startBarLoop(step) {
    const tr = createLoopBackingTransport();
    tr.setRate(BAR_LOOP_START_RATE);
    practice.repair = { step, returnTo: practice.stepIndex, transport: tr };
    practice.lastHeat = practice.lastHeatBars = practice.lastAssessed = practice.lastVerdict = null;
    renderPractice();
  }

  // Hands (H3): splits a step's notes by hand when a one-hand choice is in
  // force (src/song/hand-filter.js stepForHands) -- `step` (judged notes
  // only) is what credit/mastery/the learning-event row/repair all read;
  // `played` is the OTHER hand's notes, played back as accompaniment
  // (startRecording below) but never counted as the learner's own; `assessed`
  // is false when the chosen hand has nothing in this step at all. 'both' (or
  // no hand choice for this song) judges every note, same as before this
  // unit, and `played` is always empty.
  function handSplit(step) {
    if (practice.hands === 'left' || practice.hands === 'right') {
      const s = stepForHands(step, practice.arrangement, practice.hands);
      return { step: { ...step, notes: s.judged }, played: s.played, assessed: s.assessed };
    }
    return { step, played: [], assessed: true };
  }

  function playPhrase(step, startAt) {
    const notes = step.notes;
    if (!notes.length) return;
    const at0 = startAt != null ? startAt : api.now() + 0.15;
    if (hasPlayView(step)) followPlayback(step, at0);
    // Gap 2: the recording plays the phrase; the app's own sound joins only if "Play the part too" is on.
    if (backingOn(step)) { playBackingFor(step, at0); if (!practice.backing.guide) return; }
    // Strum-along: each strum sounds its chord, strings 12 ms apart like a
    // real strum; untimed shapes ring 1.2 s each.
    if (step.strum) {
      notes.forEach((n, i) => {
        const at = step.bpm > 0 ? at0 + phraseSec(n.start, step.originTick, effectiveBpm(step), practice.song.ticksPerQuarter, practice.clock) : at0 + i * 1.2;
        const len = step.bpm > 0 ? Math.max(0.2, phraseSec(n.start + n.dur, step.originTick, effectiveBpm(step), practice.song.ticksPerQuarter, practice.clock) - phraseSec(n.start, step.originTick, effectiveBpm(step), practice.song.ticksPerQuarter, practice.clock)) : 1.1;
        n.voicing.forEach((midi, k) => api.tone(midi, at + k * 0.012, len, 0.14));
      });
      return;
    }
    const spacing = 0.55;
    // Schedule by real tick offsets when the step has a tempo -- on the same
    // phrase-local clock the try is judged on (phraseSec from step.originTick,
    // the phrase's bar line, so a pickup rest is heard as a rest); otherwise
    // (the "pitches" step, bpm 0) space notes evenly since there is no
    // tempo to follow.
    if (step.bpm > 0) {
      const ticksPerQuarter = practice.song.ticksPerQuarter;
      const bpm = effectiveBpm(step);
      // Both the note's onset and its length are read off the SAME clock
      // (practice.clock, src/song/clock.js) finishRecording() below judges
      // against, so a phrase crossing a tempoMap change is both heard and
      // judged at the tempo in force at each tick, not one flat bpm for the
      // whole phrase.
      notes.forEach((n) => {
        const secOffset = phraseSec(n.start, step.originTick, bpm, ticksPerQuarter, practice.clock);
        const secEnd = phraseSec(n.start + n.dur, step.originTick, bpm, ticksPerQuarter, practice.clock);
        const dur = Math.max(0.12, secEnd - secOffset);
        // A percussion part (P4-12) plays real drum sounds (api.drum,
        // src/app.js's drumHit) rather than a tone -- a drum piece has no
        // pitch for api.tone's oscillator to play.
        if (practice.instrument.kit && typeof api.drum === 'function') api.drum(n.piece, at0 + secOffset);
        else api.tone(n.midi, at0 + secOffset, dur, 0.22);
      });
    } else {
      notes.forEach((n, i) => {
        if (practice.instrument.kit && typeof api.drum === 'function') api.drum(n.piece, at0 + i * spacing);
        else api.tone(n.midi, at0 + i * spacing, spacing * 0.85, 0.22);
      });
    }
  }

  // "Hear your try" (F15): no sound is ever recorded, so the last try is
  // rebuilt from the notes it heard -- each at its own offset, a held note
  // cut at 1.5 s -- and the target phrase follows after a short gap. A
  // pitchless mic onset (the rhythm step) plays as a click. The click is a
  // user gesture, so it starts the sound for a MIDI-only learner too.
  function playTry() {
    const { step, events } = practice.lastTry;
    api.audio();
    const at0 = api.now() + 0.15;
    let end = 0;
    events.forEach((e) => {
      const dur = Math.min(1.5, Math.max(0.12, e.durSec || 0.3));
      if (practice.instrument.kit && e.piece && typeof api.drum === 'function') api.drum(e.piece, at0 + e.atSec);
      else if (e.midi != null) api.tone(e.midi, at0 + e.atSec, dur, 0.22);
      else api.click(at0 + e.atSec, false);
      end = Math.max(end, e.atSec + dur);
    });
    playPhrase(step, at0 + end + 0.6);
  }

  function listenDrumKit() {
    // A drum kit (P4-12) hears both an e-kit's own MIDI notes AND a real
    // kit through the microphone, in the SAME try -- unlike every other
    // instrument, whose input is either 'midi' or a mic pitch, never both.
    // MIDI names the exact piece (pieceForMidi); the mic can only tell
    // kick/snare/hi-hat apart (src/audio/drum-classify.js), which is why
    // judgeAttempt's pieceOkFor (practice.js) treats an unnamed or
    // MIC_UNNAMEABLE mic hit as not-assessed rather than a miss.
    // onMidiNote's own `source` is forwarded through unchanged -- it is
    // 'midi' for a real MIDI note-on, but ALSO fires for computer-key and
    // screen-click presses while a drum-kit instrument is selected (this
    // listener hears every route onNote() does, whatever the current
    // step's instrument is), so a computer-key hit on this same lesson
    // must never be recorded as 'midi' either.
    const unsubscribe = onMidiNote((midi, _exact, atAudioSec, source, sharedHat) => {
      if (source === 'midi') kitMidiHit = true;
      const piece = pieceForMidi(midi), alt = sharedHat ? hatPartner(piece) : null; // a device that sends one note for closed and open hi-hat: the hit counts for either
      heard({ piece, ...(alt ? { alt } : {}), atSec: (atAudioSec != null ? atAudioSec : api.now()) - practice.recordStartSec, source });
      updateCount();
    });
    // Best effort: an e-kit alone (no room mic permission) still works
    // fully through MIDI, so a blocked/denied mic here is silent, not a
    // dead end -- unlike the mic-only path below, which has nothing else
    // to fall back on and so DOES say so.
    api.openMic().catch(() => {});
    const DRUM_HOP = 512;
    let capture = null;
    let lastDrumT = null;
    const timer = setInterval(() => {
      const analysers = api.analysers();
      const audio = api.audio();
      if (!analysers.time || !audio) return;
      if (!capture) capture = createDrumCapture({ sampleRate: audio.sampleRate });
      const buf = new Float32Array(analysers.time.fftSize);
      analysers.time.getFloatTimeDomainData(buf);
      const t = api.now();
      const dt = Math.min(0.2, t - (lastDrumT || t));
      lastDrumT = t;
      // Same "split the analyser's newest audio into small hops and push
      // each one, oldest first" technique as app.js's own listenDrums()
      // (its drum-capture loop) -- the analyser's window is a ROLLING read of
      // its newest samples, so only the hops new since the last tick may
      // be pushed, or drum-capture.js's onset detector would see the
      // same audio more than once.
      const newSamples = Math.max(0, Math.min(buf.length, Math.round((dt || 0.05) * audio.sampleRate)));
      const nHops = Math.floor(newSamples / DRUM_HOP);
      let got = false;
      for (let c = nHops - 1; c >= 0; c--) {
        const end = buf.length - c * DRUM_HOP;
        const chunk = buf.subarray(end - DRUM_HOP, end);
        const hopAtSec = (t - c * (DRUM_HOP / audio.sampleRate)) - practice.recordStartSec;
        capture.push(chunk, hopAtSec).forEach((hit) => {
          if (kitMicOff()) return;
          // #638: with a MIDI drum kit connected, a mic onset the classifier could
          // not name is room noise or the e-kit's own sound, not a drum the mic can
          // vouch for: it would count as an extra (judgeOnsets) or take a beat's
          // place in the order (judgeDrumOrder) before the first MIDI hit. With no
          // kit connected (an acoustic kit, maybe beside a MIDI keyboard) it still
          // counts, as before.
          if (hit.piece == null && api.midiKitConnected()) return;
          heard({ piece: hit.piece, atSec: hit.atSec, source: 'mic' });
          got = true;
        });
      }
      if (got) updateCount();
    }, 50);
    return () => { unsubscribe(); clearInterval(timer); };
  }

  function listenMidi() {
    // pushMidiEvent (above, not this unit's to change) always PUSHES a
    // new entry for this exact press -- it may also close an earlier
    // still-open same-pitch entry, but that closed entry is never the
    // one just pushed -- so the last element right after the call is
    // always this press's own event, safe to stamp with the route it
    // actually came from ('midi' for real MIDI, 'computer-key' for the
    // physical keyboard, undefined for a hook-driven note -- see
    // onNote()'s `source` comment in src/app.js).
    const unsubscribe = onMidiNote((midi, _exact, atAudioSec, source) => {
      pushMidiEvent(practice.playedEvents, midi, (atAudioSec != null ? atAudioSec : api.now()) - practice.recordStartSec);
      practice.playedEvents[practice.playedEvents.length - 1].source = source;
      fed(practice.playedEvents[practice.playedEvents.length - 1]);
      updateCount();
    });
    return unsubscribe;
  }

  // Strum-along: chroma frames (src/audio/chords.js) from the frequency
  // analyser and strum onsets from the onset detector, each stamped from the
  // try's own zero -- the two things src/song/strum.js judges. An onset is
  // also kept as a played event so the "heard so far" count moves.
  function listenStrum(step) {
    if (practice.instrument.input !== 'midi') api.openMic().catch(() => say(t('songs.say.micBlocked'), 'no'));
    practice.strumFrames = [];
    practice.strumOnsets = [];
    const take = (atSec, frameChroma, isOnset) => {
      if (frameChroma) practice.strumFrames.push({ t: atSec, chroma: frameChroma });
      if (isOnset) { practice.strumOnsets.push(atSec); practice.playedEvents.push({ midi: null, atSec, source: 'mic' }); updateCount(); }
    };
    strumListener = (offsetSec, frameChroma, isOnset) => take(offsetSec, frameChroma, isOnset);
    // A keyboard played over MIDI (or the on-screen keys): the keys pressed
    // in the last 1.2 s make the chord that is sounding, and a press more
    // than 80 ms after the previous one starts a new "strum".
    const midiKeys = practice.instrument.input === 'midi';
    const pressed = [];
    let lastPress = -Infinity;
    const unsubscribe = midiKeys ? onMidiNote((midi, _exact, atAudioSec) => {
      const at = (atAudioSec != null ? atAudioSec : api.now()) - practice.recordStartSec;
      pressed.push({ pc: ((midi % 12) + 12) % 12, at });
      take(at, null, at - lastPress > 0.08);
      lastPress = at;
    }) : null;
    const keysChroma = (nowSec) => {
      const out = new Array(12).fill(0);
      const recent = pressed.filter((k) => nowSec - k.at <= 1.2 && nowSec >= k.at);
      recent.forEach((k) => { out[k.pc] = 1; });
      const total = out.reduce((a, b) => a + b, 0);
      return total ? out.map((x) => x / total) : out;
    };
    let onset;
    const timer = setInterval(() => {
      const nowSec = api.now() - practice.recordStartSec;
      if (midiKeys) { take(nowSec, keysChroma(nowSec), false); return; }
      const analysers = api.analysers();
      const audio = api.audio();
      if (!analysers.time || !analysers.freq || !audio) return;
      if (!onset) onset = createOnsetDetector({ sampleRate: audio.sampleRate, frameSize: analysers.time.fftSize });
      const buf = new Float32Array(analysers.time.fftSize);
      analysers.time.getFloatTimeDomainData(buf);
      const o = onset.push(buf);
      // Silence is not a chord: a frame too quiet to judge is left out, so it
      // can neither count for nor against the chord ringing (the same chord
      // gate the trainer's chord mode uses).
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const loud = Math.sqrt(sum / buf.length) >= api.gates().chord;
      let frameChroma = null;
      if (loud) {
        const db = new Float32Array(analysers.freq.frequencyBinCount);
        analysers.freq.getFloatFrequencyData(db);
        frameChroma = chordChroma(db, audio.sampleRate);
      }
      take(nowSec, frameChroma, !!o.onset);
    }, 50);
    return () => { clearInterval(timer); strumListener = null; if (unsubscribe) unsubscribe(); };
  }

  function listenMic(onsetsOnly) {
    api.openMic().catch(() => say(t('songs.say.micBlocked'), 'no'));
    let onset;
    // The played event still being sounded, so a sustained instrument's
    // hold/tune rules (src/song/lesson.js) have something real to judge
    // (durSec/cents) -- every tick this SAME pitch keeps being heard, its
    // durSec is stamped forward; the moment it drops out (silence, or the
    // pitch moves on to the next note) durSec is left at that last-seen
    // value rather than kept open forever. A MIDI/on-screen-key note (see
    // onMidiNote above) never gets either field: there is no "still
    // sounding" signal to poll for a discrete key press.
    let openEvent = null;
    const timer = setInterval(() => {
      const analysers = api.analysers();
      const audio = api.audio();
      if (!analysers.time || !audio) return;
      if (!onset) onset = createOnsetDetector({ sampleRate: audio.sampleRate, frameSize: analysers.time.fftSize });
      const buf = new Float32Array(analysers.time.fftSize);
      analysers.time.getFloatTimeDomainData(buf);
      const o = onset.push(buf);
      // No onset and nothing still sounding: skip YIN entirely this tick.
      if (!o.onset && !openEvent) return;
      const toolRange = rangeForInstrument(practice.instrument);
      const r = yin(buf, audio.sampleRate, toolRange.fmin, toolRange.fmax, api.gates().pitch);
      const nowSec = api.now() - practice.recordStartSec;
      if (!o.onset) {
        if (openEvent && r.freq && r.clarity > 0.5 && Math.round(freqToMidi(r.freq, referencePitch())) === openEvent.midi) {
          extendHeldEvent(openEvent, r.freq, openEvent.midi, nowSec);
        } else {
          openEvent = null;
        }
        return;
      }
      if (!r.freq || !(r.clarity > 0.7)) {
        openEvent = null;
        // "Clap the rhythm": an attack with no clear pitch (a clap, a tap)
        // is still a beat, so a rhythm step keeps it as an unpitched event.
        if (onsetsOnly) { heard({ midi: null, atSec: nowSec, source: 'mic' }); updateCount(); }
        return;
      }
      const midi = Math.round(freqToMidi(r.freq, referencePitch()));
      const event = playedEventFrom(r.freq, midi, nowSec);
      event.source = 'mic';
      heard(event);
      openEvent = event;
      updateCount();
    }, 50);
    return () => clearInterval(timer);
  }

  // ---- Part C: one try on the step's one cue list (src/ui/songs/try-run.js), the same list stepCueList builds for the Play view ----
  // The judge's options for a step: finishRecording and the live marks share them.
  function judgeOptionsFor(step) {
    return {
      bpm: effectiveBpm(step) || practice.song.bpm,
      ticksPerQuarter: practice.song.ticksPerQuarter,
      policy: practice.instrument.octavePolicy,
      timed: isTimedStep(step),
      originTick: step.originTick,
      // "Clap the rhythm" judges WHEN, not what: any pitch or a clap counts.
      onsetsOnly: step.kind === 'rhythm',
      // Never handed to an untimed step (bpm 0, "pitches" -- N2's caveat):
      // opts.bpm above would be 0 too, and judgeAttempt/phraseSec would
      // scale the clock by bpm / clock.bpmAt(from) = 0, a zero-length
      // phrase. An untimed step keeps judging by order alone, unchanged.
      clock: step.bpm > 0 ? practice.clock : undefined,
      // A drum-kit step (P4-12) is judged on which piece was hit, not pitch
      // (practice.js's judgeOnsets/pieceOkFor) -- practice.instrument.kit is
      // only ever truthy for the drum-kit instrument record.
      percussion: !!practice.instrument.kit,
    };
  }
  const waitOnFor = (step) => FEATURES.waitForMe && !!api.db().prefs.waitForMe && !practice.repair && waitAllowed(step, { mode: practice.mode, kit: !!practice.instrument.kit });
  // Marks while playing: Learn and Rehearse (Check shows nothing until the end), never a strum (a chord gets no mark).
  const marksOnFor = (step) => practice.mode !== 'check' && !step.strum;
  // An input a listener heard: kept for the judge, fed to the try (wait clock, live marks), and the in-order picture moved.
  function heard(ev) {
    practice.playedEvents.push(ev);
    fed(ev);
  }
  function fed(ev) {
    if (practice.run) { practice.lastFed = practice.run.input(ev); tryTick(); }
    orderNote();
  }
  // The try's pulse: books what the held clock lets through, draws the marks,
  // says what it waits for, and ends the try at the end of the passage.
  function tryTick() {
    const run = practice && practice.run;
    if (!run) return;
    const st = run.pump(), list = run.list, step = run.step;
    const marks = practice.marksView ? run.marks() : null;
    if (marks) {
      // The newest input's own mark: the note the judge paired it with; one it paired with none is an
      // extra hit on drums or a clap, and a wrong note on a pitched step (as Practice reads it); a
      // microphone's left-over is detection noise the judge forgives, so it gets no mark.
      const ev = practice.lastFed, m = ev && marks.result.matches.find((x) => x.played === ev);
      const v = !ev ? null : m ? verdictOf(m) : ev.source === 'mic' ? null : practice.instrument.kit || run.step.kind === 'rhythm' ? 'extra' : 'wrong';
      practice.marksView.update(marks, v && { verdict: v, settled: !m, cue: m && run.list.cues.find((c) => c.targets.some((x) => run.notes[x.n] === m.note)) });
      if (practice.kitPic && practice.kitPic.svg.dataset.mark !== (ev ? ev.piece + ' ' + v : undefined)) padMark(practice.kitPic.svg, ev && ev.piece, v);
      // The guitar or keyboard picture: the same mark on the note played last (at the place the judge paired it
      // with); a microphone blip with no mark leaves the last one.
      const pic = practice.pics.find((p) => p.mark);
      if (pic && (v || !ev)) pic.mark(ev, m && run.list.cues.flatMap((c) => c.targets).find((x) => run.notes[x.n] === m.note), v, !m);
    }
    if (practice.waitEl) {
      const text = st.holding && list.cues[st.cue] ? t('wait.waiting', { what: list.cues[st.cue].label }) : '';
      if (practice.waitEl.textContent !== text) practice.waitEl.textContent = text;
    }
    if (st.ended && practice.recording && !practice.countingIn) finishRecording(step);
  }
  // The "Wait for me" switch, the line saying how a waiting try is marked, and
  // the microphone's honest limit on a drum step.
  function renderWaitControl(step) {
    const kit = !!practice.instrument.kit, allowed = FEATURES.waitForMe && !practice.repair && waitAllowed(step, { mode: practice.mode, kit });
    const box = el('div', { class: 'panel-songs-wait' });
    if (allowed) {
      const on = !!api.db().prefs.waitForMe;
      const input = el('input', { type: 'checkbox', id: 'songsWaitForMe' });
      input.checked = on;
      input.disabled = practice.recording;
      input.addEventListener('change', () => {
        if (input.checked) api.db().prefs.waitForMe = true; else delete api.db().prefs.waitForMe;
        api.save();
        renderPractice();
        const again = document.getElementById('songsWaitForMe');
        if (again) again.focus();
      });
      box.appendChild(el('label', { for: 'songsWaitForMe' }, [input, el('span', { text: ' ' + t('wait.toggle') })]));
      box.appendChild(el('p', { class: 'small', text: on ? t('wait.judged') : t('wait.hint') }));
    }
    if (kit && practice.mode !== 'check' && step.passRule && step.notes.length && backingUsesMic() && stepCueList(step).cues.some((c) => !c.checkable)) {
      box.appendChild(el('p', { class: 'panel-songs-mic-limit', text: allowed && api.db().prefs.waitForMe ? t('wait.micDrums') : t('play.micDrums') }));
    }
    if (box.firstChild) practiceSection.appendChild(box);
  }

  // Capture's zero IS the phrase origin (step.originTick): an event at atSec
  // 0 is played on the phrase's first bar line, exactly where playPhrase()'s
  // own schedule starts, and judgeAttempt() compares on that same clock.
  //
  // N2: every try now opens with a four-beat count-in (countInFor(), same
  // scheduler src/ui/learn.js's mic door uses) instead of starting to listen
  // the instant the button is pressed -- a learner's own reaction time was
  // otherwise the very first thing being judged. practice.recordStartSec is
  // set to the moment the count-in ENDS (one beat after its last click, the
  // downbeat of the phrase itself), and nothing subscribes to notes/mic
  // input until then, so a note played during the clicks is not heard at
  // all -- never counted as an early hit or a stray extra.
  function startRecording(step) {
    // Gap 2: with a backing, timing must be set for this output device and (for a microphone)
    // the mic must not hear the track; otherwise the try does not start.
    if (backingOn(step)) {
      const gate = backing.gateState(practice.backing, backingUsesMic());
      if (gate === 'calibrate') { say(t('songs.backing.needCal'), 'no'); renderPractice(); return; }
      if (gate !== 'ok') { say(t('songs.backing.needMic'), 'no'); renderPractice(); return; }
    }
    const onsetsOnly = !!step && step.kind === 'rhythm';
    practice.recording = true;
    practice.countingIn = true;
    practice.playedEvents = [];
    practice.lastMarks = null;
    // Starting a new try retires the previous try's bar strip and its
    // Not-assessed list, and (Check only) the last verdict line -- a fresh
    // attempt has not been judged yet.
    practice.lastHeat = null;
    practice.lastHeatBars = null;
    practice.lastAssessed = null;
    practice.lastCheckVerdict = null;
    practice.speedRecord = null;
    practice.lastTry = null;
    practice.lastVerdict = null;

    // Real listening only begins once the count-in ends (below); this is the
    // rest of the old startRecording() body, unchanged, just deferred.
    function beginListening() {
      practice.stop = step && step.strum ? listenStrum(step) : practice.instrument.kit ? listenDrumKit() : practice.instrument.input === 'midi' ? listenMidi() : listenMic(onsetsOnly);
    }

    const { bpm, times } = countInFor(step, effectiveBpm(step));
    const spb = 60 / bpm;
    const at0 = api.now() + 0.15;
    times.forEach((t, i) => api.click(at0 + t, i === 0));
    // The phrase origin (atSec 0 for judging) is one beat AFTER the last
    // click -- the downbeat the count-in was leading up to.
    practice.recordStartSec = at0 + times[times.length - 1] + spb;
    const help = practice.mode !== 'check', timed = isTimedStep(step) && step.bpm > 0, kit = !!practice.instrument.kit;
    stopFollow();
    if (practice.beatGuide) practice.beatGuide.stop();
    const list = stepCueList(step), cueList = step.strum ? undefined : list;
    const notes = handSplit(step).step.notes, run = practice.run = createTryRun({ list, notes, judgeOptions: judgeOptionsFor(step), passRule: step.passRule, wait: waitOnFor(step), startSec: practice.recordStartSec, latencyMs: practiceLatencyMs(), now: api.now, midiKit: () => kit && api.midiKitConnected() });
    Object.assign(run, { list, step, notes });
    practice.lastFed = null;
    // Judged on order, not timing: every cue of an untimed step, and each cue Wait for me holds.
    const right = (c) => !timed || (run.wait && holdsCue(c));
    practice.marksRight = right;
    practice.marksView = marksOnFor(step) && !step.strum ? marksRow(list.cues, !kit && !onsetsOnly, right) : null;
    // Wait mode: the backing plays in runs between held cues, each once its cue is played.
    if (backingOn(step) && run.wait) {
      const scale = effectiveBpm(step) / practice.clock.bpmAt(step.originTick);
      resumeRuns(list.cues, { originTick: step.originTick, endTick: stepEndTick(step) }).forEach((r) => run.sound(r.s, (at) => backing.playStep(practice.backing, { song: practice.song, originTick: r.fromTick, endTick: r.toTick, scale, at })));
    } else if (backingOn(step)) playBackingFor(step, practice.recordStartSec);
    // The beat guide (src/ui/songs/beat-guide.js). Clicks carry on through the
    // try only where nothing can hear them as notes: a mic or a kit's listener
    // would. Check (the no-help contract below) gets no strip, only the heard count-in.
    practice.order = (kit ? step.kind === 'drum-order' : step.kind === 'pitches' && hasPlayView(step)) ? { i: 0 } : null;
    // An untimed step ("in order, any speed") has no beat line to follow: no strip (it was an empty box).
    // Check has nothing to follow either: its count-in is heard, not drawn (the strip used to show the
    // count, then hide, so everything below it jumped down and back up).
    practice.beatGuide = !timed || !help ? null : createBeatGuide({
      cues: cueList && cueList.cues,
      decorate: practice.marksView ? stripMarks(() => practice.run && practice.run.marks(), list.cues, !kit && !onsetsOnly) : undefined,
      countTimes: times.map((x) => at0 + x),
      originSec: practice.recordStartSec,
      spec: guideSpec({
        notes: handSplit(step).step.notes,
        originTick: step.originTick,
        song: practice.song,
        tickSec: (tick, origin) => phraseSec(tick, origin, effectiveBpm(step), practice.song.ticksPerQuarter, practice.clock),
        help,
        timed,
        kit,
        rhythmOnly: onsetsOnly,
        cueList,
        hands: !!practice.hands,
      }),
      // Wait mode: the strip's clock and clicks follow the held song clock.
      now: run.wait ? run.now : api.now,
      latencyMs: practiceLatencyMs(),
      click: run.wait ? (at, accent) => run.sound(at - practice.recordStartSec, (x) => api.click(x, accent)) : api.click,
      // A kit clicks through only once a real MIDI hit has stopped the mic counting (clicksThrough, as the trainer's barClickCount does).
      clicksOn: help && timed && !(backingOn(step) && !practice.backing.click) && (kit ? () => clicksThrough({ level: 1, levels: 1, micCounts: !kitMicOff() }) : practice.instrument.input === 'midi'),
    });
    // Hands (H3): the OTHER hand's notes are played back as accompaniment
    // during a chosen-hand try -- same per-note schedule as playPhrase()
    // above (phraseSec off this step's own originTick/clock), just anchored
    // to THIS try's recordStartSec instead of playPhrase()'s one-off demo
    // time. api.tone() never reaches onMidiNote, so this can never be picked
    // up as the learner's own input (finishRecording() below only ever judges
    // handSplit(step).step.notes, the CHOSEN hand). Check gets none of this:
    // the no-help contract (the mode control's own comment above) covers not
    // having the other hand played for you either.
    if ((practice.hands === 'left' || practice.hands === 'right') && practice.mode !== 'check' && step.bpm > 0) {
      const accompaniment = handSplit(step).played;
      const ticksPerQuarter = practice.song.ticksPerQuarter;
      const accBpm = effectiveBpm(step);
      accompaniment.forEach((n) => {
        const secOffset = phraseSec(n.start, step.originTick, accBpm, ticksPerQuarter, practice.clock);
        const secEnd = phraseSec(n.start + n.dur, step.originTick, accBpm, ticksPerQuarter, practice.clock);
        const dur = Math.max(0.12, secEnd - secOffset);
        if (run.wait) run.sound(secOffset, (at) => api.tone(n.midi, at, dur, 0.18));
        else api.tone(n.midi, practice.recordStartSec + secOffset, dur, 0.18);
      });
    }
    if (timed && hasPlayView(step) && practice.guardFailed !== step) follow(step, cueList || list, practice.recordStartSec, run.wait ? run.now : api.now);
    practice.tryTimer = setInterval(tryTick, 25);
    const delayMs = Math.max(0, (practice.recordStartSec - api.now()) * 1000);
    practice.countInTimer = setTimeout(() => {
      practice.countInTimer = null;
      practice.countingIn = false;
      beginListening();
      updateCount();
    }, delayMs);
    renderPractice();
  }

  function stopRecording() {
    if (practice && practice.backing) practice.backing.player.stop();
    if (practice && practice.countInTimer) { clearTimeout(practice.countInTimer); practice.countInTimer = null; }
    if (practice && practice.stop) { practice.stop(); practice.stop = null; }
    if (practice && practice.beatGuide) { practice.beatGuide.stop(); practice.beatGuide = null; }
    if (practice && practice.tryTimer) { clearInterval(practice.tryTimer); practice.tryTimer = null; }
    if (practice) { stopFollow(); practice.order = null; practice.recording = false; practice.countingIn = false; practice.run = null; practice.marksView = null; practice.waitEl = null; }
  }

  function finishRecording(step) {
    const run = practice.run, showMarks = !!practice.marksView;
    practice.tryWaited = !!(run && run.wait);
    const elapsedMs = Math.max(0, (api.now() - practice.recordStartSec) * 1000);
    // A MIDI note still "held" (no later same-pitch press closed it) gets its
    // length from the moment the try itself ended, rather than being left
    // with no durSec at all -- see pushMidiEvent()/closeOpenMidiEvents()
    // above. A no-op for a mic-captured event, which always carries durSec
    // already.
    closeOpenMidiEvents(practice.playedEvents, Math.max(0, (api.now() - practice.recordStartSec)));
    stopRecording();
    practice.lastTry = { step, events: practice.playedEvents.map((e) => ({ midi: e.midi, piece: e.piece, atSec: e.atSec, durSec: e.durSec })) };
    const timed = isTimedStep(step);
    // Strum-along: judged by chord and strum (src/song/strum.js), never note by note.
    if (step.strum) {
      practice.lastTry = null; // nothing note-shaped to play back
      const strumResult = judgeStrumAttempt(step.notes, {
        frames: practice.strumFrames || [],
        onsets: practice.strumOnsets || [],
        timed,
        onsetAt: (tick) => phraseSec(tick, step.originTick, effectiveBpm(step), practice.song.ticksPerQuarter, practice.clock),
        latencyMs: practiceLatencyMs(),
      });
      const tr = transportFor(step);
      if (tr) applyAttemptToTransport(tr, strumResult, step.passRule);
      advance(passesRule(strumResult, step.passRule), strumResult, elapsedMs);
      return;
    }
    // The same events, mapped the same way, as the live marks were fed (wait mode: song time).
    const notes = handSplit(step).step.notes, opts = judgeOptionsFor(step);
    const events = run ? run.judged(practice.playedEvents) : latencyAdjusted(practice.playedEvents, practiceLatencyMs());
    // judgeTry: the judge's result with its marks and the count the result line states (one reading).
    const result = judgeTry(notes, events, opts);
    // The marks the try showed, from this result: equal to the live ones by construction (live-marks.js cueMarks).
    practice.lastMarks = showMarks ? { cues: run.list.cues, marks: cueMarks(run.list.cues, notes, result, result.verdicts), pitched: false, right: practice.marksRight } : null;
    // Feed this attempt's outcome to the tempo ladder BEFORE passesRule()
    // (below) reads step.passRule for `passed` -- rate only affects the
    // NEXT attempt's backing and judging (effectiveBpm() above already ran
    // for THIS one), so a miss on a rung the learner is about to be dropped
    // from still slows the backing down for anyone retrying it. Passing
    // step.passRule here too means "clean" (speeds the rate up) requires
    // actually PASSING the step -- hitting every note while failing on
    // timing, hold/tune or an extra note is not clean.
    // A waiting try is held on every checked cue, so it says nothing about speed: the ladder keeps its rate.
    const tr = transportFor(step);
    if (tr && !practice.tryWaited) applyAttemptToTransport(tr, result, step.passRule);
    const passed = passesRule(result, step.passRule);
    // Every correctly-pitched note counts toward the trainer's own streak
    // and level-up path, not just this song's mastery record (applyMasteryCredit
    // below), whether or not the whole step ends up passing.
    // A rhythm step's hit is an onset, so it only credits when the pitch
    // happened to be right too (pitchOk, practice.js) -- a clap never does.
    if (typeof api.creditNote === 'function') {
      result.matches.forEach((m) => { if (m.ok && m.pitchOk !== false) api.creditNote(practice.instrumentId); });
    }
    advance(passed, result, elapsedMs);
  }

  // Trailing consecutive FAILURES on this exact step -- src/song/lesson.js's
  // own nextStep() keeps a private copy of this same idea for the tempo
  // ladder's rung-drop; this one reads practice.results (results.push()
  // above already includes the just-finished try) to decide whether a
  // check-phase step's SECOND miss on the SAME thing should drop into a
  // repair instead of just repeating the whole phrase again.
  function trailingFailsOnStep(results, stepIndex) {
    let count = 0;
    for (let i = results.length - 1; i >= 0; i--) {
      if (results[i].stepIndex !== stepIndex || results[i].passed) break;
      count++;
    }
    return count;
  }

  // `input`: which route every JUDGED note in this try actually came
  // from (a matched note only -- a miss carries no played event to ask,
  // see practice.js's missedNote). 'midi' only when every one of them
  // is a real MIDI note-on; the one concrete non-midi route when they
  // all agree on something else (a computer-key song played end to
  // end); 'mixed' when they do not agree; and left off the row entirely
  // -- never guessed -- the moment any judged note's route is unknown
  // (same "left off rather than guessed" convention finishTask's own
  // `input` comment documents in src/app.js, for a caller, such as the
  // debug hook, that never told onNote() a source).
  // Record only: this never changes credit, mastery or pass/fail above
  // -- a later check reads this field on its own.
  function judgedInputOf(result) {
    if (!result) return undefined;
    const s = result.matches.filter((m) => m.ok && m.played).map((m) => m.played.source);
    return (s.length && s.every((x) => x !== undefined)) ? (s.every((x) => x === s[0]) ? s[0] : 'mixed') : undefined;
  }

    // A repair try (src/core/teaching.js repairFor) is a handful of isolated
    // notes, not one of the plan's own steps: it never joins practice.results
    // (nextStep and the tempo-ladder streak logic stay blind to it) and
    // never earns mastery credit on its own (the per-note credit in
    // finishRecording already ran; crediting the STEP too would double-count
    // the same few notes against the original step's own credit). A pass
    // clears the repair and returns to the step it isolated FROM (returnTo);
    // a miss keeps it -- try again, same isolated notes.
  function advanceRepair(passed, result, elapsedMs) {
    const repairStep = practice.repair.step;
    sayVerdict(passed ? t('songs.say.verdictGood') : (firstCorrection(result, repairStep.passRule, { clapped: repairStep.kind === 'rhythm' }) || t('songs.say.verdictRetry')), passed ? 'ok' : 'no');
    if (result) {
      practice.lastHeat = barHeat(practice.song, result.matches);
      practice.lastHeatBars = repairStep.bars;
      const { dims, unassessed, extras } = dimsFromStep(repairStep, result, { assess: capabilityFor(practice.instrument).assess });
      practice.lastAssessed = assessmentLines(dims, unassessed, { step: repairStep, instrument: practice.instrument, extras, verdicts: result.verdicts });
      // A repair try is never independent evidence -- it is the isolated
      // redo of the one worst note AFTER the step already failed twice --
      // so it always logs assistance 'guided' (src/core/learning-events.js
      // ASSISTANCE/isIndependentOk), regardless of practice.assistance
      // (which describes the ORIGINAL step's mode, not this retry). Same
      // one-row-per-judged-try convention as the main branch below, minus
      // a Check verdict (a repair try is never 'check' mode on its own)
      // and minus mastery credit (the comment above already covers why:
      // the per-note credit already ran in finishRecording).
      if (typeof api.logEvent === 'function') {
      const input = judgedInputOf(result);
        api.logEvent(makeEvent({
          instrument: practice.instrumentId, skill: repairStep.kind + ':' + repairStep.phraseIndex, source: 'song',
          songId: practice.song.id, partId: practice.partId, assistance: 'guided',
          dims, unassessed, activeMs: Math.max(0, Math.round(elapsedMs || 0)),
          bpmTarget: repairStep.bpm || null, bpmActual: effectiveBpm(repairStep) || null, input,
          hands: practice.hands || undefined,
        }, { now: api.now() }));
      }
    }
    if (passed && repairStep.kind !== 'bar-loop') practice.repair = null;
    practice.playedEvents = [];
    renderPractice();
  }

  function creditStep(step, judgedStep, passed, result, elapsedMs) {
    // Lazily started on the FIRST judged step, not in startPractice(): a
    // learner who only ever watches the listen step and leaves never
    // logs an empty session (summarizePracticeSession above returns null
    // while judgedCount is 0).
    if (practice.startedAt == null) practice.startedAt = api.now();
    practice.judgedCount = (practice.judgedCount || 0) + 1;
    if (passed) practice.judgedOk = (practice.judgedOk || 0) + 1;
    const credit = creditFor({ step: judgedStep, passed, elapsedMs: elapsedMs || 0, judgedCount: result ? result.judgedCount : undefined, matches: result ? result.matches : undefined });
    const mapped = mapMasteryKeys(credit.masteryKeys, practice.instrumentId, (api.db().prefs || {}));
    // A rhythm step is judged on onsets only: a try with any clap or
    // wrong-pitch hit is no evidence about the notes' pitch mastery.
    if (!result || result.matches.every((m) => !m.ok || m.pitchOk !== false)) applyMasteryCredit(api, practice.instrumentId, mapped);
    // One learning-event row per judged step (plan 6.4) -- bpmActual is
    // the same as bpmTarget (step.bpm): no tempo estimate is measured
    // from the attempt anywhere in this file, so nothing better is
    // available to report.
    // A waiting try held every checked cue for you: timing is not assessed, and it is logged as guided practice.
    const shownStep = practice.tryWaited ? { ...judgedStep, waited: true, passRule: { ...judgedStep.passRule, maxMeanErrorMs: null } } : judgedStep;
    const { dims, unassessed, extras } = dimsFromStep(shownStep, result, { assess: capabilityFor(practice.instrument).assess });
    const input = judgedInputOf(result);
    // Check names its own route for every event, never leaving it off:
    // the real route above, or 'unknown' when the route was left off (the
    // debug hook, or a caller that never told onNote() a source) -- so a Check row is always readable on its own, without
    // having to infer "no input field" as anything.
    const loggedInput = practice.mode === 'check' ? (input !== undefined ? input : 'unknown') : input;
    if (typeof api.logEvent === 'function') {
      const row = makeEvent({
        instrument: practice.instrumentId, skill: step.kind + ':' + step.phraseIndex, source: 'song',
        songId: practice.song.id, partId: practice.partId, assistance: practice.tryWaited ? 'guided' : practice.assistance,
        dims, unassessed, activeMs: Math.max(0, Math.round(elapsedMs || 0)),
        bpmTarget: step.bpm || null, bpmActual: atSpeed(step.bpm, practice.speed) || null, input: loggedInput,
        hands: practice.hands || undefined,
      }); // no `now` option: makeEvent defaults to Date.now(), the same epoch-ms clock every other event row uses -- api.now() is the audio clock (seconds since page load) and must never stamp `at`.
      api.logEvent(row);
      // The Check verdict (renderPractice above): the same isIndependentOk
      // predicate Progress and the pathway use, so the label can never
      // disagree with what actually counts. A fail clears it -- nothing
      // was judged worth a verdict on this try.
      if (practice.mode === 'check') practice.lastCheckVerdict = passed ? (isIndependentOk(row) ? 'counted' : 'practice') : null;
      // A counted Check of the whole piece is the song's speed record (F12):
      // only a speed better than the saved best is stored and announced.
      if (practice.lastCheckVerdict === 'counted' && step.kind === 'whole') {
        const { ledger, record } = recordClean(speedLedger(), practice.speedSlot, practice.speed);
        if (record) speedStore.set(ledger);
        practice.speedRecord = record;
      }
    }
    // A failed try gets told the FIRST concrete thing to fix -- the
    // missed note, the late note, the hold/tune reason, or the extra note
    // -- instead of the generic retry prompt, so the learner knows the
    // ONE thing to work on next.
    const strumFix = !passed && result && step.strum ? strumCorrection(result) : null;
    // A fail that came only from extra hits says so (the pass rule stands): while it waited, or on drums.
    const correction = !passed && result ? (step.strum ? (strumFix && t(strumFix.key, strumFix.params)) : practice.tryWaited && heldExtrasOnly(result, step.passRule) ? t('wait.heldExtras') : practice.instrument.kit && extrasOnly(result, step.passRule) ? t('songs.extraHits') : firstCorrection(result, step.passRule, { clapped: step.kind === 'rhythm' })) : null;
    sayVerdict(passed
      ? (result ? t(step.strum ? 'songs.say.verdictNiceChords' : 'songs.say.verdictNiceNotes', { hit: result.marked ?? result.hitCount, judged: result.judgedCount }) : t('songs.say.verdictNice'))
      : correction || t('songs.say.verdictRetry'), passed ? 'ok' : 'no');
    if (result) {
      practice.lastHeat = barHeat(practice.song, result.matches);
      practice.lastHeatBars = step.bars;
      practice.lastAssessed = assessmentLines(dims, unassessed, { step: shownStep, instrument: practice.instrument, extras, verdicts: result.verdicts });
    }
    // A check-phase step's SECOND consecutive miss on the SAME thing
    // (failedDimension, inside repairFor) becomes a short repair on just
    // those notes instead of a third run at the whole phrase -- see
    // trailingFailsOnStep above. practice.stepIndex is deliberately left
    // alone here (repairFor's returnTo): the plan position does not move,
    // the repair sits on top of it until passed.
    if (!passed && result && !step.strum && phaseOf(step) === 'check' && trailingFailsOnStep(practice.results, practice.stepIndex) >= 2) {
      const repairStep = repairFor(judgedStep, result, step.passRule);
      if (repairStep) {
        repairStep.returnTo = practice.stepIndex;
        practice.repair = { step: repairStep, returnTo: practice.stepIndex };
        practice.playedEvents = [];
        saveLesson();
        renderPractice();
        return true;
      }
    }
    return false;
  }

  function finishStep(step, passed, opts) {
    const was = practice.stepIndex;
    practice.stepIndex = nextStep(practice.plan, practice.results);
    // The marks row (one mark per cue of THAT step) goes with its step. The bar strip and verdict line stay:
    // they name their bars, and the step after shows the result just earned (songs-switch-stops-recording).
    if (practice.stepIndex !== was) practice.lastMarks = null;
    practice.playedEvents = [];
    // Demo / transfer (src/core/teaching.js interludeAfter, driven by
    // nextPhase): an unjudged step between the one just done and the plan
    // step nextStep chose -- practice.stepIndex is already the plan position,
    // the interlude sits on top of it like a repair does. With no next
    // section to carry the skill into, the review is queued instead, and the
    // learner is only told (transferNote), not stopped.
    practice.transferNote = null;
    practice.interlude = null;
    const inter = interludeAfter({ prev: step, passed, next: practice.plan.steps[practice.stepIndex] || null, mode: practice.mode, unassessed: !!opts.unassessed });
    if (inter && inter.blocking) practice.interlude = inter.step;
    else if (inter && inter.review) {
      reviewStore.set({ v: 1, items: addReview(reviewQueue(), { ...inter.review, songId: practice.song.id, partId: practice.partId, instrumentId: practice.instrumentId, title: practice.song.title }, Date.now()) });
      practice.transferNote = t('songs.transfer.queued', { bars: (inter.review.bars[0] + 1) + '-' + (inter.review.bars[1] + 1) });
    }
    // The learner moved on from the top of this lesson, so a review queued
    // in an earlier session has been offered -- drop it (never in Check,
    // which does not show it).
    if (practice.mode !== 'check') reviewStore.set({ v: 1, items: dropReviews(reviewQueue(), { songId: practice.song.id, partId: practice.partId, before: sessionStartedAt }) });
    saveLesson();
    // The lesson just reached its end (the "whole piece" step passed): log
    // this practice session once, the same moment endSession() logs a
    // built-in drill's session.
    if (practice.stepIndex >= practice.plan.steps.length && !practice.sessionLogged && typeof api.logSession === 'function') {
      const summary = summarizePracticeSession(practice, api.now());
      if (summary) { practice.sessionLogged = true; api.logSession(summary); }
    }
    renderPractice();
  }

  function advance(passed, result, elapsedMs, opts = {}) {
    if (practice.repair) { advanceRepair(passed, result, elapsedMs); return; }
    const step = practice.plan.steps[practice.stepIndex];
    // Hands (H3): every read below that touches step.notes reads the CHOSEN
    // hand's notes only (handSplit's judged half) -- credit, mastery-key
    // dims, the assessment lines, and a repair's own note isolation
    // (repairFor indexes step.notes by result.matches, so it must line up
    // with what judgeAttempt() in finishRecording() above actually judged).
    // step.kind/phraseIndex/bars/passRule/bpm still read the full step --
    // those describe the STEP, not which hand is being judged.
    const judgedStep = handSplit(step).step;
    practice.results.push({ stepIndex: practice.stepIndex, passed });
    if (step.passRule && !opts.unassessed) {
      if (creditStep(step, judgedStep, passed, result, elapsedMs)) return;
    } else {
      // A listen step (passRule: null) is judged nothing itself -- clicking
      // its "Next" runs this same advance() with result: null, so without
      // this the PREVIOUS step's bar strip (still sitting in lastHeat) rides
      // along onto the step after the listen step, reading as that new,
      // never-yet-attempted step's own result.
      practice.lastHeat = null;
      practice.lastHeatBars = null;
      practice.lastAssessed = null;
      practice.lastCheckVerdict = null;
      practice.lastTry = null;
    practice.lastVerdict = null;
    }
    finishStep(step, passed, opts);
  }

  // Shared save-then-review step for a recording, whichever door it came
  // from (mic or Open file): save to the library, mark it Draft in the
  // status ledger (originalAudioKept: false -- Songs cannot keep the
  // original audio, see src/ui/songs/song-status.js's own comment), then
  // show the shared review screen. Mirrors src/ui/learn.js's
  // saveAndRenderResult, kept as its own copy here (not shared) since the
  // status-ledger write is Songs-only.
  async function onMicTake(song, warnings, rec) {
    // P3-5: notes already exist by the time this runs (transcribe() finished
    // synchronously inside record-door.js), but a learner can still have
    // left Songs in the instant since -- checked again immediately before
    // the save and again before the review renders, same two checkpoints
    // the file path in handleFile() below uses.
    const gen = door.generation();
    if (destroyed || door.generation() !== gen) return;
    let storedId;
    try {
      storedId = await library.add(song, { now: Date.now() });
    } catch (e) {
      say(t('songs.say.songSaveFailed', { reason: e && e.message ? e.message : String(e) }), 'no');
      return;
    }
    if (destroyed || door.generation() !== gen) return;
    say('');
    setSongStatus(markDraft, storedId, { needsCheck: (warnings || []).length, source: 'mic', originalAudioKept: false });
    // rec (src/ui/songs/record-door.js's raw-PCM capture, P3-7) is held only
    // in memory for this review screen -- Play original and Play along with
    // this recording -- never saved with the song (the ledger's
    // originalAudioKept stays false above: Songs still cannot keep the
    // original audio, only the notes). P3-8: also remembered here, keyed by
    // storedId, so the song header's own Play along action can hand off the
    // SAME decoded audio if this exact song is reopened before it is lost
    // (a panel remount, or the app closing, both drop it -- see
    // lastAudioRecSongId's own comment above).
    lastAudioRecSongId = storedId;
    lastAudioRec = rec || null;
    renderAddReview({ ...song, id: storedId }, warnings || [], rec || null);
    await refreshList();
  }

  // Built once per panel instance (src/ui/songs/review.js), same precedent
  // as src/ui/learn.js's own handoffs -- "Practise this" opens THIS panel's
  // own lesson directly (api.openPanel('songs') on an already-open Songs
  // just re-shows it, src/ui/panels.js), "Edit notes" opens the editor, and
  // "Play along with this recording" opens Play Along.
  const addSongHandoffs = makeHandoffs(api);
  function renderAddReview(song, warnings, audioRec, checkCount) {
    renderReview(resultEl, {
      song, warnings, checkCount, audioRec, api, say,
      onPractise: addSongHandoffs.openSongsPanel,
      onEditNotes: addSongHandoffs.openEditorPanel,
      onPlayAlong: addSongHandoffs.openPlayalongPanel,
    });
  }

  // One add loop for the multi-song imports (band pack, challenge): sequential,
  // stored ids back in input order. No try/catch -- each caller's own try says it.
  async function addAllToLibrary(songs) {
    const storedIds = [];
    for (const s of songs) storedIds.push(await library.add(s, { now: Date.now() }));
    return storedIds;
  }

  async function importAudioFile(file) {
    say(t('songs.say.working'));
    // P3-5: Cancel shows only for this branch -- decodeAudioData is the
    // one real async gap in this pipeline, long enough on a real
    // recording for a learner to change their mind mid-way. `gen` is this
    // attempt's own snapshot of the door's shared generation counter
    // (src/ui/songs/record-door.js); Cancel and leaving Songs (hide()
    // below) both bump it, which is how a still-running analysis is told
    // it is no longer the current one.
    analysing = true;
    addSongCancelBtn.hidden = false;
    const gen = door.generation();
    let result;
    try {
      result = await transcribeAudioFile(file, api, {
        isStale: () => destroyed || door.generation() !== gen,
        polyphonic: polyphonicCheckbox.checked,
      });
    } catch (e) {
      analysing = false;
      addSongCancelBtn.hidden = true;
      if (destroyed || e.cancelled) return; // Cancel/leaving already said its own piece
      say(t('songs.say.recordingUnreadable'), 'no');
      return;
    }
    analysing = false;
    addSongCancelBtn.hidden = true;
    const { song, report, rec } = result;
    if (refuseNoNotes(song, say, 'file')) return;
    const warnings = (report && report.needsCheck) || [];
    const { ok, errors } = validateSong(song);
    if (!ok) { say(t('songs.say.recordingUnusable', { reasons: errors.join('; ') }), 'no'); return; }
    // Never save an analysis that outlived Cancel or leaving Songs: notes
    // exist by now, but this attempt is no longer the current one.
    if (destroyed || door.generation() !== gen) return;
    let storedId;
    try {
      storedId = await library.add(song, { now: Date.now() });
    } catch (e) {
      say(t('songs.say.songSaveFailed', { reason: e && e.message ? e.message : String(e) }), 'no');
      return;
    }
    if (destroyed || door.generation() !== gen) return;
    say((report && report.feelLine) || '', 'ok'); // one plain swung/straight line (from the beat track), when there was one
    setSongStatus(markDraft, storedId, { needsCheck: warnings.length, source: 'file', originalAudioKept: false });
    // P3-8: remembered the same way onMicTake() does, above.
    lastAudioRecSongId = storedId;
    lastAudioRec = rec || null;
    renderAddReview({ ...song, id: storedId }, warnings, rec);
    await refreshList();
    return;
  }

  async function importBandPack(file, route) {
    let pack;
    try {
      const buffer = await readFile(file, route);
      pack = readBandPack(new Uint8Array(buffer));
    } catch (e) {
      say(e && e.message ? e.message : String(e), 'no');
      return;
    }
    let storedIds;
    try {
      storedIds = await addAllToLibrary(pack.songs);
    } catch (e) {
      say(t('songs.say.packPartial', { reason: e && e.message ? e.message : String(e) }), 'no');
      return;
    }
    // D2: a song whose id collided with one already in the library was
    // reassigned (song-2, song-3, ...) by library.add() above -- reconciled
    // here so the part-assignment lines below (and anything read from
    // pack.songs after this point) name the id that is actually stored.
    const packIn = pack.songs;
    pack.songs = withStoredIds(pack.songs, storedIds);
    const packDup = alreadyInLibraryNote(packIn, storedIds);
    say(t(pack.songs.length === 1 ? 'songs.say.packAddedOne' : 'songs.say.packAddedMany', { count: pack.songs.length, name: pack.name, note: packDup ? ' ' + packDup : '' }), 'ok');
    // Part assignments, read-only: one line per song that carries one,
    // "<title>: <member> plays <part name>, ...". A song with no
    // assignment (pack.parts[i] is null) gets no line at all.
    pack.songs.forEach((s, i) => {
      const assignment = pack.parts[i];
      if (!assignment) return;
      const line = Object.entries(assignment)
        .map(([member, partIndex]) => member + ' plays ' + (s.parts[partIndex] ? s.parts[partIndex].name : 'part ' + (partIndex + 1)))
        .join(', ');
      bandPackPartsEl.appendChild(el('p', { class: 'panel-songs-band-pack-parts', text: s.title + ': ' + line }));
    });
    await refreshList();
    return;
  }

  async function importChallenge(file, route) {
    let challenge;
    try {
      const text = await readFile(file, route);
      challenge = parseChallenge(text);
    } catch (e) {
      say(t('songs.say.fileUnreadable', { reason: e && e.message ? e.message : String(e) }), 'no');
      return;
    }
    let storedIds;
    try {
      storedIds = await addAllToLibrary(challenge.songs);
    } catch (e) {
      say(t('songs.say.challengePartial', { reason: e && e.message ? e.message : String(e) }), 'no');
      return;
    }
    // D2: reconcile any collision-reassigned id BEFORE renderChallenge()
    // reads challenge.songs -- its progress[s.id] lookup and each song's
    // own "Open" button (openSong(song)) must reference the id that is
    // actually stored, not the id the file happened to carry.
    const challengeDup = alreadyInLibraryNote(challenge.songs, storedIds);
    challenge.songs = withStoredIds(challenge.songs, storedIds);
    say(t(challenge.songs.length === 1 ? 'songs.say.challengeAddedOne' : 'songs.say.challengeAddedMany', { title: challenge.title, count: challenge.songs.length, note: challengeDup ? ' ' + challengeDup : '' }), 'ok');
    renderChallenge(challenge);
    await refreshList();
    // The challenge list sits under the whole library, far below the message: bring it on screen (guarded like the song-heading scroll).
    libraryDetails.open = true; // an open lesson folds the library; a collapsed <details> would hide the list
    if (typeof challengeSection.scrollIntoView === 'function') challengeSection.scrollIntoView({ block: 'start' });
    return;
  }

  async function importNotationFile(file, route) {
    let song, warnings;
    try {
      const data = await readFile(file, route);
      // routeImportFile() decided the kind above; importerFor() (src/ui/
      // songs/import-route.js) is the one place that maps a kind to its
      // actual importer, so a .gp file reaches importGp7 rather than
      // falling through to the MusicXML importer.
      const importer = importerFor(route.kind);
      if (!importer) throw new Error('no importer for file kind "' + route.kind + '"');
      ({ song, warnings } = importer(data, { fileName: file.name }));
    } catch (e) {
      say(t('songs.say.fileUnreadable', { reason: e && e.message ? e.message : String(e) }), 'no');
      return;
    }
    if (!song || !Array.isArray(song.parts) || !song.parts.some((p) => p.notes && p.notes.length)) {
      say(t('songs.say.fileNoNotes'), 'no');
      return;
    }
    const { ok, errors } = validateSong(song);
    if (!ok) {
      say(t('songs.say.fileUnusable', { reasons: errors.join('; ') }), 'no');
      return;
    }
    let storedId;
    try {
      storedId = await library.add(song, { now: Date.now() });
    } catch (e) {
      say(t('songs.say.songSaveFailed', { reason: e && e.message ? e.message : String(e) }), 'no');
      return;
    }
    // D2: a single import mentions the stored id in its own message only
    // when it actually changed (a same-titled song already in the library) --
    // nothing else here reads song.id afterward, so there is no other place
    // to reconcile.
    const idNote = storedId !== song.id ? ' ' + t('songs.say.idNote', { newId: storedId, oldId: song.id }) : '';
    warnings = (warnings || []).map(plainImportWarning);
    if (warnings.length) say(t('songs.say.addedWarn', { title: song.title, warnings: warnings.join(' '), note: idNote }), 'ok');
    else say(t('songs.say.added', { title: song.title, note: idNote }), 'ok');
    // E6c: what changed to fit the KEYBOARD specifically -- a single-song
    // notation import only (never the audio/band-pack/challenge branches
    // above), and only shown for kbd; silent for every other instrument
    // and whenever fidelityReport finds nothing worth saying.
    const noticeText = fidelityNoticeFor({ ...song, id: storedId }, api);
    fidelityMsg.textContent = noticeText;
    fidelityMsg.hidden = !noticeText;
    // A notation import carries no warnings most of the time (an unresolved
    // check item is the exception, e.g. a tempo-less ABC file) -- Checked
    // the moment it lands when there is nothing to check, a Draft when
    // there is, same as a transcribed recording just above.
    if (warnings && warnings.length) setSongStatus(markDraft, storedId, { needsCheck: warnings.length, source: 'notation', originalAudioKept: false });
    else setSongStatus((l, id) => markChecked(markDraft(l, id, { source: 'notation' }), id), storedId);
    renderAddReview({ ...song, id: storedId }, warnings || [], null);
    await refreshList();
  }

  async function handleFile() {
    const file = importInput.files && importInput.files[0];
    importInput.value = '';
    if (!file) return;
    bandPackPartsEl.innerHTML = '';
    resultEl.hidden = true;
    resultEl.innerHTML = '';
    fidelityMsg.hidden = true;
    fidelityMsg.textContent = '';
    // classifyAddFile (src/ui/songs/add-source.js) tells a recording from a
    // score/challenge/band-pack from an unknown file, so this one input
    // never has to ask -- routeImportFile still decides how a notation kind
    // reads/imports (classified.route), unchanged from before.
    const classified = classifyAddFile(file.name, file.type);
    if (classified.kind === 'unknown') {
      say(t('songs.say.unsupported'), 'no');
      return;
    }
    if (classified.kind === 'unsupported-gp') {
      say(t('songs.say.unsupportedGp'), 'no');
      return;
    }
    const route = classified.route;
    if (classified.kind === 'audio') { await importAudioFile(file); return; }
    if (route.kind === 'band-pack') { await importBandPack(file, route); return; }
    if (route.kind === 'challenge') { await importChallenge(file, route); return; }
    await importNotationFile(file, route);
  }

  importInput.addEventListener('change', handleFile);

  // A pending requestOpenSong() (src/app.js's keyboard hand-off and capture's
  // "Make it a lesson", src/ui/pathway.js, src/ui/editor.js's "Practise this",
  // src/ui/songs/review.js's makeHandoffs) -- read once, on the very next
  // show(), then cleared so it never re-fires the next time a learner opens
  // Songs normally. This path goes through startPractice(), which un-hides
  // the lesson section (openSong() is skipped). A song this panel cannot
  // find (removed, or from a store that failed to open) is silently
  // skipped rather than shown as an error: the request has already served
  // its purpose of getting the learner here.
  async function checkOpenRequest() {
    const req = api.store(OPEN_REQUEST_STORE_ID).get();
    if (!req || !req.songId) return;
    api.store(OPEN_REQUEST_STORE_ID).set(null);
    // A starter song (e.g. the kbd practice hand-off's Hot Cross Buns) is
    // never IN the library -- library.get() alone would come back null and
    // silently drop the request, same bug renderCarryOn already had to work
    // around above. Checked first, same order renderCarryOn uses.
    const starter = starterById(req.songId);
    const song = starter || (await library.get(req.songId));
    if (!song || !song.parts.length) return;
    const partId = req.partId || song.parts[0].id;
    const instrument = req.instrumentId ? READY_INSTRUMENTS.find((i) => i.id === req.instrumentId) : undefined;
    // Goes straight to startPractice(), skipping openSong()'s own part-list
    // branch (a hand-off from Learn this/the editor always names a real
    // part) -- but a song opened this way still needs its own action row
    // (P3-8), same as any other way into a lesson. A starter song passes
    // null as the library id here (never its starter id), the same reason
    // openSong() below does: passing the starter id would route the action
    // row's 'Edit notes' at openEditorPanel with a starter id it cannot open.
    songHeader(song, starter ? null : req.songId);
    startPractice(song, partId, instrument, { returnTo: req.returnTo || null, mode: req.mode });
  }

  // "Carry on: <title>": the newest saved lesson place still short of the
  // last step (a finished lesson's entry was already dropped by
  // saveLesson()), so `lessons[0]`, when there is one, is exactly it.
  // Clicking opens that song the same way clicking its row would --
  // openSong() itself auto-starts a one-part song, so startPractice() is
  // only called here on top of it for a multi-part song, naming the saved
  // part; either way it is startPractice()'s own key check, not this
  // button, that decides whether the lesson actually resumes.
  async function renderCarryOn() {
    if (practice) { carryOnBtn.hidden = true; return; }
    const lessons = sanitizeLessonList((store.get() || {}).lessons);
    const entry = lessons[0];
    if (!entry) { carryOnBtn.hidden = true; return; }
    const songId = entry.key.songId;
    let song = starterById(songId);
    const libraryId = song ? null : songId;
    if (!song) { try { song = await library.get(songId); } catch (e) { song = null; } }
    if (!song) { carryOnBtn.hidden = true; return; }
    carryOnBtn.textContent = 'Carry on: ' + song.title;
    carryOnBtn.hidden = false;
    carryOnBtn.onclick = () => {
      openSong(song, libraryId);
      if (song.parts.length > 1) startPractice(song, entry.key.partId);
    };
  }

  refreshList();

  return {
    show() {
      refreshList();
      // Gap 2: a track added from Play Along while this panel stayed mounted (its onChange
      // restarts an open lesson with the track once the list is read).
      backing.refresh();
      checkOpenRequest();
      renderCarryOn();
      // P3-5: cleared here whether or not there is anything to show, so a
      // repeat openPanel('songs') call on an already-open instance (no
      // remount) does not keep displaying a leaving message from earlier in
      // this same session -- it is meant to be read once.
      importMsg.textContent = '';
      const addState = api.store(ADD_STATE_STORE_ID).get();
      if (addState && addState.interrupted) {
        api.store(ADD_STATE_STORE_ID).set(null);
        say(t('songs.say.lastStopped'));
      }
    },
    hide() {
      stopRecording();
      // A learner who judged at least one step then switched to another
      // panel without finishing the lesson still gets that practice counted
      // -- otherwise a session cut short by "I'll come back to this" never
      // shows up in the practice log at all. Same logSession() path and the
      // same practice.sessionLogged guard the lesson-finish call above uses,
      // so returning to this same lesson and finishing it later does not
      // log a second row for the steps already counted here.
      if (practice && !practice.sessionLogged && typeof api.logSession === 'function') {
        const summary = summarizePracticeSession(practice, api.now());
        if (summary) { practice.sessionLogged = true; api.logSession(summary); }
      }
      // P3-4: leaving Songs mid-recording (Add a song open, count-in or
      // capture running) must stop the door's own meter/count-in the same
      // way switching away from "Learn this" already does (src/ui/learn.js)
      // -- otherwise its RAF loop and timers keep running for a panel that
      // is no longer on screen.
      // P3-5: read busy()/analysing BEFORE door.hide() resets the door's own
      // flags -- door.hide() also bumps generation regardless, which is
      // what actually stops a still-running save/analysis; this only
      // decides whether the NEXT show() has something to tell the learner.
      const wasBusy = door.busy() || analysing;
      door.hide();
      if (wasBusy) api.store(ADD_STATE_STORE_ID).set({ interrupted: true });
    },
    // Mirrors hide()'s door.hide() -- called when the panel itself is torn
    // down rather than merely hidden, so nothing of the door's own state
    // (its stream, its timers) survives past the panel's own lifetime.
    // destroyed additionally guards an in-flight save/render (onMicTake,
    // handleFile's audio branch) still running in this closure from writing
    // to a store or a resultEl that is about to be removed from the
    // document.
    destroy() {
      destroyed = true;
      handsFreeTarget = null;
      door.destroy();
    },
  };
}

export function register(panels) {
  panels.register({
    id: 'songs',
    get name() { return t('nav.songs'); },
    tag: 'practice a tune',
    color: '#5be08a',
    mount: mountSongsPanel,
  });
}
