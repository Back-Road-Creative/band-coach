// "Record a tune" panel: edits a transcribed or already-saved song with the
// ops in src/song/edit.js, drawn with the notation engine (src/notation/)
// and hit-tested with hitTest -> play back with api.tone -> save to the
// shared song library (src/song/library.js). P3-12: recording and file
// import (transcribe(), src/song/transcribe.js) moved to Songs -> Add a
// song (src/ui/songs/record-door.js) -- this panel only ever receives an
// already-transcribed Song, via loadSong()/checkOpenRequest() below.
//
// Registered as panel "editor" per the Wave-W contract (src/ui/panels.js):
// `register(panels)` calls `panels.register({ id, name, tag, color, mount })`.
import {
  moveNote,
  repitch,
  deleteNote,
  insertNote,
  splitNote,
  mergeWithNext,
  setTie,
  setBpm,
  setMetre,
  shiftBarline,
  halveDurations,
  doubleDurations,
  octaveShiftPart,
  createHistory,
  hitTest,
} from '../song/edit.js';
import { validateSong, ticksToSeconds } from '../song/model.js';
import { createLibrary, indexedDbStore, memoryStore } from '../song/library.js';
import { drawPrimitives } from '../notation/draw-canvas.js';
import { layoutSong } from './editor/layout-song.js';
import { stashWorking, restoreWorking } from './editor/working-copy.js';
import { starterById } from '../song/starter/index.js';
import { sanitizeStatusLedger, markDraft, markChecked } from './songs/song-status.js';
import { requestOpenSong } from './songs/open-request.js';
import { el } from './dom.js';
import { APP_NAMES } from '../core/app-names.js';

// A cross-panel "load this saved song for editing next time Record a tune is
// shown" request (used by src/ui/learn.js's "Fix it up" button, the same
// pattern src/ui/songs.js's requestOpenSong()/OPEN_REQUEST_STORE_ID already
// uses -- a panel only ever gets its own mounted instance, so there is no
// direct call from one panel's module into another's running closure).
// Backed by this panel's own saved-data slot (api.store), read once by
// mountEditor's show() below and cleared so it never re-fires.
const EDITOR_OPEN_REQUEST_STORE_ID = 'editor-open-request';
// P3-10: `starterId`, when given, is the id of a starter tune (src/song/
// starter/index.js) rather than a saved library song -- songs.js's "Edit
// notes" on a starter has no library id of its own to hand over, so it
// sends the starter's id under its own key instead of songId, and only
// when it is actually given (keeps the request shape identical to before
// for every caller that never passes one, e.g. "Fix it up").
export function requestOpenInEditor(api, songId, needsCheck, { starterId } = {}) {
  const req = { songId, needsCheck: Array.isArray(needsCheck) ? needsCheck : [] };
  if (starterId) req.starterId = starterId;
  api.store(EDITOR_OPEN_REQUEST_STORE_ID).set(req);
}

// P3-10: the unsaved-work stash -- this panel's own saved-data slot (see
// working-copy.js's own header comment for why this is the only place it
// survives a panel switch). hide() stashes it here whenever a song is open;
// show() restores it and clears the slot the moment it is read back.
const EDITOR_WORKING_STORE_ID = 'editor-working';

// Shared across every unit that writes to the saved-song library — see the
// author brief's "Wiring wave W" section: "every unit uses exactly that
// database name." (src/song/library.js's own header comment shows a
// different example name, 'band-coach-songs'; that file is not this unit's
// to change, so this deliberately follows the brief's literal string rather
// than the comment.)
const LIBRARY_DB_NAME = APP_NAMES.songsDb;

// transcribe() produces exactly one part, 'melody', UNLESS the "More than
// one note at a time" checkbox sent it opts.polyphonic (src/song/
// transcribe.js), in which case it comes back with one part per voice heard
// (melody/bass/inner/percussion). Editing tools (delete/split/insert/arrow
// keys/etc.) work on whichever part was last clicked in the notation —
// `activePartIndex`, starting at part 0 for every newly loaded song.
let activePartIndex = 0;
const GRID_TICKS = 480 / 4; // a 16th note; the grid every move/insert/quantize snaps to.
const MIN_INSERT_DUR = GRID_TICKS;

const PC_TO_MAJOR_KEY = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PC_TO_MINOR_KEY = ['Cm', 'C#m', 'Dm', 'D#m', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'A#m', 'Bm'];

function keyName(key) {
  if (!key) return 'C';
  return key.mode === 'minor' ? PC_TO_MINOR_KEY[key.tonic] : PC_TO_MAJOR_KEY[key.tonic];
}

// Pure decision behind saveSong(): does "Save to my songs" overwrite the
// song this panel loaded, or create a new entry? A song this panel never
// loaded (freshly transcribed) has nothing to overwrite, so it always adds.
// A loaded song saves in place UNLESS the explicit "Save a copy" action
// asked for a new entry -- BC-08's editor half was every correction save
// silently forking off a new suffixed copy instead of fixing the one the
// learner opened via "Fix it up".
export function chooseSaveTarget({ loadedId, asCopy }) {
  if (loadedId && !asCopy) return { mode: 'update', id: loadedId };
  return { mode: 'add' };
}

// Pure decision behind loadSong(): what report (notesCaptured/needsCheck/
// acknowledged) does a handed-over song load with? A song "Fix it up"
// (src/ui/learn.js) sends over with unresolved check items keeps that SAME
// list, unacknowledged -- loadSong() used to always reset needsCheck: []
// and acknowledged: true, so the check list the learner was just shown on
// the Learn result screen silently vanished on hand-over. No needsCheck
// (or an empty one) keeps the old behaviour: nothing to check, editing
// unlocks immediately.
export function loadReport(song, needsCheck) {
  const list = Array.isArray(needsCheck) ? needsCheck : [];
  return {
    notesCaptured: song.parts[0] ? song.parts[0].notes.length : 0,
    needsCheck: list,
    acknowledged: list.length === 0,
  };
}

function clefFor(rec) {
  if (!rec || !Array.isArray(rec.clefs) || !rec.clefs.length) return 'treble';
  return rec.clefs.indexOf('grand') >= 0 ? 'grand' : rec.clefs[0];
}

// Test-only escape hatch, for reading the current Song back out in a test
// (wired to window.__coach.editorSong). Only one editor panel is ever
// mounted, so a module-level pointer is enough. P3-12: the recording debug
// seams (__setDebugFrames/__isRecording) moved to src/ui/songs/record-
// door.js, the only place a learner records now.
let debugSong = null;
export function __getDebugSong() {
  return debugSong;
}

export function register(panels) {
  panels.register({
    id: 'editor',
    name: 'Record a tune',
    tag: 'record',
    color: '#5b8dee',
    mount(hostEl, api) {
      return mountEditor(hostEl, api);
    },
  });
}

function mountEditor(hostEl, api) {
  let song = null;
  let history = null;
  let report = null;
  let acknowledged = false;
  let selected = null; // note index into song.parts[activePartIndex].notes, or null
  let hitboxes = [];
  let library = null;
  let playing = false;
  // The id this panel loaded the current song under (loadSong sets it), or
  // null for a starter tune, which checkOpenRequest() below deliberately
  // resets to null (never the starter's own id). Read by saveSong via
  // chooseSaveTarget to decide whether "Save to my songs" corrects that song
  // in place or creates a new one -- see chooseSaveTarget's own comment for
  // why.
  let loadedId = null;

  // ---- library (lazy: IndexedDB in the real app, memory when it throws) ---
  function getLibrary() {
    if (library) return library;
    try {
      library = createLibrary(indexedDbStore(indexedDB, LIBRARY_DB_NAME));
    } catch (e) {
      library = createLibrary(memoryStore());
    }
    return library;
  }

  // ---- DOM ---------------------------------------------------------------
  const titleInput = el('input', {
    type: 'text', id: 'editorTitle', value: 'My recording',
    'aria-label': 'Song title',
    // P3-10: the title is the simplest visible edit a learner can make
    // without touching the canvas at all -- markDirty() is a hoisted
    // function declaration (defined further down, alongside saveBtn), so
    // this is safe even though it is wired up before that point textually.
    oninput: () => markDirty(),
  });
  // P3-12: recording and file import moved to Songs -> Add a song
  // (src/ui/songs/record-door.js) -- this status line stays, for loadSong()/
  // checkOpenRequest()/applyRestoredWorking() below, which all still report
  // through it once a song lands here already transcribed.
  const recordStatus = el('span', { class: 'editor-status', 'aria-live': 'polite' });

  const checkBox = el('div', { class: 'editor-check', id: 'editorCheck', hidden: 'hidden' });
  const checkList = el('ul');
  const ackCheckbox = el('input', { type: 'checkbox', id: 'editorAck' });
  checkBox.append(
    el('p', { text: "Before you practice or save, check these:" }),
    checkList,
    el('label', { for: 'editorAck' }, [ackCheckbox, document.createTextNode(" I've checked these")]),
  );

  const say = el('p', { class: 'editor-say', 'aria-live': 'polite' });
  // api.say (panelApi) writes to the main trainer's #feedback element, which
  // is hidden for as long as any panel (including this one) is open — so it
  // has no visible effect while a learner is looking at this screen. Called
  // anyway, alongside this panel's own visible message, on the chance that
  // gets fixed; the visible copy lives here regardless.
  function tell(text, kind) {
    say.textContent = text;
    say.className = 'editor-say' + (kind ? ' ' + kind : '');
    api.say(text, kind);
  }

  const canvas = el('canvas', { class: 'editor-canvas', id: 'editorCanvas', tabindex: '0', 'aria-label': 'The recorded song, as sheet music. Use arrow keys to select and move notes, plus/minus to change pitch, Delete to remove, Ctrl+Z to undo, Ctrl+Y to redo.' });

  const bpmInput = el('input', { type: 'number', id: 'editorBpm', min: '20', max: '300', 'aria-label': 'Beats per minute' });
  const metreNum = el('input', { type: 'number', id: 'editorMetreNum', min: '1', max: '32', 'aria-label': 'Beats per bar' });
  const metreDen = el('select', { id: 'editorMetreDen', 'aria-label': 'Note value of one beat' });
  [1, 2, 4, 8, 16, 32, 64].forEach((d) => metreDen.appendChild(el('option', { value: String(d), text: '/' + d })));
  const pickupInput = el('input', { type: 'number', id: 'editorPickup', min: '0', step: String(GRID_TICKS), value: '0', 'aria-label': 'Pickup length in ticks' });

  const btn = (label, onClick, extra = {}) => el('button', { type: 'button', text: label, onclick: onClick, ...extra });

  const playBtn = btn('Play', playSong, { id: 'editorPlayBtn' });
  const saveBtn = btn('Save to my songs', () => saveSong(false), { id: 'editorSaveBtn' });
  // Only meaningful once a song has been loaded from the library (via "Fix
  // it up") -- a freshly transcribed song has nothing to copy FROM, so this
  // behaves exactly like Save until one is loaded (chooseSaveTarget already
  // adds in that case regardless of asCopy).
  const saveCopyBtn = btn('Save a copy', () => saveSong(true), { id: 'editorSaveCopyBtn' });
  // P3-10: a plain "have I saved this?" line -- "Not saved yet" the moment
  // a song is loaded or transcribed or touched by any edit, "Saved" the
  // moment Save succeeds. Never inferred from the DB (a fresh transcription
  // has nothing saved to compare against): the panel's own actions drive it
  // directly via markDirty()/markSaved() below.
  const savedStatusEl = el('p', { class: 'editor-saved-status', 'aria-live': 'polite' });
  function markDirty() { savedStatusEl.textContent = 'Not saved yet'; }
  function markSaved() { savedStatusEl.textContent = 'Saved'; }
  // "Practise this" / "Back to songs": only meaningful once a song has
  // actually been saved -- hidden again the moment a fresh song is loaded/
  // transcribed, so they never point at whatever was saved last time this
  // panel was open.
  const backToSongsBtn = btn('Back to songs', () => { api.openPanel('songs'); }, { id: 'editorBackToSongsBtn', hidden: 'hidden' });
  const practiseBtn = btn('Practice this', () => { requestOpenSong(api, loadedId); api.openPanel('songs'); }, { id: 'editorPractiseBtn', hidden: 'hidden' });
  function hidePostSaveButtons() { backToSongsBtn.hidden = true; practiseBtn.hidden = true; }
  const undoBtn = btn('Undo', () => { if (!history) return; setSongState(history.undo()); render(); }, { id: 'editorUndoBtn' });
  const redoBtn = btn('Redo', () => { if (!history) return; setSongState(history.redo()); render(); }, { id: 'editorRedoBtn' });
  const deleteBtn = btn('Delete note', () => {
    if (selected === null) return;
    applyOp((s) => deleteNote(s, activePartIndex, selected), { clearSelection: true });
  });
  const splitBtn = btn('Split note in half', () => {
    if (selected === null) return;
    const note = song.parts[activePartIndex].notes[selected];
    const at = selected;
    applyOp((s) => splitNote(s, activePartIndex, selected, Math.max(1, Math.round(note.dur / 2))));
    // keep the FIRST half selected, so "Merge with next" puts the two halves back together instead of reaching for the following note
    if (selected !== at && song.parts[activePartIndex].notes[at + 1]) { selected = at; render(); }
  });
  const mergeBtn = btn('Merge with next', () => {
    if (selected === null) return;
    applyOp((s) => mergeWithNext(s, activePartIndex, selected));
  });
  const tieBtn = btn('Tie to previous', () => {
    if (selected === null) return;
    applyOp((s) => setTie(s, activePartIndex, selected, !isTied()));
  });
  const insertBtn = btn('Insert note', insertHere);
  // halveDurations/doubleDurations (src/song/edit.js) rescale every note's
  // ticks and the song's bpm by the SAME factor, so the tune keeps its
  // speed and only the notation changes. (Until 2026-09-19 bpm moved the
  // other way, which made playback four times too fast; tests/unit/
  // editor-ops.test.mjs now pins the sounding position of a note.)
  const halveBtn = btn('Halve note values (the tune keeps its speed)', () => applyOp((s) => halveDurations(s)));
  const doubleBtn = btn('Double note values (the tune keeps its speed)', () => applyOp((s) => doubleDurations(s)));
  const octaveUpBtn = btn('Whole song up an octave', () => applyOp((s) => octaveShiftPart(s, activePartIndex, 1)));
  const octaveDownBtn = btn('Whole song down an octave', () => applyOp((s) => octaveShiftPart(s, activePartIndex, -1)));
  const pickupBtn = btn('Shift barline (pickup)', () => {
    // a pickup is at most one bar: anything longer only pushes the tune off into empty space
    const bar = Math.round(480 * 4 * song.metre.num / song.metre.den);
    const ticks = Math.min(bar, Number(pickupInput.value) || 0);
    pickupInput.value = String(ticks);
    applyOp((s) => shiftBarline(s, ticks));
  });

  bpmInput.addEventListener('change', () => {
    // The field's own min/max (20-300) only mark a typed value invalid; hold it there and say so. A blank or non-number goes back to the song's real tempo.
    const typed = Number(bpmInput.value);
    if (bpmInput.value.trim() === '' || !Number.isFinite(typed)) { syncFormFields(); return; }
    const v = Math.min(300, Math.max(20, typed));
    if (v !== typed) tell('Tempo can be 20 to 300 beats a minute, so it was set to ' + v + '.');
    applyOp((s) => setBpm(s, v));
    syncFormFields();
  });
  const applyMetre = () => {
    const num = Math.min(32, Math.max(1, Math.round(Number(metreNum.value) || 4)));
    const den = Number(metreDen.value) || 4;
    applyOp((s) => setMetre(s, { num, den }));
    syncFormFields();
  };
  metreNum.addEventListener('change', applyMetre);
  metreDen.addEventListener('change', applyMetre);

  const toolbar = el('div', { class: 'editor-toolbar' }, [
    playBtn, saveBtn, saveCopyBtn, undoBtn, redoBtn, deleteBtn, splitBtn, mergeBtn, tieBtn, insertBtn,
    el('label', { for: 'editorBpm', text: 'Tempo (beats a minute)' }), bpmInput,
    el('label', { for: 'editorMetreNum', text: 'Beats/bar' }), metreNum, metreDen,
    el('label', { for: 'editorPickup', text: 'Pickup (ticks)' }), pickupInput, pickupBtn,
    halveBtn, doubleBtn, octaveUpBtn, octaveDownBtn,
  ]);

  // P3-11: focused by show() so a screen reader announces "Record a tune"
  // the moment this panel opens, the same as songs.js's addSongHeading.
  const heading = el('h2', { text: 'Record a tune', tabindex: '-1' });
  const root = el('div', { class: 'panel-editor' }, [
    heading,
    el('p', { text: 'Fix up the notes, then save. To record or open a file, use Add a song in Songs.' }),
    el('div', { class: 'editor-record' }, [
      el('label', { for: 'editorTitle', text: 'Title' }), titleInput, recordStatus,
    ]),
    checkBox,
    toolbar,
    canvas,
    say,
    savedStatusEl,
    el('div', { class: 'editor-post-save' }, [backToSongsBtn, practiseBtn]),
  ]);
  hostEl.appendChild(root);
  setControlsEnabled(false);

  // A song handed over already-built (src/ui/learn.js's "Fix it up"), rather
  // than one just transcribed here. It was already validated by whoever
  // saved it, but may still carry the SAME needsCheck list the learner saw
  // on the Learn result screen (loadReport, above) -- passed through so
  // that list, and the mandatory acknowledgement gate behind it, survives
  // the hand-over instead of silently vanishing. No needsCheck (or an
  // empty one) unlocks editing immediately, same as before.
  function loadSong(loadedSong, needsCheck) {
    song = loadedSong;
    debugSong = song;
    loadedId = loadedSong.id;
    report = loadReport(song, needsCheck);
    history = createHistory(song);
    selected = null;
    activePartIndex = 0;
    acknowledged = report.acknowledged;
    titleInput.value = song.title;
    syncFormFields();
    renderCheckList();
    recordStatus.textContent = 'Loaded "' + song.title + '" for editing.';
    setControlsEnabled(acknowledged);
    markDirty();
    hidePostSaveButtons();
    render();
  }

  // A pending requestOpenInEditor() -- read once, on the very next show(),
  // then cleared so it never re-fires the next time a learner opens this
  // panel normally. A song this panel cannot find (removed, or from a store
  // that failed to open) is silently skipped, same precedent as songs.js's
  // own checkOpenRequest().
  async function checkOpenRequest() {
    const req = api.store(EDITOR_OPEN_REQUEST_STORE_ID).get();
    if (!req || (!req.songId && !req.starterId)) return;
    api.store(EDITOR_OPEN_REQUEST_STORE_ID).set(null);
    // P3-10: a starter tune (src/song/starter/index.js) has never been
    // saved anywhere a learner owns, so editing it must never touch the
    // shipped starter itself -- loadSong() below sets loadedId to the
    // starter's OWN id (it is a real Song, with one), which is overridden
    // back to null right after so chooseSaveTarget() (Save button) treats
    // it exactly like a fresh transcription: "Save to my songs" always adds
    // a brand new entry, titled "My copy of <the starter's title>".
    if (req.starterId) {
      const starter = starterById(req.starterId);
      if (!starter) return;
      loadSong(starter, req.needsCheck);
      loadedId = null;
      titleInput.value = 'My copy of ' + starter.title;
      return;
    }
    const loaded = await getLibrary().get(req.songId);
    if (!loaded) return;
    loadSong(loaded, req.needsCheck);
  }

  function renderCheckList() {
    checkList.innerHTML = '';
    (report.needsCheck || []).forEach((line) => checkList.appendChild(el('li', { text: line })));
    checkBox.hidden = !(report.needsCheck && report.needsCheck.length);
    ackCheckbox.checked = false;
  }

  ackCheckbox.addEventListener('change', () => {
    acknowledged = ackCheckbox.checked;
    setControlsEnabled(acknowledged && !!song);
  });

  function setControlsEnabled(on) {
    [playBtn, saveBtn, saveCopyBtn, undoBtn, redoBtn, deleteBtn, splitBtn, mergeBtn, tieBtn, insertBtn,
      bpmInput, metreNum, metreDen, pickupInput, pickupBtn, halveBtn, doubleBtn, octaveUpBtn, octaveDownBtn,
      canvas].forEach((node) => { node.disabled = !on; });
    canvas.setAttribute('aria-disabled', String(!on));
  }

  // ---- editing ---------------------------------------------------------
  function setSongState(s) {
    song = s;
    debugSong = song;
    syncFormFields();
    markDirty();
  }

  function syncFormFields() {
    if (!song) return;
    bpmInput.value = String(Math.round(song.bpm * 100) / 100);
    metreNum.value = String(song.metre.num);
    metreDen.value = String(song.metre.den);
  }

  // opFn(song) -> Song | { song, changed } (any op above). Runs it through
  // history so undo/redo cover it, updates selection from `changed` when
  // given, and re-renders.
  function applyOp(opFn, { clearSelection = false } = {}) {
    if (!song || !history) return;
    let result;
    try {
      result = history.apply(opFn);
    } catch (e) {
      api.recordError('editor:op', e);
      tell('That could not be done.', 'no');
      return;
    }
    setSongState(history.current());
    if (clearSelection) {
      selected = null;
    } else if (result && Array.isArray(result.changed) && result.changed.length) {
      const last = result.changed[result.changed.length - 1];
      selected = typeof last === 'number' ? last : selected;
    }
    render();
  }

  function isTied() {
    if (selected === null) return false;
    const note = song.parts[activePartIndex].notes[selected];
    return !!(note && note.tieFromPrev);
  }

  function insertHere() {
    const notes = song.parts[activePartIndex].notes;
    const base = selected !== null && notes[selected] ? notes[selected] : notes[notes.length - 1];
    const start = base ? base.start + base.dur : 0;
    const midi = base ? base.midi : 60;
    applyOp((s) => insertNote(s, activePartIndex, { start, dur: MIN_INSERT_DUR, midi }));
  }

  // ---- drawing + hit testing --------------------------------------------
  function render() {
    if (!song) {
      canvas.width = 300;
      canvas.height = 40;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillText('Nothing recorded yet.', 10, 20);
      hitboxes = [];
      return;
    }
    const rec = api.instrument();
    const clef = clefFor(rec);
    const width = Math.max(220, Math.min(340, (hostEl.clientWidth || 340) - 20));
    // One lane per part (src/ui/editor/layout-song.js already lays out one
    // part at a time), stacked vertically with a text label above each when
    // there is more than one -- a mono song keeps today's single, unlabelled
    // staff exactly as before. Each hitbox is tagged with the part it came
    // from so a click on any lane both selects the note AND makes that
    // lane's part the one the toolbar/keyboard edit.
    const LABEL_HEIGHT = song.parts.length > 1 ? 18 : 0;
    let yOffset = 0;
    const lanes = song.parts.map((part, pIndex) => {
      const layout = layoutSong(song, pIndex, { clef, key: keyName(song.key), width });
      const laneY0 = yOffset;
      yOffset += LABEL_HEIGHT + layout.barCount * layout.rowHeight;
      return { part, pIndex, layout, laneY0 };
    });
    canvas.width = width;
    canvas.height = yOffset + 10;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hitboxes = [];
    lanes.forEach(({ part, pIndex, layout, laneY0 }) => {
      if (LABEL_HEIGHT) {
        ctx.save();
        ctx.font = '12px sans-serif';
        ctx.fillStyle = '#1a1a1a';
        ctx.fillText(part.name || part.role || ('Part ' + (pIndex + 1)), 4, laneY0 + 13);
        ctx.restore();
      }
      ctx.strokeStyle = '#1a1a1a';
      ctx.fillStyle = '#1a1a1a';
      ctx.lineWidth = 1.2;
      ctx.font = '20px serif';
      layout.rows.forEach((row) => {
        ctx.save();
        ctx.translate(0, laneY0 + LABEL_HEIGHT + row.y0);
        drawPrimitives(ctx, row.primitives, {});
        ctx.restore();
      });
      layout.hitboxes.forEach((h) => hitboxes.push({ ...h, y: h.y + laneY0 + LABEL_HEIGHT, partIndex: pIndex }));
    });
    if (selected !== null) {
      const box = hitboxes.find((h) => h.noteIndex === selected && h.partIndex === activePartIndex);
      if (box) {
        ctx.strokeStyle = '#5b8dee';
        ctx.lineWidth = 2;
        ctx.strokeRect(box.x, box.y, box.w, box.h);
      }
    }
  }

  canvas.addEventListener('click', (ev) => {
    if (!song) return;
    const rect = canvas.getBoundingClientRect();
    // hitboxes are in drawing pixels; the canvas may be shown at another size
    const x = (ev.clientX - rect.left) * (canvas.width / (rect.width || canvas.width));
    const y = (ev.clientY - rect.top) * (canvas.height / (rect.height || canvas.height));
    const box = hitTest(hitboxes, x, y, 6);
    if (box) {
      activePartIndex = typeof box.partIndex === 'number' ? box.partIndex : activePartIndex;
      selected = box.noteIndex;
      render();
    }
  });

  canvas.addEventListener('keydown', (ev) => {
    if (!song || canvas.disabled) return;
    if (ev.ctrlKey && (ev.key === 'z' || ev.key === 'Z')) { ev.preventDefault(); undoBtn.click(); return; }
    if (ev.ctrlKey && (ev.key === 'y' || ev.key === 'Y')) { ev.preventDefault(); redoBtn.click(); return; }
    const notes = song.parts[activePartIndex].notes;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      ev.preventDefault();
      if (!notes.length) return;
      if (selected === null) { selected = 0; }
      else { selected = Math.max(0, Math.min(notes.length - 1, selected + (ev.key === 'ArrowRight' ? 1 : -1))); }
      render();
      return;
    }
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (selected === null) return;
      const note = notes[selected];
      const delta = ev.key === 'ArrowDown' ? GRID_TICKS : -GRID_TICKS;
      applyOp((s) => moveNote(s, activePartIndex, selected, Math.max(0, note.start + delta), GRID_TICKS));
      return;
    }
    if (ev.key === '+' || ev.key === '=') {
      ev.preventDefault();
      if (selected === null) return;
      applyOp((s) => repitch(s, activePartIndex, selected, { semitones: 1 }));
      return;
    }
    if (ev.key === '-' || ev.key === '_') {
      ev.preventDefault();
      if (selected === null) return;
      applyOp((s) => repitch(s, activePartIndex, selected, { semitones: -1 }));
      return;
    }
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault();
      if (selected === null) return;
      deleteBtn.click();
      return;
    }
  });

  // ---- playback ----------------------------------------------------------
  // Plays every part together, not just the active one -- "hear more than
  // one note at a time" is the whole point of a polyphonic transcription; a
  // mono song still has exactly one part, so this is unchanged for it.
  function playSong() {
    if (!song || playing) return;
    playing = true;
    const t0 = api.now() + 0.1;
    let totalEndTicks = 0;
    song.parts.forEach((part) => {
      part.notes.forEach((n) => {
        const at = t0 + ticksToSeconds(n.start, song.bpm);
        const dur = Math.max(0.05, ticksToSeconds(n.dur, song.bpm));
        if (n.piece && typeof api.drum === 'function') api.drum(n.piece, at); // a drum note sounds as a drum, not a pitch
        else api.tone(n.midi, at, dur, 0.22);
        totalEndTicks = Math.max(totalEndTicks, n.start + n.dur);
      });
    });
    const totalDur = totalEndTicks ? ticksToSeconds(totalEndTicks, song.bpm) : 0;
    setTimeout(() => { playing = false; }, (totalDur + 0.2) * 1000);
  }

  // ---- save ----------------------------------------------------------
  // `asCopy`: true only for the explicit "Save a copy" button. Otherwise
  // chooseSaveTarget decides, from loadedId, whether this corrects the
  // song already open (update, same id) or creates a new one (add).
  async function saveSong(asCopy) {
    if (!song) return;
    const named = { ...song, title: titleInput.value || song.title };
    const { ok, errors } = validateSong(named);
    if (!ok) {
      api.recordError('editor:save', new Error(errors.join('; ')));
      tell('That song could not be saved: ' + errors[0], 'no');
      return;
    }
    const target = chooseSaveTarget({ loadedId, asCopy: !!asCopy });
    const prevEntry = sanitizeStatusLedger(api.store('song-status').get())[loadedId] || {}; // a copy gets a new id with no entry: inherit the open song's source/audio-kept.
    try {
      if (target.mode === 'update') {
        await getLibrary().update(target.id, named, { now: Date.now() });
        tell('Saved to your songs.', 'ok');
      } else {
        const id = await getLibrary().add(named, { now: Date.now() });
        loadedId = id; // further plain Saves now correct this same entry.
        tell(asCopy ? 'Saved as a new copy in your songs.' : 'Saved to your songs.', 'ok');
      }
      song = named;
      debugSong = song;
      // P3-10: Songs' own Draft/Checked ledger (src/ui/songs/song-status.js,
      // api.store('song-status') -- same store id and read/transform/set
      // shape as src/ui/songs.js's setSongStatus). Edit notes always opens
      // with an empty check list (songHeader() in songs.js passes []; only
      // "Fix it up" from a Learn result ever hands one over), so a save
      // through THIS panel is Checked the moment nothing is left to check,
      // Draft with the remaining count otherwise.
      const remaining = report && Array.isArray(report.needsCheck) ? report.needsCheck.length : 0;
      const statusStore = api.store('song-status');
      const ledger = sanitizeStatusLedger(statusStore.get());
      statusStore.set(remaining === 0 ? markChecked(ledger, loadedId, prevEntry) : markDraft(ledger, loadedId, { needsCheck: remaining, source: prevEntry.source, originalAudioKept: prevEntry.originalAudioKept }));
      markSaved();
      backToSongsBtn.hidden = false;
      practiseBtn.hidden = false;
    } catch (e) {
      api.recordError('editor:save', e);
      tell('That song could not be saved.', 'no');
    }
  }

  // P3-10: brings a stashed working copy back after a panel switch -- same
  // shape loadSong()/checkOpenRequest() leave state in, but never touches
  // the shared library (there is nothing to load by id: the Song itself was
  // stashed whole) and never resets the "Not saved yet" status or hides the
  // Practise/Back to songs buttons, since a restore can follow a save.
  function applyRestoredWorking(restored) {
    song = restored.song;
    debugSong = song;
    loadedId = restored.meta.loadedId;
    report = loadReport(song, restored.meta.needsCheck);
    history = createHistory(song);
    selected = null;
    activePartIndex = 0;
    acknowledged = restored.meta.acknowledged;
    titleInput.value = song.title;
    syncFormFields();
    renderCheckList();
    ackCheckbox.checked = acknowledged;
    recordStatus.textContent = 'Restored your unsaved changes to "' + song.title + '".';
    setControlsEnabled(acknowledged);
    markDirty();
    render();
  }

  return {
    show() {
      const req = api.store(EDITOR_OPEN_REQUEST_STORE_ID).get();
      // Edit notes on the song that was being edited when the learner left gives the unsaved work back; any other song replaces it.
      const stashed = restoreWorking(api.store(EDITOR_WORKING_STORE_ID).get());
      const wanted = req && (req.songId || req.starterId);
      if (wanted && stashed && (stashed.meta.loadedId || stashed.song.id) === wanted) {
        api.store(EDITOR_OPEN_REQUEST_STORE_ID).set(null);
        api.store(EDITOR_WORKING_STORE_ID).set(null);
        applyRestoredWorking(stashed);
      } else if (wanted) {
        api.store(EDITOR_WORKING_STORE_ID).set(null);
        checkOpenRequest();
      } else {
        const restored = restoreWorking(api.store(EDITOR_WORKING_STORE_ID).get());
        api.store(EDITOR_WORKING_STORE_ID).set(null);
        if (restored) applyRestoredWorking(restored);
      }
      render();
      heading.focus();
    },
    hide() {
      // The title box is read only at save time (saveSong builds `named`
      // from it), never synced back onto `song.title` live -- stash the
      // EDITED title here, or a title changed but never saved would be
      // silently lost on restore even though every note edit survives.
      const named = song ? { ...song, title: titleInput.value || song.title } : null;
      api.store(EDITOR_WORKING_STORE_ID).set(
        named ? stashWorking(named, { loadedId, needsCheck: report ? report.needsCheck : [], acknowledged }) : null,
      );
    },
  };
}
