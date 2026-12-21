// Play view (plan Part B): the one rule every drum view follows for "which cue
// is now, which is next" (src/song/cue-follow.js) and the guard's comparison of
// a view's stamp with the list. (The in-order helper orderHit and its four tests
// were removed: the in-order picture follows the judge since Part C, and nothing
// in src used it.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCueList } from '../../src/song/cue-list.js';
import { cueAt, cuePieces, cueNames, stampMatches, untimedCues } from '../../src/song/cue-follow.js';
import { guideSpec } from '../../src/core/beat-cues.js';

const song = { ticksPerQuarter: 480, metre: { num: 4, den: 4 } };
// kick+hi-hat together, hi-hat, snare+hi-hat, a rest, then crash
const notes = [
  { start: 0, dur: 240, piece: 'kick' }, { start: 0, dur: 240, piece: 'hihat-closed' },
  { start: 240, dur: 240, piece: 'hihat-closed' },
  { start: 480, dur: 240, piece: 'snare' }, { start: 480, dur: 240, piece: 'hihat-closed' },
  { start: 1440, dur: 480, piece: 'crash' },
];
const tickSec = (tick, origin) => (tick - origin) / 480; // 60 beats a minute
const list = (opts = {}) => buildCueList({ song, step: { notes, originTick: 0, bpm: 60, kind: 'rhythm' }, instrument: { kit: true }, tickSec, timed: true, ...opts });

test('cueAt: before the music the first cue is next; inside a cue it is now and the following one next', () => {
  const { cues } = list();
  assert.deepEqual(cueAt(cues, -0.5), { now: null, next: 0 });
  assert.deepEqual(cueAt(cues, 0), { now: 0, next: 1 });
  assert.deepEqual(cueAt(cues, 0.49), { now: 0, next: 1 });
  assert.deepEqual(cueAt(cues, 0.5), { now: 1, next: 2 });
  assert.deepEqual(cueAt(cues, 1.2), { now: 2, next: 3 });
});

test('cueAt: in a rest only the coming cue shows, as next; after the last cue nothing shows', () => {
  const { cues } = list();
  assert.deepEqual(cueAt(cues, 2), { now: null, next: 3 });
  assert.deepEqual(cueAt(cues, 3.2), { now: 3, next: null });
  assert.deepEqual(cueAt(cues, 4.5), { now: null, next: null });
  assert.deepEqual(cueAt([], 1), { now: null, next: null });
});

test('cueAt: a held note never stays now once the next cue starts', () => {
  const { cues } = buildCueList({ song, step: { notes: [{ start: 0, dur: 960, piece: 'ride' }, { start: 480, dur: 480, piece: 'snare' }], originTick: 0, bpm: 60 }, instrument: { kit: true }, tickSec, timed: true });
  assert.deepEqual(cueAt(cues, 1.2), { now: 1, next: null });
});

test('cuePieces names every drum of a cue once, sorted, so kick and hi-hat together are one answer', () => {
  const { cues } = list();
  assert.deepEqual(cuePieces(cues[0]), ['hihat-closed', 'kick']);
  assert.deepEqual(cuePieces(null), []);
});

test('stampMatches: a view agrees only when it names the cue list\'s drums for now and next', () => {
  const l = list();
  const state = cueAt(l.cues, 0.1);
  assert.equal(stampMatches(l, state, { cue: '0', now: 'hihat-closed kick', next: 'hihat-closed' }), true);
  assert.equal(stampMatches(l, state, { cue: '0', now: 'hihat-closed', next: 'hihat-closed' }), false, 'kick missing');
  assert.equal(stampMatches(l, state, { cue: '0', now: 'hihat-closed kick crash', next: 'hihat-closed' }), false, 'an extra drum');
  assert.equal(stampMatches(l, state, { cue: '1', now: 'hihat-closed kick', next: 'hihat-closed' }), false, 'another cue');
  assert.equal(stampMatches(l, state, { cue: '0', now: 'hihat-closed kick', next: 'snare' }), false, 'wrong next');
  assert.equal(stampMatches(l, state, { cue: '0', now: 'hihat-closed kick', next: '' }, { nextMayBeOff: true }), true, 'a strip may not have the next block on screen yet');
  assert.equal(stampMatches(l, { now: null, next: 3 }, { cue: '', now: '', next: 'crash' }), true);
});

test('untimedCues: an untimed step\'s playback times each cue by its first note, evenly spaced', () => {
  const { cues } = buildCueList({ song, step: { notes, originTick: 0, kind: 'drum-order', bpm: 0 }, instrument: { kit: true } });
  const timed = untimedCues(cues, 0.5);
  assert.deepEqual(timed.map((c) => c.startSec), [0, 1, 1.5, 2.5]);
  assert.deepEqual(cueAt(timed, 0.7), { now: 0, next: 1 });
  assert.deepEqual(timed.map((c) => c.targets), cues.map((c) => c.targets), 'same drums');
});

test('guideSpec takes the step\'s own cue list, so the strip shows that list', () => {
  const l = list();
  const spec = guideSpec({ notes, originTick: 0, song, tickSec, help: true, timed: true, kit: true, cueList: l });
  assert.deepEqual(spec.notes.map((x) => x.sec), [0, 0, 0.5, 1, 1, 3]);
  const broken = { ...l, cues: l.cues.slice(0, 1) };
  assert.equal(guideSpec({ notes, originTick: 0, song, tickSec, help: true, timed: true, kit: true, cueList: broken }).notes.length, 2, 'drawn from the list handed in, not rebuilt');
});

// Guitar family and keyboard (plan Part B): one naming of a cue's targets that
// the fretboard, the keyboard, the chord boxes, the tab and the strip all stamp.
const gtrNotes = [{ start: 0, dur: 480, midi: 64 }, { start: 0, dur: 480, midi: 59 }, { start: 480, dur: 480, midi: 62 }, { start: 960, dur: 480, midi: 30 }];
const gtrArgs = () => ({
  song, step: { notes: gtrNotes, originTick: 0, bpm: 60 }, fitNotes: gtrNotes,
  instrument: { family: 'fretted', tuning: [40, 45, 50, 55, 59, 64] },
  arrangement: { family: 'fretted', capo: 0, tuningMidi: [40, 45, 50, 55, 59, 64], placements: new Map([[0, { string: 5, fret: 0 }], [1, { string: 4, fret: 0 }], [2, { string: 3, fret: 7 }]]) },
  tickSec, timed: true,
});

test('cueNames: a fretted cue is named by string and fret, sorted; a note with no place is left out, as the tab leaves it blank', () => {
  const l = buildCueList({ ...gtrArgs() });
  assert.deepEqual(cueNames(l.cues[0]), ['1:0', '2:0']);
  assert.deepEqual(cueNames(l.cues[1]), ['3:7']);
  assert.deepEqual(cueNames(l.cues[2]), [], 'below the lowest string: no place');
  assert.equal(stampMatches(l, { now: 0, next: 1 }, { cue: '0', now: '1:0 2:0', next: '3:7' }), true);
  assert.equal(stampMatches(l, { now: 0, next: 1 }, { cue: '0', now: '1:0 2:5', next: '3:7' }), false, 'one wrong fret');
});

test('cueNames: a key cue is named by its keys, a chord cue by its chord, a drum cue by its drums', () => {
  const keys = buildCueList({ song, step: { notes: [{ start: 0, dur: 480, midi: 60 }, { start: 0, dur: 480, midi: 64 }], originTick: 0 }, instrument: { family: 'keys' } });
  assert.deepEqual(cueNames(keys.cues[0]), ['60', '64']);
  const chords = buildCueList({ song, step: { strum: true, notes: [{ start: 0, dur: 1920, symbol: 'G', pcs: [7, 11, 2], dir: 'down' }] }, instrument: { family: 'fretted', tuning: [40, 45, 50, 55, 59, 64] } });
  assert.deepEqual(cueNames(chords.cues[0]), ['G']);
  assert.deepEqual(cueNames(list().cues[0]), cuePieces(list().cues[0]));
  assert.deepEqual(cueNames(null), []);
});

test('untimedCues: an untimed chord step times each chord by its own place', () => {
  const chords = buildCueList({ song, step: { strum: true, kind: 'chord-shapes', notes: ['G', 'C', 'D'].map((symbol, i) => ({ start: i * 1920, dur: 1920, symbol, pcs: [], dir: 'down' })) }, instrument: { family: 'fretted', tuning: [40, 45, 50, 55, 59, 64] } });
  assert.deepEqual(untimedCues(chords.cues, 1.2).map((c) => [c.startSec, c.durSec]), [[0, 1.2], [1.2, 1.2], [2.4, 1.2]]);
});

// Fix pass 2, item 17: the guard checks EVERY cue. It used to check a cue only if a screen refresh
// landed in its second half, so a tab that stalled (a long frame gap) could skip a check. Now each
// cue is checked on the first frame after it starts, and a frame that lands past several cues
// checks each of them in turn.
import { cuesToCheck } from '../../src/song/cue-follow.js';

test('cuesToCheck: every cue started since the last one checked, in order, however long the gap', () => {
  const { cues } = list();
  assert.deepEqual(cuesToCheck(cues, -1, -0.2), [], 'nothing before the first cue');
  assert.deepEqual(cuesToCheck(cues, -1, 0), [0], 'the first frame at a cue\'s start');
  assert.deepEqual(cuesToCheck(cues, 0, 0.3), [], 'already checked');
  assert.deepEqual(cuesToCheck(cues, 0, 3.5), [1, 2, 3], 'a stalled tab: every cue it jumped over');
  assert.deepEqual(cuesToCheck(cues, 3, 9), [], 'all done');
});

test('followCues: a long frame gap still checks each cue it jumped over, and a wrong one is caught', async () => {
  const el = (tag) => ({ tag, attrs: {}, children: [], dataset: {}, classList: { toggle() {} }, setAttribute(k, v) { this.attrs[k] = String(v); }, appendChild(c) { this.children.push(c); return c; }, append(...c) { this.children.push(...c); }, querySelectorAll: () => [] });
  globalThis.document ??= { createElementNS: (ns, tag) => el(tag) };
  globalThis.window ??= {};
  const { followCues } = await import('../../src/ui/songs/play-view.js');
  const l = list();
  let frame = null, clock = 0;
  globalThis.requestAnimationFrame = (cb) => { frame = cb; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = null; };
  const run = (bad) => {
    const seen = [], out = { mismatch: null, ended: false };
    // A picture that draws what it is told, except a wrong drum on cue `bad`.
    let shown = null;
    const pic = { show(s) { shown = s; }, stamp() { seen.push(shown.now); const names = (i) => cueNames(i === null ? null : l.cues[i]).join(' '); return { cue: shown.now === null ? '' : String(shown.now), now: shown.now === bad ? 'tom-high' : names(shown.now), next: names(shown.next) }; } };
    clock = -0.5;
    followCues({ list: l, originSec: 0, now: () => clock, latencyMs: 0, picture: () => pic, guide: () => null, onCue() {}, onMismatch: (info) => { out.mismatch = info; }, onEnd: () => { out.ended = true; } });
    for (const t of [-0.5, 0.05, 3.3, 3.6, 9]) { clock = t; if (frame) { const f = frame; frame = null; f(); } }
    return { seen, ...out };
  };
  const good = run(-1);
  assert.equal(good.mismatch, null);
  assert.deepEqual([...new Set(good.seen)], [0, 1, 2, 3], 'each cue checked, the skipped ones too');
  assert.equal(good.ended, true);
  const caught = run(2);
  assert.equal(caught.mismatch && caught.mismatch.cue, 2, 'the wrong drum on a cue inside the gap is caught');
});

// Wait for me holds song time on a cue's start, and the views read it back as
// (try start + start of the cue + latency) - latency - try start. In floating
// point that can land a hair before the cue's start: seen with a try start of
// 7.760702947845805 s, where 0.5 came back as 0.49999999999999911 and the
// picture stayed on the previous cue while the clock waited on this one
// (songs-wait-mode, about one run in fifteen under load).
test('a time a rounding error before a cue\'s start is that cue', () => {
  const cues = [{ startSec: 0, durSec: 0.5, next: 1 }, { startSec: 0.5, durSec: 0.5, next: null }];
  const start = 7.760702947845805, at = (start + 0.5) - start;
  assert.ok(at < 0.5, 'the float really does land early');
  assert.equal(cueAt(cues, at).now, 1);
  assert.equal(cueAt(cues, 0.4999).now, 0, 'a real tenth of a millisecond early is still the cue before');
  assert.deepEqual(cuesToCheck(cues, 0, at), [1], 'the guard checks the cue the views show');
});
