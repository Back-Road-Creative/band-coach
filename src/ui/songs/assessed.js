// "Not assessed" labels for a judged try (plan P4-10): every judged step's
// result now names all four dimensions the app COULD grade -- notes,
// timing, holding notes, being in tune -- rather than only the ones the
// step's own passRule happened to set. A dimension that step never judges
// (e.g. pitch on a rhythm step, hold/tune on an instrument the mic can't
// measure that way) says so in plain words instead of just going quiet, so
// the learner never mistakes silence for "everything else was fine".
//
// Pure: no DOM, no AudioContext -- src/ui/songs.js owns the clock and the
// render.
//
// Unit E3b: a step's passRule only ever grades what its OWN thresholds ask
// for -- it has no idea whether the instrument actually playing it can
// prove that dimension at all. dimsFromStep's optional third argument,
// `{ assess }` (capabilityFor(instrument).assess, src/instruments/
// capability.js), closes that gap: a dim the passRule graded but this
// capability can never prove (src/core/input-event.js's provableDims, the
// one shared table) is moved from `dims` into `unassessed` instead of
// being reported as evidence the input never actually gave. Omitting the
// third argument keeps every existing caller byte-identical -- this is
// additive, never a change to the passRule-only behaviour above.

import { provableDims } from '../../core/input-event.js';

// dims/unassessed for a judged step's learning event (plan 6.4): each
// dimension is read straight off judgeAttempt()'s own aggregate against
// the SAME numbers step.passRule already judges pass/fail with -- never a
// new threshold invented here. A dimension the step's passRule never set
// (e.g. tune/hold on a non-sustaining instrument, pitch on a rhythm step
// where a clap is deliberately pitch-free -- practice.js's judgeOnsets
// comment) is left out of `dims` and listed in `unassessed` instead of
// guessed at. Moved unchanged from src/ui/songs.js (P4-10).
export function dimsFromStep(step, result, opts) {
  const dims = {}, unassessed = [], rule = step.passRule || {};
  // A percussion step (src/song/lesson.js's percussionRules) is the only
  // kind of step that ever sets minPieceRate -- that is the one signal
  // available here (no instrument param) that this step's fifth "which
  // drum" dimension applies at all.
  const isPercussion = rule.minPieceRate != null;
  if (!result || !result.judgedCount) { unassessed.push('pitch', 'onset', 'hold', 'tune'); if (isPercussion) unassessed.push('drum'); return { dims, unassessed }; }
  if (step.kind === 'rhythm') unassessed.push('pitch');
  else dims.pitch = result.matches.every((m) => m.ok && m.pitchOk !== false) ? 'ok' : 'miss';
  if (rule.maxMeanErrorMs != null && result.meanErrorMs != null) dims.onset = result.meanErrorMs <= rule.maxMeanErrorMs ? 'ok' : 'miss';
  else unassessed.push('onset');
  if (rule.minDurationScore != null && result.durationScore != null) dims.hold = result.durationScore >= rule.minDurationScore ? 'ok' : 'miss';
  else unassessed.push('hold');
  if (rule.maxMeanAbsCents != null && result.meanAbsCents != null) dims.tune = result.meanAbsCents <= rule.maxMeanAbsCents ? 'ok' : 'miss';
  else unassessed.push('tune');
  if (isPercussion) {
    if (result.pieceRate != null) dims.drum = result.pieceRate >= rule.minPieceRate ? 'ok' : 'miss';
    else unassessed.push('drum');
  }
  const gated = gateByCapability(dims, unassessed, opts && opts.assess);
  return applyExtrasMiss(gated.dims, gated.unassessed, rule, result);
}

// An extras-only failure (practice.js's passesRule/failedDimension, the SAME
// maxExtras number) never shows up above -- extras aren't one of the
// four/five dims judgeAttempt grades -- so a try that failed ONLY because of
// a wrong extra note struck alongside the right ones would otherwise log
// every dim 'ok'/'unassessed' and read as passed on its own
// (isIndependentOk, src/core/learning-events.js; pathway.js's qualifies()).
// Folded into whichever real dim best names "a wrong note got struck":
// pitch when this step/capability actually assesses pitch, onset when it
// doesn't (a rhythm step, a percussion step whose capability can only prove
// onset -- see gateByCapability above), else whichever other dim this try
// did assess (drum, hold, tune). When nothing was assessed at all the row
// can never count as passed on its own anyway (isIndependentOk needs one
// assessed dim), so no dim is invented that the capability can't prove. Runs
// AFTER gateByCapability so the capability gate never gets a chance to
// move this particular miss back into unassessed.
// `extras` (returned only then): the dims as they were before the fold and how many hits too many,
// so the lines on screen name the extras rather than a miss on a dim that was right.
function applyExtrasMiss(dims, unassessed, rule, result) {
  if (rule.maxExtras == null || !result || !result.extras || result.extras.count <= rule.maxExtras) return { dims, unassessed };
  const extras = { dims: { ...dims }, unassessed: unassessed.slice(), over: result.extras.count - rule.maxExtras };
  const markMiss = (dim) => { dims[dim] = 'miss'; const i = unassessed.indexOf(dim); if (i >= 0) unassessed.splice(i, 1); };
  const target = ['pitch', 'onset', 'drum', 'hold', 'tune'].find((dim) => dims[dim] !== undefined);
  if (target) markMiss(target);
  return { dims, unassessed, extras };
}

// A dim the passRule above just graded (it is a key in `dims`) but this
// try's capability can never prove (not in provableDims(assess)) moves
// into `unassessed` instead -- the passRule's own threshold math never
// runs backwards to un-decide ok/miss, this only decides whether that
// decision was ever evidence the instrument could actually give. No
// `assess` (2-arg callers, e.g. every pre-E3b test) means no gate at all.
function gateByCapability(dims, unassessed, assess) {
  if (!assess) return { dims, unassessed };
  const capable = provableDims(assess);
  Object.keys(dims).forEach((dim) => {
    if (capable.indexOf(dim) < 0) { delete dims[dim]; unassessed.push(dim); }
  });
  return { dims, unassessed };
}

// Plain-word label for every dim key this panel ever renders -- never the
// key itself. `drum` (P4-12) is the fifth, percussion-only dim: whether the
// mic/e-kit hits it heard named the right piece.
const DIM_LABEL = { pitch: 'Notes', onset: 'Timing', hold: 'Holding notes', tune: 'In tune', drum: 'Which drum' };
const DIM_ORDER = ['pitch', 'onset', 'hold', 'tune'];

// Why a dim is unassessed, in the learner's own words -- never the raw dim
// key, never a made-up number. `instrument` (src/instruments/*.js) decides
// the hold/tune wording: a keyboard key (family 'keys') or a fretted
// instrument's own fret (family 'fretted', fretted: true) has a fixed pitch
// and a fixed length once struck, so "not judged" would be true but less
// helpful than saying why.
function reasonFor(dim, step, instrument) {
  if (dim === 'pitch') return 'a clapped rhythm has no pitches';
  if (dim === 'onset') return step && step.waited ? 'Wait for me was on' : 'an untimed step';
  if (dim === 'hold') return instrument && instrument.family === 'keys' ? "a keyboard key can't be judged for length here" : 'not judged on this step';
  if (dim === 'drum') return "the microphone can't tell toms and cymbals apart";
  // "In tune" judges how far each note sits from the middle of its pitch: a key's pitch is fixed,
  // and a fretted note's is set by the fret (tuning the open strings is the tuner's job).
  if (instrument && instrument.fretted) return "the fret sets each note's pitch";
  return instrument && instrument.family === 'keys' ? 'keyboards are always in tune' : 'not judged on this step';
}

// `dims`/`unassessed` straight from dimsFromStep(); `{step, instrument}` is
// only ever read for the not-assessed reason text above, never to re-derive
// ok/miss (dimsFromStep already decided that). Returns one entry per dim, in
// the fixed pitch/onset/hold/tune order (plus `drum` last, only for a
// percussion step), `{dim, state, text}` where `text` is the whole display
// line ("Notes: Right", "In tune: Not assessed (keyboards are always in
// tune)") -- never the dim key alone.
//
// A judged-nothing try (dimsFromStep's `!result || !result.judgedCount`
// branch: `dims` empty, all four -- or five, for a percussion step -- in
// `unassessed`) gets one shared, honest reason instead of four different
// structural reasons that would otherwise misdescribe a step that WAS
// timed/sustaining but simply heard nothing.
//
// `extras` (dimsFromStep's, when the try had too many extra notes): the lines show
// the dims as they were before the extras were folded into one, and a last line
// names the extras.
// `verdicts` (the try's marks, live-marks.js judgeTry): a step passes on its average timing while
// a single mark is late from 60 ms, so a pass that had early or late marks says "Close enough"
// rather than "Right" under a row of "Late" marks. The judging is unchanged.
//
// A drum step (`drum` among the dims) reads differently: its `pitch` dim only ever says whether
// every written hit was played (a drum has no pitch), so it is shown as "Hits", with how many the
// marks show missed ("Hits: Miss (1 not played)"), beside "Which drum" for the hits there were; Holding
// notes and In tune can never apply to a drum and are left out. Before, a beat with no hit read
// "Notes: Miss" next to "Which drum: Right", which looked like two answers to one question.
export function assessmentLines(dims, unassessed, { step, instrument, extras, verdicts } = {}) {
  if (extras) ({ dims, unassessed } = extras);
  const isPercussion = dims.drum !== undefined || unassessed.includes('drum');
  if (isPercussion) return drumLines(dims, verdicts, extras, step);
  const nothingHeard = Object.keys(dims).length === 0 && DIM_ORDER.every((d) => unassessed.includes(d));
  const lines = DIM_ORDER.map((dim) => {
    const label = DIM_LABEL[dim];
    const roughly = dim === 'onset' && (verdicts || []).some((v) => v === 'early' || v === 'late');
    if (dims[dim]) return { dim, state: dims[dim], text: label + ': ' + (dims[dim] === 'ok' ? (roughly ? 'Close enough' : 'Right') : 'Miss') };
    const reason = nothingHeard ? 'nothing was heard this try' : reasonFor(dim, step, instrument);
    return { dim, state: 'not-assessed', text: label + ': Not assessed (' + reason + ')' };
  });
  if (extras) lines.push({ dim: 'extras', state: 'miss', text: 'Extra notes: Miss (' + extras.over + ' more than this step allows)' });
  return lines;
}

// A drum step's lines (assessmentLines above): Hits, Timing, Which drum, and Extra hits when there
// were too many. Hits comes from the marks when there are some (`verdicts`, one per written hit),
// else from the `pitch` dim; a step that passed with a hit or two on the wrong drum (minPieceRate
// below 1) reads "Which drum: Close enough", never "Right" under a wrong-drum mark.
function drumLines(dims, verdicts, extras, step) {
  const nothingHeard = Object.keys(dims).length === 0;
  const notAssessed = (dim, label, reason) => ({ dim, state: 'not-assessed', text: label + ': Not assessed (' + (nothingHeard ? 'nothing was heard this try' : reason) + ')' });
  const lines = [], marks = verdicts || [];
  if (marks.length && !nothingHeard) {
    const missed = marks.filter((v) => v === 'missed').length;
    lines.push(missed
      ? { dim: 'hits', state: 'miss', text: 'Hits: Miss (' + missed + ' not played)' }
      : { dim: 'hits', state: 'ok', text: 'Hits: Right (all played)' });
  } else if (dims.pitch) lines.push({ dim: 'hits', state: dims.pitch, text: 'Hits: ' + (dims.pitch === 'ok' ? 'Right' : 'Miss') });
  else if (nothingHeard) lines.push(notAssessed('hits', 'Hits'));
  const roughly = (...ids) => marks.some((v) => ids.includes(v));
  if (dims.onset) lines.push({ dim: 'onset', state: dims.onset, text: 'Timing: ' + (dims.onset === 'ok' ? (roughly('early', 'late') ? 'Close enough' : 'Right') : 'Miss') });
  else lines.push(notAssessed('onset', 'Timing', reasonFor('onset', step)));
  if (dims.drum) lines.push({ dim: 'drum', state: dims.drum, text: 'Which drum: ' + (dims.drum === 'ok' ? (roughly('wrong') ? 'Close enough' : 'Right') : 'Miss') });
  else lines.push(notAssessed('drum', 'Which drum', reasonFor('drum')));
  if (extras) lines.push({ dim: 'extras', state: 'miss', text: 'Extra hits: Miss (' + extras.over + ' more than this step allows)' });
  return lines;
}
