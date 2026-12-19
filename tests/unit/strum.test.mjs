// Strummed-chord judging (src/song/strum.js). Synthetic chroma only:
// deterministic, no files, no Math.random. The spectra follow
// tests/unit/chords.test.mjs's method, with each string sounding on its own
// slightly later onset and decaying, as a strum does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chroma, judgeChord } from '../../src/audio/chords.js';
import { judgeStrummedChord, judgeStrumAttempt, STRUM_TONE_FLOOR, STRUM_SCORE_THRESHOLD } from '../../src/song/strum.js';

const SR = 48000, FFT = 8192;
const VOICINGS = { // open-position guitar shapes, low string to high (midi)
  G: [43, 47, 50, 55, 59, 67], C: [48, 52, 55, 60, 64], D: [50, 57, 62, 66], Em: [40, 47, 52, 55, 59, 64],
  Am: [45, 52, 57, 60, 64], E: [40, 47, 52, 56, 59, 64], A: [45, 52, 57, 61, 64], Dm: [50, 57, 62, 65], F: [41, 48, 53, 57, 60, 65],
};
const PCS = { G: [7, 11, 2], C: [0, 4, 7], D: [2, 6, 9], Em: [4, 7, 11], Am: [9, 0, 4], E: [4, 8, 11], A: [9, 1, 4], Dm: [2, 5, 9], F: [5, 9, 0] };

function spectrum(comps) {
  const n = FFT / 2, hz = SR / FFT, p = new Float64Array(n);
  for (const { freq, power } of comps) { const b = Math.round(freq / hz); if (b >= 0 && b < n) p[b] += power; }
  return Float64Array.from(p, (x) => (x > 0 ? 10 * Math.log10(x) : -160));
}
// tSince: seconds since the strum began. Strings sound 12 ms apart, each
// decaying, upper harmonics faster.
function strummed(midis, tSince, { stagger = 0.012, tau = 1.2 } = {}) {
  const comps = [];
  midis.forEach((m, i) => {
    const t0 = i * stagger;
    if (tSince < t0) return;
    const dt = tSince - t0, f0 = 440 * 2 ** ((m - 69) / 12);
    for (let h = 1; h <= 6; h++) comps.push({ freq: f0 * h, power: (1 / h) * Math.exp(-dt * (1 + 0.5 * (h - 1)) / tau) });
  });
  return chroma(spectrum(comps), SR);
}

// Measured table (this fixture set, frames 0.08-1.5 s after the strum):
//   genuine triads: weakest chord tone >= 0.147, score >= 0.69
//   held-chord floor 0.17 rejects real strums (F at 0.156, G late at 0.152, Em early at 0.157)
//   power chord / chord with no third: the missing third <= 0.047
//   G with a wrong C# added: score 0.49-0.52
// So strums get their own floor (0.10, between 0.047 and 0.147) and score
// threshold (0.60, between 0.52 and 0.69); the held-chord numbers stay.
test('measured: the held-chord floor rejects genuine strums, which is why strums have their own', () => {
  const f = strummed(VOICINGS.F, 0.3);
  assert.equal(judgeChord({ chroma: f, targetPcs: PCS.F }).ok, false);
  assert.equal(judgeStrummedChord({ chroma: f, targetPcs: PCS.F }).ok, true);
  assert.equal(STRUM_TONE_FLOOR, 0.1);
  assert.equal(STRUM_SCORE_THRESHOLD, 0.6);
});

for (const name of Object.keys(VOICINGS)) {
  test(`${name}: a genuine strum passes from 0.08 s to 1.5 s after it starts`, () => {
    for (let t = 0.08; t <= 1.5; t += 0.07) {
      const j = judgeStrummedChord({ chroma: strummed(VOICINGS[name], t), targetPcs: PCS[name] });
      assert.equal(j.ok, true, `${name} at ${t.toFixed(2)}s: score ${j.score.toFixed(3)} missing ${j.missing}`);
    }
  });
}

test('a chord with no third fails (power chord G, C with no E)', () => {
  for (const t of [0.1, 0.3, 0.8]) {
    assert.equal(judgeStrummedChord({ chroma: strummed([43, 50, 55, 62, 67], t), targetPcs: PCS.G }).ok, false);
    assert.equal(judgeStrummedChord({ chroma: strummed([48, 55, 60, 67], t), targetPcs: PCS.C }).ok, false);
  }
});

test('a wrong note added to the chord fails', () => {
  for (const t of [0.1, 0.3, 0.8]) {
    assert.equal(judgeStrummedChord({ chroma: strummed([...VOICINGS.G, 61], t), targetPcs: PCS.G }).ok, false);
  }
});

test('the wrong chord fails (Em when G is asked for)', () => {
  assert.equal(judgeStrummedChord({ chroma: strummed(VOICINGS.Em, 0.3), targetPcs: PCS.G }).ok, false);
});

// ---- a whole attempt -----------------------------------------------------
// Frames every 50 ms from a list of real strums { at, shape }; each strum
// rings until the next one starts.
function framesFor(strums, until) {
  const frames = [];
  for (let t = 0; t <= until; t += 0.05) {
    const cur = strums.filter((s) => s.at <= t).pop();
    frames.push({ t, chroma: cur ? strummed(cur.shape, t - cur.at) : new Array(12).fill(0) });
  }
  return frames;
}
// G C G D, one strum per bar, 4/4 at 120 bpm: bars are 2 s long.
const EVENTS = ['G', 'C', 'G', 'D'].map((s, i) => ({ start: i * 1920, dur: 1920, symbol: s, pcs: PCS[s] }));
const onsetAt = (tick) => tick / 480 * 0.5;

test('timed: the right chords strummed on the beat pass', () => {
  const strums = EVENTS.map((e) => ({ at: onsetAt(e.start) + 0.02, shape: VOICINGS[e.symbol] }));
  const r = judgeStrumAttempt(EVENTS, { frames: framesFor(strums, 8), onsets: strums.map((s) => s.at), timed: true, onsetAt });
  assert.equal(r.hitRate, 1);
  assert.equal(r.judgedCount, 4);
  assert.ok(r.meanErrorMs < 30);
  assert.equal(r.matches.every((m) => m.chordOk && m.onsetOk), true);
});

test('timed: a strum 400 ms late fails that chord on timing, and says late', () => {
  const strums = EVENTS.map((e, i) => ({ at: onsetAt(e.start) + (i === 2 ? 0.4 : 0.02), shape: VOICINGS[e.symbol] }));
  const r = judgeStrumAttempt(EVENTS, { frames: framesFor(strums, 8), onsets: strums.map((s) => s.at), timed: true, onsetAt });
  assert.equal(r.matches[2].ok, false);
  assert.equal(r.matches[2].onsetOk, false);
  assert.ok(r.matches[2].errorMs > 350, 'the late strum is measured, so the feedback can say how late');
  assert.equal(r.hitRate, 0.75);
});

test('timed: no strum at all fails, even if the chord is ringing from before', () => {
  const strums = EVENTS.filter((_, i) => i !== 3).map((e) => ({ at: onsetAt(e.start) + 0.02, shape: VOICINGS[e.symbol] }));
  // bar 4 asks for D but nothing is strummed: G keeps ringing
  const r = judgeStrumAttempt(EVENTS, { frames: framesFor(strums, 8), onsets: strums.map((s) => s.at), timed: true, onsetAt });
  assert.equal(r.matches[3].ok, false);
  assert.equal(r.matches[3].missed, true);
});

test('timed: a chord with a missing third on the beat fails on the chord, not the timing', () => {
  const strums = EVENTS.map((e, i) => ({ at: onsetAt(e.start) + 0.02, shape: i === 1 ? [48, 55, 60, 67] : VOICINGS[e.symbol] }));
  const r = judgeStrumAttempt(EVENTS, { frames: framesFor(strums, 8), onsets: strums.map((s) => s.at), timed: true, onsetAt });
  assert.equal(r.matches[1].onsetOk, true);
  assert.equal(r.matches[1].chordOk, false);
  assert.equal(r.matches[1].ok, false);
});

test('timed: output latency is taken off the strum times before judging', () => {
  const strums = EVENTS.map((e) => ({ at: onsetAt(e.start) + 0.25, shape: VOICINGS[e.symbol] }));
  const late = judgeStrumAttempt(EVENTS, { frames: framesFor(strums, 8), onsets: strums.map((s) => s.at), timed: true, onsetAt });
  const fixed = judgeStrumAttempt(EVENTS, { frames: framesFor(strums, 8), onsets: strums.map((s) => s.at), timed: true, onsetAt, latencyMs: 240 });
  assert.equal(late.hitRate, 0);
  assert.equal(fixed.hitRate, 1);
});

test('untimed: the right shapes in order pass at any speed; the wrong order fails', () => {
  const slow = [{ at: 0, shape: VOICINGS.G }, { at: 3, shape: VOICINGS.C }, { at: 9, shape: VOICINGS.G }, { at: 11, shape: VOICINGS.D }];
  const r = judgeStrumAttempt(EVENTS, { frames: framesFor(slow, 13), onsets: slow.map((s) => s.at), timed: false });
  assert.equal(r.hitRate, 1);
  assert.equal(r.meanErrorMs, null);
  const wrong = [{ at: 0, shape: VOICINGS.G }, { at: 2, shape: VOICINGS.D }, { at: 4, shape: VOICINGS.G }, { at: 6, shape: VOICINGS.C }];
  const w = judgeStrumAttempt(EVENTS, { frames: framesFor(wrong, 8), onsets: wrong.map((s) => s.at), timed: false });
  assert.ok(w.hitRate < 1);
});

test('the result is shaped like judgeAttempt so passesRule and the bar strip read it unchanged', () => {
  const r = judgeStrumAttempt(EVENTS, { frames: [], onsets: [], timed: true, onsetAt });
  for (const k of ['matches', 'judgedCount', 'hitCount', 'hitRate', 'meanErrorMs', 'meanAbsCents', 'durationScore', 'pieceRate', 'extras']) assert.ok(k in r, k);
  assert.equal(r.extras.count, 0);
  assert.equal(r.matches[0].note, EVENTS[0]);
});

// The correction is a message key with values, so Songs shows it in the learner's language.
test('strumCorrection names the first chord that went wrong, as a message key', async () => {
  const { strumCorrection } = await import('../../src/song/strum.js');
  const G = { symbol: 'G' };
  assert.deepEqual(strumCorrection({ hitCount: 2, judgedCount: 4, matches: [{ ok: true }, { ok: false, missed: true, note: G }] }), { key: 'songs.strum.noStrum', params: { chord: 'G', hit: 2, total: 4 } });
  assert.deepEqual(strumCorrection({ matches: [{ ok: false, onsetOk: false, errorMs: 140, note: G }] }), { key: 'songs.strum.late', params: { chord: 'G', ms: 140 } });
  assert.deepEqual(strumCorrection({ matches: [{ ok: false, onsetOk: false, errorMs: -90, note: G }] }), { key: 'songs.strum.early', params: { chord: 'G', ms: 90 } });
  assert.deepEqual(strumCorrection({ matches: [{ ok: false, onsetOk: true, chordOk: false, note: G }] }), { key: 'songs.strum.unclear', params: { chord: 'G' } });
  assert.equal(strumCorrection({ matches: [{ ok: true }] }), null);
});
