// Part A detect tests: for every starter song, groove, chord chart and the
// imported drum fixtures, on drum kit, guitar, bass, ukulele and keyboard, the
// tab, the kit staff, the beat guide and the strum view say exactly what the cue
// list says, and playing exactly the cues, at their times, scores 100% (the
// round trip); playing a wrong drum or note does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCueList, isTimedStep } from '../../src/song/cue-list.js';
import { guideSpec } from '../../src/core/beat-cues.js';
import { tabView, kitView } from '../../src/ui/songs/step-view.js';
import { strumView, chordShapeText } from '../../src/ui/songs/strum-view.js';
import { judgeAttempt, phraseSec } from '../../src/ui/songs/practice.js';
import { buildLessonPlan } from '../../src/song/lesson.js';
import { buildChordLessonPlan } from '../../src/song/chord-lesson.js';
import { arrangeFor } from '../../src/song/arrange/index.js';
import { createSongClock } from '../../src/song/clock.js';
import { barsOf } from '../../src/song/model.js';
import { layoutPercussionMeasure } from '../../src/notation/percussion.js';
import { starterSongs, starterGrooves, starterChordCharts, starterFolkTunes } from '../../src/song/starter/index.js';
import { importGp5 } from '../../src/song/import-gp5.js';
import { importGp7 } from '../../src/song/import-gp7.js';
import { importMidi } from '../../src/song/import-midi.js';
import { PIECES } from '../../src/instruments/drum-kit.js';
import { byId } from '../../src/instruments/index.js';

const bytes = (rel) => new Uint8Array(readFileSync(new URL(rel, import.meta.url)));
const songOf = (r) => r.song || r;
const drumFixtures = [
  songOf(importGp5(bytes('../fixtures/gp5/percussion-all.gp5'), { fileName: 'percussion-all.gp5' })),
  songOf(importGp7(bytes('../fixtures/gp7/drum-tabs.gp'), { fileName: 'drum-tabs.gp' })),
  songOf(importMidi(bytes('../fixtures/midi/beat.mid'), { fileName: 'beat.mid' })),
].filter((s) => s.parts.some((p) => p.role === 'percussion'));

// What Songs builds for a lesson (src/ui/songs.js startPractice), and the clock it judges on.
function lessonsFor(song, instrument, { strum = false, setup = {} } = {}) {
  const partId = (song.parts.find((p) => p.role === 'percussion') || song.parts[0]).id;
  const plan = strum ? buildChordLessonPlan(song, instrument) : buildLessonPlan(song, partId, instrument);
  const arrangement = arrangeFor(plan.fit.notes, instrument, setup, { songKey: song.key });
  const clock = createSongClock(song);
  return plan.steps.filter((s) => s.notes.length).map((step) => {
    const tickSec = (tick, origin) => phraseSec(tick, origin, step.bpm, song.ticksPerQuarter, clock);
    const cues = (opts = {}) => buildCueList({ song, step, instrument, arrangement, fitNotes: plan.fit.notes, tickSec, ...opts });
    return { song, step, plan, arrangement, clock, tickSec, cues };
  });
}
const flat = (cues) => cues.flatMap((c) => c.targets.map((t) => ({ c, t }))).sort((a, b) => a.t.n - b.t.n);

// guideSpec as it was before Part A, kept here to prove the thin view over the cue list draws the same strip.
const OLD_ROWS = ['crash', 'ride', 'hihat-open', 'hihat-closed', 'hihat-pedal', 'tom-high', 'tom-mid', 'snare', 'tom-floor', 'kick'];
function oldGuideSpec({ notes, originTick, song, tickSec, help, timed, kit, rhythmOnly }) {
  const perBar = song.metre.num;
  if (!help || !timed || !notes.length) return { perBar, runway: false, phraseBeats: [], notes: [], rows: [] };
  const beatTicks = song.ticksPerQuarter * (4 / song.metre.den);
  const lastTick = Math.max(...notes.map((n) => n.start + n.dur));
  const phraseBeats = [];
  for (let tick = originTick; tick < lastTick; tick += beatTicks) phraseBeats.push(tickSec(tick, originTick));
  let rows, rowOf;
  if (kit) { rows = OLD_ROWS.filter((p) => notes.some((n) => n.piece === p)); rowOf = (n) => rows.indexOf(n.piece); }
  else if (rhythmOnly) { rows = [null]; rowOf = () => 0; }
  else { const pitches = [...new Set(notes.map((n) => n.midi))].sort((a, b) => b - a); rows = pitches.map(() => null); rowOf = (n) => pitches.indexOf(n.midi); }
  return { perBar, runway: true, phraseBeats, rows, notes: notes.map((n) => { const sec = tickSec(n.start, originTick); return { sec, dur: tickSec(n.start + n.dur, originTick) - sec, row: rowOf(n), piece: n.piece }; }) };
}

// kitView's bars as they were drawn before Part A (straight from step.notes).
function oldKitRows(song, step) {
  const b = barsOf(song), [from, rawTo] = step.bars, to = Math.min(rawTo, b.length - 2, from + 15);
  const rows = [];
  for (let bar = from; bar <= to; bar++) {
    let metre = song.metre;
    for (const c of song.metreChanges || []) if (c.tick <= b[bar]) metre = { num: c.num, den: c.den };
    const hits = step.notes.filter((n) => n.piece && n.start >= b[bar] && n.start < b[bar + 1]).sort((x, y) => x.start - y.start).map((n) => ({ piece: n.piece, start: (n.start - b[bar]) / song.ticksPerQuarter }));
    rows.push({ primitives: layoutPercussionMeasure({ hits, time: [metre.num, metre.den], width: 340 }).primitives, y0: (bar - from) * 100 });
  }
  return rows;
}

function judge(L, events) {
  const { step, song, plan } = L;
  return judgeAttempt(step.notes, events, {
    bpm: step.bpm || song.bpm, ticksPerQuarter: song.ticksPerQuarter, policy: plan.instrument ? plan.instrument.octavePolicy : 'exact',
    timed: isTimedStep(step), originTick: step.originTick, onsetsOnly: step.kind === 'rhythm', clock: step.bpm > 0 ? L.clock : undefined, percussion: !!L.kit,
  });
}
// The learner plays exactly what each cue shows, at the cue's time (untimed steps: in order, half a second apart).
function playCues(cues, pick) {
  return cues.flatMap((c, i) => c.targets.map((t, k) => ({ ...pick(t, c.accepts[k]), atSec: c.startSec != null ? c.startSec : i * 0.5, source: 'midi' })));
}

function checkDrums(song) {
  for (const L of lessonsFor(song, byId['drum-kit'])) {
    L.kit = true;
    const { step, cues } = L, list = cues(), at = `${song.id || song.title} ${step.kind} bars ${step.bars}`;
    // kit staff: drawn from the cue list, identical to the old drawing
    if (step.bars) assert.deepEqual(kitView(song, step).rows, oldKitRows(song, step), at);
    // beat guide: same strip as before, one named row per drum the cues name
    const timed = isTimedStep(step) && step.bpm > 0;
    const args = { notes: step.notes, originTick: step.originTick, song, tickSec: L.tickSec, help: true, timed, kit: true, rhythmOnly: step.kind === 'rhythm' };
    const spec = guideSpec(args);
    assert.deepEqual(spec, oldGuideSpec(args), at);
    flat(list.cues).forEach(({ c, t }, j) => {
      if (!spec.runway) return;
      assert.equal(spec.rows[spec.notes[j].row] ?? null, t.piece, at);
      assert.equal(spec.notes[j].sec, c.startSec, at);
    });
    // round trip: the shown drums at the shown times score 100%
    const right = judge(L, playCues(list.cues, (t) => ({ piece: t.piece })));
    assert.equal(right.hitRate, 1, at);
    assert.equal(right.extras.count, 0, at);
    if (list.cues.every((c) => c.checkable)) assert.equal(right.pieceRate, 1, at);
    if (timed) assert.ok(right.meanErrorMs < 1e-6, at + ' timing');
    // a wrong drum on the first cue is not 100%
    const first = list.cues.find((c) => c.checkable);
    if (first) {
      const wrong = PIECES.map((p) => p.id).find((id) => !first.accepts[0].includes(id));
      const r = judge(L, playCues(list.cues, (t) => ({ piece: t === first.targets[0] ? wrong : t.piece })));
      assert.ok(r.hitRate < 1 || r.pieceRate < 1, at + ' wrong drum');
    }
  }
}

function checkPitched(song, instrument, setup) {
  for (const L of lessonsFor(song, instrument, { setup })) {
    L.plan.instrument = instrument;
    const { step, cues, arrangement } = L, list = cues(), at = `${song.id} on ${instrument.id} ${step.kind} bars ${step.bars}`;
    const targets = flat(list.cues).map((x) => x.t);
    assert.deepEqual(targets.map((t) => t.n), step.notes.map((_, i) => i), at + ': one target per note');
    if (arrangement.family === 'fretted') {
      const view = tabView(step, arrangement, instrument, L.plan.fit.notes);
      const shown = view.rows.flatMap((r) => r.primitives.filter((p) => p.type === 'fretNumber'));
      const placed = targets.filter((t) => t.fret != null);
      assert.deepEqual(shown.map((p) => [p.string, p.fret]), placed.map((t) => [t.string, t.fret]), at + ': tab numbers');
      assert.deepEqual([...view.label.matchAll(/string (\d+) fret (\d+)/g)].map((m) => [+m[1], +m[2]]), placed.map((t) => [t.string, t.fret]), at + ': tab words');
      assert.equal(view.blankCount, targets.length - placed.length);
      const tuning = arrangement.tuningMidi;
      for (const t of placed) {
        assert.equal(tuning[t.stringIndex] + arrangement.capo + t.fret, t.midi, at + ': the shown fret sounds the note');
        assert.equal(t.open, t.fret === 0);
      }
    }
    const timed = isTimedStep(step) && step.bpm > 0;
    const args = { notes: step.notes, originTick: step.originTick, song, tickSec: L.tickSec, help: true, timed, kit: false, rhythmOnly: step.kind === 'rhythm' };
    assert.deepEqual(guideSpec(args), oldGuideSpec(args), at + ': beat guide unchanged');
    const right = judge(L, playCues(list.cues, (t, acc) => ({ midi: acc[0].midi })));
    assert.equal(right.hitRate, 1, at);
    if (timed) assert.ok(right.meanErrorMs < 1e-6, at + ' timing');
    if (step.kind !== 'rhythm') {
      const r = judge(L, playCues(list.cues, (t) => ({ midi: t === targets[0] ? 20 : t.midi })));
      assert.ok(r.hitRate < 1, at + ' wrong note');
    }
  }
}

test('drum kit: every groove and imported drum chart agrees with its cue list, and round-trips', () => {
  assert.ok(drumFixtures.length >= 2, 'the GP and MIDI drum fixtures load as drum parts');
  for (const song of [...starterGrooves, ...drumFixtures]) checkDrums(song);
});

for (const id of ['gtr', 'bass', 'uke', 'kbd']) {
  test(`${id}: every starter song agrees with its cue list, and round-trips`, () => {
    for (const song of [...starterSongs, ...starterFolkTunes]) checkPitched(song, byId[id], {});
  });
}

test('chord charts: the strum view shows the cue list\'s shapes, in order, on guitar, ukulele and keyboard', () => {
  for (const id of ['gtr', 'uke', 'kbd']) {
    for (const song of starterChordCharts) {
      for (const L of lessonsFor(song, byId[id], { strum: true })) {
        const list = L.cues(), view = strumView(L.step, byId[id]);
        assert.deepEqual(view.cells.map((c) => c.symbol), list.cues.map((c) => c.symbol));
        for (const c of list.cues) {
          const text = c.targets.map((s) => (s.pc !== undefined ? null : s.muted ? 'x' : String(s.fret)));
          if (!text.includes(null)) assert.equal(chordShapeText(c.symbol, byId[id]).text, text.join(' '), id + ' ' + c.symbol);
          for (const s of c.targets) if (s.stringIndex !== undefined) assert.equal(s.open, s.fret === 0);
        }
        assert.deepEqual(view.shapes.map((s) => s.symbol), [...new Set(list.cues.map((c) => c.symbol))]);
      }
    }
  }
});

test('accepts is exactly what the judge marks right, for every drum, on MIDI, a shared hi-hat note and a microphone', () => {
  const step = (piece) => [{ start: 0, dur: 480, piece }];
  const opts = { bpm: 60, ticksPerQuarter: 480, percussion: true };
  for (const input of ['midi', 'shared', 'mic']) {
    for (const d of PIECES) {
      const { cues } = buildCueList({ step: { notes: step(d.id) }, instrument: byId['drum-kit'], input: input === 'shared' ? 'midi' : input, sharedHat: input === 'shared' });
      const acc = cues[0].accepts[0];
      const reports = input === 'mic' ? ['kick', 'snare', 'hihat', null] : PIECES.map((p) => p.id);
      for (const piece of reports) {
        const ev = { piece, atSec: 0, source: input === 'mic' ? 'mic' : 'midi' };
        if (input === 'shared') { const partner = { 'hihat-closed': 'hihat-open', 'hihat-open': 'hihat-closed' }[piece]; if (partner) ev.alt = partner; }
        const m = judgeAttempt(step(d.id), [ev], opts).matches[0];
        assert.equal(m.pieceOk !== false, acc.includes(piece), `${input}: ${piece} for ${d.id}`);
      }
      assert.equal(cues[0].checkable, input !== 'mic' || ['kick', 'snare', 'hihat-closed', 'hihat-open', 'hihat-pedal'].includes(d.id));
    }
  }
});

test('accepts for a fretted note: the exact pitch from a pickup, any place giving it from a microphone', () => {
  const notes = [{ start: 0, dur: 480, midi: 64 }];
  const arrangement = arrangeFor(notes, byId.gtr, {});
  const mic = buildCueList({ step: { notes }, instrument: byId.gtr, arrangement, fitNotes: notes, input: 'mic' }).cues[0];
  assert.ok(mic.accepts[0].length > 1, 'E4 can be played in several places');
  for (const a of mic.accepts[0]) assert.equal(byId.gtr.tuning[a.stringIndex] + a.fret, 64);
  assert.ok(mic.accepts[0].some((a) => a.stringIndex === mic.targets[0].stringIndex && a.fret === mic.targets[0].fret), 'the shown place is one of them');
  const midi = buildCueList({ step: { notes }, instrument: byId.gtr, arrangement, fitNotes: notes, input: 'midi' }).cues[0];
  assert.deepEqual(midi.accepts[0], [{ midi: 64 }]);
  for (const heard of [62, 63, 64, 65, 76]) {
    const ok = judgeAttempt(notes, [{ midi: heard, atSec: 0 }], { bpm: 60, policy: 'exact' }).hitRate === 1;
    assert.equal(ok, mic.accepts[0].some((a) => a.midi === heard), String(heard));
  }
});
