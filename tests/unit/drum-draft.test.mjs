// Draft drum chart from an isolated drum recording (src/song/drum-draft.js, plan Gap 1 item 5).
// Synthetic drum tracks (tests/helpers/drum-hits.mjs) with hits at known times on a known beat
// grid: the draft must put each hit on the right bar and beat, quantize small nudges, list what
// it is unsure of, refuse silence and a missing beat, and come out as a Song the importers'
// own checks accept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftDrumChart, draftCheckList } from '../../src/song/drum-draft.js';
import { validateSong, normalizeSong } from '../../src/song/model.js';
import { finishImport } from '../../src/song/import-common.js';
import { en, es } from '../../src/core/i18n.js';
import { SR, drumTrack, kick, snare, hihat, tom } from '../helpers/drum-hits.mjs';

const BEAT = 0.6; // 100 beats a minute
const LEAD = 0.5;
const beatsAt = (n, lead = LEAD, step = BEAT) => Array.from({ length: n }, (_, i) => lead + i * step);
const everyFourth = (beats) => beats.filter((_, i) => i % 4 === 0);
const PIECE = { kick: 'kick', snare: 'snare', hihat: 'hihat-closed' };
const MAKE = { kick, snare, hihat };

// One rock bar with no two drums together: kick 1, hat 1&, snare 2, hat 2&, kick 3, hat 3&,
// snare 4, hat 4& -- as [beat offset within the bar, drum].
const BAR = [[0, 'kick'], [0.5, 'hihat'], [1, 'snare'], [1.5, 'hihat'], [2, 'kick'], [2.5, 'hihat'], [3, 'snare'], [3.5, 'hihat']];

function rock(bars, beats) {
  const hits = [], expected = [];
  for (let b = 0; b < bars; b++) {
    for (const [off, kind] of BAR) {
      const pos = b * 4 + off, i = Math.floor(pos), t = beats[i] + (pos - i) * (beats[i + 1] - beats[i]);
      hits.push({ t, make: MAKE[kind], gain: 0.5 });
      expected.push({ start: Math.round(pos * 480), piece: PIECE[kind] });
    }
  }
  return { hits, expected };
}

const notesOf = (song) => song.parts[0].notes.map((n) => ({ start: n.start, piece: n.piece }));

test('a four-bar rock beat drafts every hit on its bar and beat, with nothing unsure', () => {
  const beats = beatsAt(17);
  const { hits, expected } = rock(4, beats);
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Rock test' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(notesOf(r.song), expected);
  assert.deepEqual(r.unsure, []);
  assert.deepEqual(r.song.metre, { num: 4, den: 4 });
  assert.ok(Math.abs(r.song.bpm - 100) < 0.5, 'tempo ' + r.song.bpm);
  assert.equal(r.song.title, 'Rock test');
  assert.ok(Math.abs(r.bar1Sec - LEAD) < 1e-9, 'bar 1 starts on the first downbeat');
  const part = r.song.parts[0];
  assert.equal(part.role, 'percussion');
  assert.equal(part.unmapped, 0);
  assert.ok(part.notes.every((n) => n.dur === 120 && typeof n.confidence === 'number' && n.confidence >= 0.4));
});

test('the draft passes the same checks an imported drum song passes, and survives the library unchanged', () => {
  const beats = beatsAt(9);
  const { hits } = rock(2, beats);
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Shape test' });
  assert.equal(r.ok, true);
  assert.deepEqual(validateSong(r.song), { ok: true, errors: [] });
  assert.doesNotThrow(() => finishImport(r.song, []));
  assert.deepEqual(normalizeSong(r.song), r.song);
});

test('a hit nudged 15 ms off the grid is quantized; one halfway between two sixteenths is listed as unsure', () => {
  const beats = beatsAt(9);
  const hits = [
    { t: beats[0], make: kick }, { t: beats[1] + 0.015, make: snare }, // snare 15 ms late on beat 2
    { t: beats[2] + 0.25 * BEAT, make: hihat }, // hat on the "e" of beat 3 (a sixteenth)
    { t: beats[4], make: kick }, { t: beats[5] + 0.125 * BEAT, make: hihat }, // hat a thirty-second after bar 2 beat 2
    { t: beats[6], make: kick }, { t: beats[7], make: snare },
  ];
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Nudge' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const starts = notesOf(r.song);
  assert.ok(starts.some((n) => n.start === 480 && n.piece === 'snare'), 'late snare lands on beat 2');
  assert.ok(starts.some((n) => n.start === 2 * 480 + 120 && n.piece === 'hihat-closed'), 'hat lands on the sixteenth after beat 3');
  assert.equal(r.unsure.length, 1, JSON.stringify(r.unsure));
  const u = r.unsure[0];
  assert.equal(u.reasonKey, 'songs.drumDraft.unsure.between');
  assert.equal(u.bar, 2);
  assert.equal(u.beat, 2);
  assert.ok(Math.abs(u.timeSec - (beats[5] + 0.125 * BEAT)) < 0.005, 'time ' + u.timeSec);
  assert.deepEqual(u.params, { bar: 2, beat: 2 });
  const note = r.song.parts[0].notes.find((n) => n.start === u.tick);
  assert.ok(note && note.confidence < 0.4, 'the unsure note is low confidence on the review screen too');
});

test('a drum the classifier cannot name is left out of the chart and listed; a doubtful one stays in, listed', () => {
  const beats = beatsAt(9);
  const k = kick(), tn = tom(), doubtful = new Float32Array(k.length);
  for (let i = 0; i < k.length; i++) doubtful[i] = k[i] + 1.1 * tn[i]; // measured: kick at confidence 0.535
  const hits = [
    { t: beats[0], make: kick }, { t: beats[1], make: snare }, { t: beats[2], make: kick }, { t: beats[3], make: snare },
    { t: beats[4], make: tom }, // bar 2 beat 1: a tom
    { t: beats[5], make: snare }, { t: beats[6], make: doubtful }, { t: beats[7], make: snare },
  ];
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Unsure' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const byKey = Object.fromEntries(r.unsure.map((u) => [u.reasonKey, u]));
  assert.equal(r.unsure.length, 2, JSON.stringify(r.unsure));
  assert.deepEqual([byKey['songs.drumDraft.unsure.unknownDrum'].bar, byKey['songs.drumDraft.unsure.unknownDrum'].beat], [2, 1]);
  assert.deepEqual([byKey['songs.drumDraft.unsure.lowConfidence'].bar, byKey['songs.drumDraft.unsure.lowConfidence'].beat], [2, 3]);
  const notes = r.song.parts[0].notes;
  assert.ok(!notes.some((n) => n.start === 4 * 480), 'nothing is guessed for the tom');
  const kept = notes.find((n) => n.start === 6 * 480);
  assert.equal(kept.piece, 'kick');
  assert.ok(kept.confidence < 0.4);
  assert.deepEqual(r.unsure.map((u) => u.timeSec), r.unsure.map((u) => u.timeSec).slice().sort((a, b) => a - b), 'listed in time order');
});

test('hits before the first downbeat open the chart with a pickup bar instead of being lost', () => {
  const beats = beatsAt(11);
  const downbeats = [beats[2], beats[6], beats[10]];
  const hits = [{ t: beats[0], make: kick }, { t: beats[1], make: snare }, { t: beats[2], make: kick }, { t: beats[3], make: snare }, { t: beats[4], make: kick }, { t: beats[5], make: snare }];
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats, title: 'Pickup' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(notesOf(r.song).map((n) => n.start), [2, 3, 4, 5, 6, 7].map((b) => b * 480));
  assert.ok(Math.abs(r.bar1Sec - (beats[2] - 4 * BEAT)) < 1e-6, 'bar 1 starts one bar before the first downbeat');
  assert.deepEqual(r.unsure, []);
});

test('a band that speeds up: every hit still lands on its own beat', () => {
  const beats = [LEAD];
  for (let i = 1; i < 13; i++) beats.push(beats[i - 1] + 0.66 - i * 0.012); // 0.648 s down to 0.504 s a beat
  const hits = beats.slice(0, 12).map((t, i) => ({ t, make: i % 2 ? snare : kick }));
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Faster' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(notesOf(r.song).map((n) => n.start), beats.slice(0, 12).map((_, i) => i * 480));
  assert.ok(r.song.tempoMap && r.song.tempoMap.length > 0, 'the tempo follows the band');
  assert.deepEqual(r.unsure, []);
});

test('a hit past the end of the beat track is placed on a continued grid and listed as unsure', () => {
  const beats = beatsAt(8);
  const hits = beats.map((t, i) => ({ t, make: i % 2 ? snare : kick }));
  hits.push({ t: beats[7] + 3 * BEAT, make: kick }); // three beats after the last beat found
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Tail' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.unsure.length, 1, JSON.stringify(r.unsure));
  assert.equal(r.unsure[0].reasonKey, 'songs.drumDraft.unsure.noBeat');
  assert.deepEqual([r.unsure[0].bar, r.unsure[0].beat], [3, 3]);
  assert.ok(r.song.parts[0].notes.some((n) => n.start === 10 * 480 && n.confidence < 0.4));
});

test('silence, or too few hits, is refused with a reason', () => {
  const beats = beatsAt(9);
  const silent = draftDrumChart({ samples: new Float32Array(SR * 6), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Silent' });
  assert.deepEqual(silent, { ok: false, reasonKey: 'songs.drumDraft.tooFewHits', params: { found: 0 } });
  const three = drumTrack([{ t: beats[0], make: kick }, { t: beats[1], make: snare }, { t: beats[2], make: kick }]);
  const r = draftDrumChart({ samples: three, sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Three' });
  assert.deepEqual(r, { ok: false, reasonKey: 'songs.drumDraft.tooFewHits', params: { found: 3 } });
  // only unnameable drums: nothing to chart
  const toms = drumTrack(beats.slice(0, 6).map((t) => ({ t, make: tom })));
  assert.deepEqual(draftDrumChart({ samples: toms, sampleRate: SR, beats, downbeats: [], title: 'Toms' }), { ok: false, reasonKey: 'songs.drumDraft.tooFewHits', params: { found: 0 } });
});

test('no beat (or too few beats) is refused with the backing track\'s own reason', () => {
  const { hits } = rock(2, beatsAt(9));
  const samples = drumTrack(hits);
  for (const beats of [[], [0.5, 1.1, 1.7], undefined, [NaN, NaN, NaN, NaN]]) {
    assert.deepEqual(draftDrumChart({ samples, sampleRate: SR, beats, downbeats: [], title: 'No beat' }), { ok: false, reasonKey: 'songs.backing.noBeat', params: {} });
  }
});

test('without downbeats, bar 1 starts on the first beat in 4/4', () => {
  const beats = beatsAt(9);
  const { hits, expected } = rock(2, beats);
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, title: 'No downbeats' });
  assert.equal(r.ok, true);
  assert.deepEqual(notesOf(r.song), expected);
  assert.deepEqual(r.song.metre, { num: 4, den: 4 });
});

test('3/4: downbeats every third beat make three-beat bars', () => {
  const beats = beatsAt(10);
  const hits = beats.slice(0, 9).map((t, i) => ({ t, make: i % 3 === 0 ? kick : snare }));
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: beats.filter((_, i) => i % 3 === 0), title: 'Waltz' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.song.metre, { num: 3, den: 4 });
  assert.deepEqual(notesOf(r.song).filter((n) => n.piece === 'kick').map((n) => n.start), [0, 1440, 2880]);
});

test('a missing title falls back to a plain name; bad audio arguments throw', () => {
  const beats = beatsAt(9);
  const { hits } = rock(2, beats);
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats });
  assert.equal(r.ok, true);
  assert.equal(r.song.title, 'Drum part');
  assert.ok(r.song.id.length > 0);
  assert.throws(() => draftDrumChart({ samples: [0, 0, 0], sampleRate: SR, beats }), TypeError);
  assert.throws(() => draftDrumChart({ samples: new Float32Array(10), sampleRate: 0, beats }), TypeError);
});

test('an eighth-note grid: hits a sixteenth apart that round to one slot become one note per drum', () => {
  const beats = beatsAt(9);
  const hits = [
    { t: beats[0], make: hihat }, { t: beats[0] + 0.2 * BEAT, make: hihat }, // two hats, one eighth slot: one note
    { t: beats[1], make: snare }, { t: beats[1] + 0.2 * BEAT, make: hihat }, // snare and hat share beat 2
    { t: beats[2], make: kick }, { t: beats[3], make: snare }, { t: beats[4], make: kick },
  ];
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: null, title: 'Eighths', subdivision: 2 });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(notesOf(r.song), [
    { start: 0, piece: 'hihat-closed' }, { start: 480, piece: 'hihat-closed' }, { start: 480, piece: 'snare' },
    { start: 960, piece: 'kick' }, { start: 1440, piece: 'snare' }, { start: 1920, piece: 'kick' },
  ]);
  assert.ok(r.song.parts[0].notes.every((n) => n.dur === 240));
  assert.throws(() => draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, subdivision: 7 }), TypeError);
});

test('a hit well before the first beat found is placed on a grid continued backwards and listed', () => {
  const beats = beatsAt(16, 1.4);
  const hits = [{ t: 1.4 - 2 * BEAT, make: kick }, ...beats.slice(0, 6).map((t, i) => ({ t, make: i % 2 ? snare : kick }))];
  // downbeats 13 beats apart cannot be a bar: 4/4 is assumed
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: [beats[0], beats[0] + 13 * BEAT], title: 'Early' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.song.metre, { num: 4, den: 4 });
  assert.equal(r.unsure.length, 1, JSON.stringify(r.unsure));
  assert.equal(r.unsure[0].reasonKey, 'songs.drumDraft.unsure.noBeat');
  assert.deepEqual([r.unsure[0].bar, r.unsure[0].beat], [1, 3]);
  assert.equal(r.song.parts[0].notes[0].start, 960);
});

// Layered hits: a real rock beat plays the hat on every eighth, ON the kick and snare too. The
// hat is summed onto the drum at -6 to -18 dB relative to it (and plays at that level alone on
// the off-beats); a kick or snare alone must never get one. Counts are printed with DRUM_REPORT.
const layerReport = [];
process.on('exit', () => { if (process.env.DRUM_REPORT) console.log(layerReport.join('\n')); });

function layeredRock(bars, beats, { hatDb = -6, seed = 1, hats = true, peak = 0.5 } = {}) {
  const hits = [], expected = [];
  const hatGain = peak * 10 ** (hatDb / 20);
  for (let b = 0; b < bars; b++) {
    for (let e = 0; e < 8; e++) {
      const pos = b * 4 + e / 2, i = Math.floor(pos), t = beats[i] + (pos - i) * (beats[i + 1] - beats[i]), start = Math.round(pos * 480);
      if (hats) { hits.push({ t, make: () => hihat(seed * 100 + b * 8 + e), gain: hatGain }); expected.push({ start, piece: 'hihat-closed' }); }
      if (e % 4 === 0) { hits.push({ t, make: kick, gain: peak }); expected.push({ start, piece: 'kick' }); }
      if (e % 4 === 2) { hits.push({ t, make: () => snare(seed + b * 8 + e), gain: peak }); expected.push({ start, piece: 'snare' }); }
    }
  }
  expected.sort((a, z) => a.start - z.start || (a.piece < z.piece ? -1 : 1));
  return { hits, expected };
}

function hatCounts(song, expected) {
  const want = new Set(expected.filter((n) => n.piece === 'hihat-closed').map((n) => n.start));
  const got = new Set(song.parts[0].notes.filter((n) => n.piece === 'hihat-closed').map((n) => n.start));
  return { missed: [...want].filter((x) => !got.has(x)).length, falseHats: [...got].filter((x) => !want.has(x)).length };
}

test('a rock beat with the hat on every eighth, kick and snare included, drafts a hat on every eighth', () => {
  const beats = beatsAt(17);
  for (const hatDb of [-6, -12, -18]) {
    for (const seed of [1, 2, 3]) {
      const { hits, expected } = layeredRock(4, beats, { hatDb, seed });
      const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Layered' });
      assert.equal(r.ok, true, JSON.stringify(r));
      const c = hatCounts(r.song, expected);
      layerReport.push(`layered rock, hat ${hatDb} dB, seed ${seed}: ${c.missed} missed hats, ${c.falseHats} false hats of 32; ${r.unsure.length} unsure`);
      assert.deepEqual(notesOf(r.song), expected, `hat ${hatDb} dB seed ${seed}`);
      // A layered hat sounds at the same tick as its drum, and only hits it is unsure of are listed.
      const low = r.song.parts[0].notes.filter((n) => n.confidence < 0.4).map((n) => n.start + '|' + n.piece);
      assert.equal(r.unsure.length, low.length, 'exactly the low-confidence notes are listed: ' + JSON.stringify(r.unsure));
    }
  }
});

test('a kick or snare alone (no hat anywhere) never drafts a hat, at several seeds and levels', () => {
  const beats = beatsAt(17);
  for (const peak of [0.5, 0.125, 0.03]) {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { hits, expected } = layeredRock(4, beats, { hats: false, seed, peak });
      const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'No hats' });
      assert.equal(r.ok, true, JSON.stringify(r));
      const c = hatCounts(r.song, expected);
      layerReport.push(`kick and snare alone, peak ${peak}, seed ${seed}: ${c.falseHats} false hats of 16 hits`);
      assert.deepEqual(notesOf(r.song), expected, `peak ${peak} seed ${seed}`);
      assert.deepEqual(r.unsure, []);
    }
  }
});

test('a layered hat it is unsure of is drafted and listed as unsure; its drum is not', () => {
  const beats = beatsAt(9);
  const hits = beats.slice(0, 8).map((t, i) => ({ t, make: i % 2 ? snare : kick }));
  hits.push({ t: beats[5], make: () => hihat(2), gain: 0.5 * 10 ** (-21 / 20) }); // measured: hat at confidence 0.56
  const r = draftDrumChart({ samples: drumTrack(hits), sampleRate: SR, beats, downbeats: everyFourth(beats), title: 'Faint hat' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const at = r.song.parts[0].notes.filter((n) => n.start === 5 * 480);
  assert.deepEqual(at.map((n) => n.piece), ['hihat-closed', 'snare']);
  assert.ok(at[0].confidence < 0.4 && at[1].confidence >= 0.4, JSON.stringify(at));
  assert.equal(r.unsure.length, 1, JSON.stringify(r.unsure));
  assert.equal(r.unsure[0].reasonKey, 'songs.drumDraft.unsure.lowConfidence');
  assert.deepEqual([r.unsure[0].bar, r.unsure[0].beat, r.unsure[0].tick], [2, 2, 5 * 480]);
});

test('the check list for the review screen: one summary line for the unsure hits in the chart, one line per drum left out', () => {
  const at = (bar, beat, reason) => ({ bar, beat, tick: 0, timeSec: 0, params: { bar, beat }, reasonKey: 'songs.drumDraft.unsure.' + reason });
  // The review screen already lists each unsure note in the chart, so they are summed up, not repeated.
  assert.deepEqual(draftCheckList([at(1, 2, 'between'), at(2, 1, 'unknownDrum'), at(2, 3, 'lowConfidence'), at(3, 1, 'noBeat')]), {
    lines: [{ key: 'songs.drumDraft.unsureSummary', params: { count: 3 } }, { key: 'songs.drumDraft.unsure.unknownDrum', params: { bar: 2, beat: 1 } }],
    count: 4,
  });
  assert.deepEqual(draftCheckList([at(1, 2, 'lowConfidence')]), { lines: [{ key: 'songs.drumDraft.unsureSummary.one', params: { count: 1 } }], count: 1 });
  assert.deepEqual(draftCheckList([at(2, 1, 'unknownDrum')]), { lines: [{ key: 'songs.drumDraft.unsure.unknownDrum', params: { bar: 2, beat: 1 } }], count: 1 });
  assert.deepEqual(draftCheckList([]), { lines: [], count: 0 });
});

test('every reason key the draft can give is translated in English and Spanish with the same placeholders', () => {
  const keys = ['songs.drumDraft.unsureSummary', 'songs.drumDraft.unsureSummary.one', 'songs.drumDraft.tooFewHits', 'songs.drumDraft.unsure.between', 'songs.drumDraft.unsure.lowConfidence', 'songs.drumDraft.unsure.unknownDrum', 'songs.drumDraft.unsure.noBeat', 'songs.backing.noBeat'];
  const tokens = (s) => (s.match(/\{\w+\}/g) || []).sort();
  for (const k of keys) {
    assert.equal(typeof en[k], 'string', k + ' in en');
    assert.equal(typeof es[k], 'string', k + ' in es');
    assert.deepEqual(tokens(es[k]), tokens(en[k]), k);
  }
  for (const k of keys.filter((x) => x.includes('.unsure.'))) assert.deepEqual(tokens(en[k]), ['{bar}', '{beat}'], k);
  assert.deepEqual(tokens(en['songs.drumDraft.tooFewHits']), ['{found}']);
  assert.deepEqual(tokens(en['songs.drumDraft.unsureSummary']), ['{count}']);
});
