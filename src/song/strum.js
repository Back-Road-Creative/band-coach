// Judging a strum-along try: was the right chord strummed, on the beat?
//
// Pure: no DOM, no AudioContext, no clock reads. The UI (src/ui/songs.js)
// collects chroma frames (src/audio/chords.js chroma(), from the frequency
// analyser) and strum onsets (src/audio/onset.js) during a try, each stamped
// in seconds from the phrase's own zero, and hands them here.
//
// Strum direction is never judged: a microphone hears a down-strum and an
// up-strum as the same burst of sound.

import { judgeChord } from '../audio/chords.js';
import { HIT_MS } from '../core/timing-windows.js';

// Measured on synthetic strummed guitar chords (tests/unit/strum.test.mjs's
// table): a genuine strum's weakest chord tone sat at >= 0.147 and its score
// at >= 0.69, while a chord with no third left that tone at <= 0.047 and a
// chord with one wrong note added scored <= 0.52. The held-chord numbers
// (src/audio/chords.js, 0.17 / 0.5) reject real strums and accept the wrong
// note, so strums use these instead; the held-chord trainer is unchanged.
export const STRUM_TONE_FLOOR = 0.1;
export const STRUM_SCORE_THRESHOLD = 0.6;

// How far from the beat a strum can land and still count (ms).
const STRUM_TOLERANCE_MS = HIT_MS;
// A strum takes a moment to fill in (strings sound one after another); frames
// this soon after the strum are not judged for the chord.
const SETTLE_SEC = 0.06;
// Share of the judged frames that must read as the chord.
const MIN_CHORD_SHARE = 0.5;

export function judgeStrummedChord({ chroma, targetPcs }) {
  return judgeChord({ chroma, targetPcs, toneFloor: STRUM_TONE_FLOOR, scoreThreshold: STRUM_SCORE_THRESHOLD });
}

function chordHeldBetween(frames, pcs, from, to) {
  const inside = frames.filter((f) => f.t >= from && f.t <= to && f.chroma);
  if (!inside.length) return false;
  const ok = inside.filter((f) => judgeStrummedChord({ chroma: f.chroma, targetPcs: pcs }).ok).length;
  return ok >= 1 && ok / inside.length >= MIN_CHORD_SHARE;
}

function emptyMatch(note) {
  return { note, played: null, ok: false, missed: true, onsetOk: false, chordOk: false, errorMs: null, durRatio: null, cents: null, velocityError: null, pieceOk: null, pitchOk: false };
}

// events: the step's strum events ({ start, dur, symbol, pcs } in ticks).
// frames: [{ t, chroma }]; onsets: [t] -- seconds from the phrase's zero.
// timed: false judges the chords in order at any speed (the "shapes" step).
// onsetAt(tick) -> seconds, the same phrase clock playback and capture use.
// Returns the same shape judgeAttempt (src/ui/songs/practice.js) returns, so
// passesRule, the bar strip and mastery credit read it unchanged.
export function judgeStrumAttempt(events, { frames = [], onsets = [], timed = true, onsetAt, latencyMs = 0, toleranceMs = STRUM_TOLERANCE_MS } = {}) {
  const shift = (latencyMs || 0) / 1000;
  const strums = onsets.map((t) => t - shift).sort((a, b) => a - b);
  const heard = frames.map((f) => ({ t: f.t - shift, chroma: f.chroma })).sort((a, b) => a.t - b.t);
  const tol = toleranceMs / 1000;
  const matches = [];
  if (timed) {
    const used = new Set();
    for (const note of events) {
      const at = onsetAt(note.start), end = onsetAt(note.start + note.dur);
      // nearest unused strum to the beat, anywhere before the window closes
      let best = -1, bestErr = Infinity;
      strums.forEach((s, i) => {
        if (used.has(i) || s < at - tol || s >= end) return;
        const err = Math.abs(s - at);
        if (err < bestErr) { bestErr = err; best = i; }
      });
      if (best < 0) { matches.push(emptyMatch(note)); continue; }
      const s = strums[best];
      const onsetOk = Math.abs(s - at) <= tol;
      if (onsetOk) used.add(best);
      const chordOk = chordHeldBetween(heard, note.pcs, Math.max(s, at) + SETTLE_SEC, end);
      const ok = onsetOk && chordOk;
      matches.push({ note, played: { atSec: s }, ok, missed: false, onsetOk, chordOk, errorMs: (s - at) * 1000, durRatio: null, cents: null, velocityError: null, pieceOk: null, pitchOk: chordOk });
    }
  } else {
    // In order, any speed: the chord has to ring for two frames in a row,
    // after the previous chord was found.
    let from = -Infinity;
    for (const note of events) {
      let foundAt = null;
      for (let i = 0; i + 1 < heard.length; i++) {
        if (heard[i].t < from) continue;
        if (judgeStrummedChord({ chroma: heard[i].chroma, targetPcs: note.pcs }).ok && judgeStrummedChord({ chroma: heard[i + 1].chroma, targetPcs: note.pcs }).ok) { foundAt = heard[i].t; break; }
      }
      if (foundAt === null) { matches.push(emptyMatch(note)); continue; }
      matches.push({ note, played: { atSec: foundAt }, ok: true, missed: false, onsetOk: true, chordOk: true, errorMs: null, durRatio: null, cents: null, velocityError: null, pieceOk: null, pitchOk: true });
      from = foundAt + 0.1;
    }
  }
  const hits = matches.filter((m) => m.ok);
  const errs = hits.map((m) => m.errorMs).filter((e) => e !== null).map(Math.abs);
  return {
    matches,
    judgedCount: events.length,
    hitCount: hits.length,
    hitRate: events.length ? hits.length / events.length : 0,
    meanErrorMs: errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : null,
    meanAbsCents: null,
    meanCents: null,
    durationScore: null,
    dynamicsScore: null,
    pieceRate: null,
    // Extra strums between the written ones never count against a try.
    extras: { count: 0, list: [] },
  };
}

// Feedback for a failed strum try: the first chord that went wrong and how, as a message key and
// its values (src/core/i18n.js songs.strum.*), so Songs says it in the learner's language. Never
// mentions direction.
export function strumCorrection(result) {
  const miss = (result.matches || []).find((m) => !m.ok);
  if (!miss) return null;
  const chord = miss.note && miss.note.symbol ? miss.note.symbol : '?';
  if (miss.missed) return { key: 'songs.strum.noStrum', params: { chord, hit: result.hitCount, total: result.judgedCount } };
  if (!miss.onsetOk && miss.errorMs != null) return { key: miss.errorMs > 0 ? 'songs.strum.late' : 'songs.strum.early', params: { chord, ms: Math.round(Math.abs(miss.errorMs)) } };
  if (!miss.chordOk) return { key: 'songs.strum.unclear', params: { chord } };
  return { key: 'songs.strum.again', params: {} };
}
