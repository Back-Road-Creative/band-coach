// Draft drum chart from an isolated drum recording: the drum part separated out of a song (plan
// Gap 1, item 5), so a song with no chart file is still usable. Pure: no DOM, no AudioContext,
// no clock reads; the caller supplies mono PCM and the beat track of the ORIGINAL mix (its
// beats/downbeats from src/audio/analysis/analyse.js, the same input src/song/backing-align.js
// takes), since a drum stem alone gives a beat tracker less to go on than the whole band.
//
//   const r = draftDrumChart({ samples, sampleRate, beats, downbeats, title });
//   r.ok === false -> r.reasonKey + r.params (i18n, shown to the learner via t())
//   r.ok === true  -> r.song (the same shape the MIDI / Guitar Pro drum importers give: one
//                     part, role 'percussion', each note tagged with its kit `piece`),
//                     r.unsure [{ bar, beat, tick, timeSec, reasonKey, params }] in time order,
//                     r.bar1Sec (where bar 1 starts in the recording; negative for a pickup bar
//                     that starts before the recording does).
//   draftCheckList(r.unsure) -> { lines: [{ key, params }], count }: the review screen's check
//                     list. It already lists each unsure note in the chart ("Note N ... not
//                     sure"), so those get ONE summary line; each drum left out gets its own.
//                     count is every unsure hit, the number of things to check.
//
// Method: src/audio/drum-classify.js's classifyHits (onset detection + band-energy classifier)
// finds and names every hit, and a closed hi-hat struck in the same hit as a kick or snare
// (its `hat`, layeredHatConfidence) becomes a second note at the same tick; each hit's time is placed on the beat grid (sixteenths by default)
// by interpolating between the two recording beats around it, so a band that drifts stays on
// its beats. Bar 1 starts on the first downbeat, moved back a whole bar at a time when there
// are hits before it (a pickup). The metre is beats-per-bar from the downbeat spacing over a
// quarter note (4/4 when there are too few downbeats to tell).
//
// Unsure, with the reason (one entry per hit; the first reason that applies, in this order):
// - noBeat: the hit is outside the beat track (over half a grid step before its first beat or
//   more than one beat after its last), so its place is on a grid continued at the edge tempo;
// - between: the hit sits more than BETWEEN of a grid step from the nearest slot;
// - lowConfidence: the classifier named it with confidence under LOW_CONF;
// - unknownDrum: a hit the mic classifier cannot name -- in practice toms, crash and ride
//   (drum-classify.js names only kick, snare and hi-hat). It is NOT put in the chart: there is
//   no honest piece or note number to give it, so the learner adds it in the editor.
// Every note carries `confidence`: the classifier's, rescaled so LOW_CONF lands on 0.4, capped
// by the timing (1 at a slot, 0 halfway between two) and scaled under 0.4 for a noBeat hit.
// So exactly the notes listed as unsure are below 0.4, the line the review screen
// (src/ui/songs/review.js, review-playback.js) colours and lists as unsure.
//
// A layered hat is judged like any other hit (its own confidence, the same timing and unsure
// reasons), so a faint one is drafted and listed as unsure.
//
// Limits (measured on synthesized hits only, tests/unit/drum-draft.test.mjs; NOT on a real
// separated stem): a four-bar rock beat with the hat on every eighth, summed onto the kick and
// snare at -6, -12 and -18 dB, drafts all 32 hats with no false ones (3 seeds each); kick and
// snare alone, 5 seeds at 3 levels, draft no hat. Only a closed hat is added on top of a kick or
// snare: a snare with a ride or crash, or two drums together other than with a hat, is still one
// note; hi-hat and cymbals both come out as a closed hi-hat; two hits closer than the onset
// detector's 90 ms apart are one hit; no velocity is measured.
import { classifyHits } from '../audio/drum-classify.js';
import { tempoMapFromBeats } from '../audio/analysis/tempo-map.js';
import { canonicalMidi } from '../instruments/drum-kit.js';
import { songIdentity } from './ident.js';
import { SCHEMA, TICKS_PER_QUARTER } from './model.js';

// Fewer named hits than this is not a chart (the same floor backing-align.js puts on beats).
const MIN_HITS = 4;
const MIN_BEATS = 4;
// A hit further than this share of a grid step from the nearest slot is "between two slots".
const BETWEEN = 0.3;
// Classifier confidence (0.5 at a rule's threshold, see drum-classify.js) under which a named hit is doubtful.
const LOW_CONF = 0.6;
// The review screen's own "unsure" line (review-playback.js DEFAULT_CONFIDENCE_THRESHOLD).
const UNSURE = 0.4;
const KIND_PIECE = { kick: 'kick', snare: 'snare', hihat: 'hihat-closed' };
const REASON = {
  noBeat: 'songs.drumDraft.unsure.noBeat',
  between: 'songs.drumDraft.unsure.between',
  lowConfidence: 'songs.drumDraft.unsure.lowConfidence',
  unknownDrum: 'songs.drumDraft.unsure.unknownDrum',
};

function median(xs) {
  const s = xs.slice().sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function nearestIndex(xs, x) {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i;
  return best;
}

// The beat grid: beat index -> seconds, continued past either end at that end's median tempo,
// and its inverse (seconds -> fractional beat index).
function beatGrid(beats) {
  const n = beats.length;
  const steps = beats.slice(1).map((t, i) => t - beats[i]);
  const startStep = median(steps.slice(0, 8)), endStep = median(steps.slice(-8));
  const timeOf = (i) => (i < 0 ? beats[0] + i * startStep : i > n - 1 ? beats[n - 1] + (i - n + 1) * endStep : beats[i]);
  const posOf = (t) => {
    if (t < beats[0]) return (t - beats[0]) / startStep;
    if (t >= beats[n - 1]) return n - 1 + (t - beats[n - 1]) / endStep;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (beats[mid] <= t) lo = mid; else hi = mid; }
    return lo + (t - beats[lo]) / (beats[lo + 1] - beats[lo]);
  };
  return { n, timeOf, posOf };
}

// Beats per bar from the downbeats' spacing in beats; 4 when it cannot be told.
function beatsPerBarOf(downIdx) {
  const gaps = downIdx.slice(1).map((d, i) => d - downIdx[i]).filter((g) => g > 0);
  const m = gaps.length ? Math.round(median(gaps)) : 4;
  return m >= 1 && m <= 12 ? m : 4;
}

// Classifier confidence -> note confidence, monotone, LOW_CONF landing exactly on UNSURE.
function namedScore(c) {
  return c < LOW_CONF ? UNSURE * c / LOW_CONF : UNSURE + (1 - UNSURE) * (c - LOW_CONF) / (1 - LOW_CONF);
}

export function draftDrumChart({ samples, sampleRate, beats, downbeats = [], title, subdivision = 4 } = {}) {
  if (!(samples instanceof Float32Array)) throw new TypeError('draftDrumChart: samples must be a Float32Array');
  if (!(Number.isFinite(sampleRate) && sampleRate > 0)) throw new TypeError('draftDrumChart: sampleRate must be a positive number');
  if (!(Number.isInteger(subdivision) && subdivision >= 1 && TICKS_PER_QUARTER % subdivision === 0)) throw new TypeError('draftDrumChart: subdivision must divide ' + TICKS_PER_QUARTER);

  const rec = [];
  for (const t of (Array.isArray(beats) ? beats : []).filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b)) {
    if (!rec.length || t > rec[rec.length - 1]) rec.push(t);
  }
  if (rec.length < MIN_BEATS) return { ok: false, reasonKey: 'songs.backing.noBeat', params: {} };

  // drum-classify.js was measured at 2048 samples / 512 hop at 44.1 kHz: keep ~46 ms frames at any rate.
  const frameSize = 2 ** Math.round(Math.log2(sampleRate * 2048 / 44100));
  const hits = classifyHits(samples, { sampleRate, frameSize, hop: frameSize / 4 });
  const named = hits.filter((h) => h.kind).length;
  if (named < MIN_HITS) return { ok: false, reasonKey: 'songs.drumDraft.tooFewHits', params: { found: named } };

  const grid = beatGrid(rec);
  const down = (Array.isArray(downbeats) ? downbeats : []).filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
  const downIdx = down.map((t) => nearestIndex(rec, t)).filter((d, i, a) => i === 0 || d > a[i - 1]);
  const perBar = beatsPerBarOf(downIdx);
  const sub = subdivision, slotTicks = TICKS_PER_QUARTER / sub, slotsPerBar = sub * perBar;

  // Bar 1 starts on the first downbeat, moved back a whole bar while a hit falls before it.
  let first = downIdx.length ? downIdx[0] : 0;
  const earliest = Math.min(...hits.map((h) => Math.round(grid.posOf(h.t) * sub)));
  while (earliest < first * sub) first -= perBar;

  const placed = [], unknown = [];
  for (const h of hits) {
    const pos = grid.posOf(h.t), slot = Math.round(pos * sub), off = Math.abs(pos * sub - slot);
    const rel = slot - first * sub, tick = rel * slotTicks;
    const bar = Math.floor(rel / slotsPerBar) + 1, beat = Math.floor((rel % slotsPerBar) / sub) + 1;
    const where = { bar, beat, tick, timeSec: h.t, params: { bar, beat } };
    if (!h.kind) { unknown.push({ ...where, reasonKey: REASON.unknownDrum }); continue; }
    const outside = pos < -0.5 / sub || pos > grid.n;
    const timing = 1 - 2 * off;
    const place = (piece, c) => {
      let confidence = Math.min(namedScore(c), timing);
      if (outside) confidence *= UNSURE;
      const reason = outside ? 'noBeat' : off > BETWEEN ? 'between' : c < LOW_CONF ? 'lowConfidence' : null;
      placed.push({ where, piece, confidence, reason });
    };
    place(KIND_PIECE[h.kind], h.confidence);
    // A closed hat heard in the same hit as a kick or snare (drum-classify.js layeredHatConfidence).
    if (h.hat) place(KIND_PIECE.hihat, h.hat);
  }

  // One note per piece per slot: two hits quantized together keep the surer one.
  const best = new Map();
  for (const p of placed) {
    const key = p.where.tick + '|' + p.piece, prev = best.get(key);
    if (!prev || p.confidence > prev.confidence) best.set(key, p);
  }
  const kept = [...best.values()].sort((a, b) => a.where.tick - b.where.tick || (a.piece < b.piece ? -1 : 1));
  const notes = kept.map((p) => ({ start: p.where.tick, dur: slotTicks, midi: canonicalMidi(p.piece), confidence: p.confidence, piece: p.piece }));
  const unsure = kept.filter((p) => p.reason).map((p) => ({ ...p.where, reasonKey: REASON[p.reason] }))
    .concat(unknown).sort((a, b) => a.timeSec - b.timeSec);

  // Tempo: beat i of the chart is grid beat (first + i), so the song's clock follows the band.
  const lastBeat = Math.max(grid.n - 1, Math.ceil((notes[notes.length - 1].start + slotTicks) / TICKS_PER_QUARTER) + first);
  const times = [];
  for (let i = first; i <= lastBeat; i++) times.push(grid.timeOf(i));
  const tempo = tempoMapFromBeats(times, { ppq: TICKS_PER_QUARTER });

  const { id, title: name } = songIdentity({ title, fallback: 'Drum part' });
  const song = {
    schema: SCHEMA,
    id,
    title: name,
    composer: null,
    licence: null,
    source: null,
    key: null,
    metre: { num: perBar, den: 4 },
    bpm: tempo[0].bpm,
    ticksPerQuarter: TICKS_PER_QUARTER,
    parts: [{ id: 'drums', name: 'Drums (percussion)', role: 'percussion', notes, unmapped: 0 }],
    chords: [],
  };
  if (tempo.length > 1) song.tempoMap = tempo.slice(1);
  return { ok: true, song, unsure, bar1Sec: grid.timeOf(first) };
}

export function draftCheckList(unsure) {
  const list = Array.isArray(unsure) ? unsure : [];
  const leftOut = list.filter((u) => u.reasonKey === REASON.unknownDrum);
  const inChart = list.length - leftOut.length;
  const lines = inChart ? [{ key: 'songs.drumDraft.unsureSummary' + (inChart === 1 ? '.one' : ''), params: { count: inChart } }] : [];
  for (const u of leftOut) lines.push({ key: u.reasonKey, params: u.params });
  return { lines, count: list.length };
}
