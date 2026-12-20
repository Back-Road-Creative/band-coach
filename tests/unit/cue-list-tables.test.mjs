// Part A table test: every place that holds drum names, order or notes, and
// every string-numbering convention, agrees with its ONE table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DRUMS, DRUM, DRUM_ROWS, MIC_KINDS } from '../../src/core/drum-table.js';
import { PIECES, canonicalMidi, kitBar } from '../../src/instruments/drum-kit.js';
import { PERCUSSION_SLOTS } from '../../src/notation/percussion.js';
import { MIC_UNNAMEABLE } from '../../src/ui/songs/practice.js';
import { hatPartner } from '../../src/instruments/how/kit-presets.js';
import { kitLayout } from '../../src/instruments/how/drum-kit.js';
import { en, es } from '../../src/core/i18n.js';
import { displayNumber, stringIndexOf, stringName, drawIndex } from '../../src/core/strings.js';
import { TUNINGS, positionsFor } from '../../src/instruments/how/fretboard.js';
import { INSTRUMENTS } from '../../src/instruments/index.js';

const ids = DRUMS.map((d) => d.id);
const sorted = (a) => [...a].sort();

test('drum table ids == PIECES ids (same order) == DRUM_ROWS set == notation keys == layout slots == kit.piece.* keys', () => {
  assert.deepEqual(PIECES.map((p) => p.id), ids, 'PIECES keeps the table order (the trainer\'s one-drum level walks it)');
  assert.deepEqual(sorted(DRUM_ROWS), sorted(ids));
  assert.deepEqual(sorted(Object.keys(PERCUSSION_SLOTS)), sorted(ids));
  assert.deepEqual(sorted(kitLayout({}).map((p) => p.id)), sorted(DRUMS.map((d) => d.slot)));
  for (const table of [en, es]) {
    const keys = Object.keys(table).filter((k) => k.startsWith('kit.piece.'));
    assert.deepEqual(sorted(keys), sorted(DRUMS.map((d) => d.key)));
  }
});

test('PIECES notes, notation slots and strip order are the table\'s own values', () => {
  for (const d of DRUMS) {
    const p = PIECES.find((x) => x.id === d.id);
    assert.deepEqual(p.midi, d.gm, d.id);
    assert.equal(canonicalMidi(d.id), d.gm[0], d.id);
    assert.deepEqual(PERCUSSION_SLOTS[d.id], d.notation, d.id);
    assert.equal(DRUM[d.id], d);
  }
  // Top to bottom the way a drum staff reads: cymbals, then drums, kick last.
  assert.deepEqual(DRUM_ROWS, ['crash', 'ride', 'hihat-open', 'hihat-closed', 'hihat-pedal', 'tom-high', 'tom-mid', 'snare', 'tom-floor', 'kick']);
  assert.deepEqual(kitBar('q:K+S+H+P+O+T1+T2+T3+C+R').hits[0].pieces, ['kick', 'snare', 'hihat-closed', 'hihat-pedal', 'hihat-open', 'tom-high', 'tom-mid', 'tom-floor', 'crash', 'ride']);
});

test('what a microphone can name: the judge\'s lenient set and the classifier\'s kinds come from the table', () => {
  assert.deepEqual(sorted(MIC_UNNAMEABLE), sorted(DRUMS.filter((d) => !d.mic).map((d) => d.id)));
  assert.deepEqual(sorted(MIC_KINDS), ['hihat', 'kick', 'snare']);
  const src = readFileSync(new URL('../../src/audio/drum-classify.js', import.meta.url), 'utf8');
  const kinds = [...src.matchAll(/result\.kind = '([a-z]+)'/g)].map((m) => m[1]);
  assert.ok(kinds.length >= 3, 'the scan finds the classifier\'s kinds');
  assert.deepEqual(sorted(new Set(kinds)), sorted(MIC_KINDS));
  const app = readFileSync(new URL('../../src/app.js', import.meta.url), 'utf8');
  assert.ok(!/new Set\(\['tom-floor'/.test(app), 'Practice reads the same table, not its own copy');
});

test('hat partner: the table agrees with the learned-map rules for every piece', () => {
  for (const d of DRUMS) assert.equal(d.hat, hatPartner(d.id), d.id);
});

test('strings: display number and index round-trip for every tuning and instrument', () => {
  const tunings = [...Object.values(TUNINGS), ...INSTRUMENTS.filter((r) => Array.isArray(r.tuning)).map((r) => r.tuning)];
  for (const tuning of tunings) {
    const n = tuning.length;
    for (let i = 0; i < n; i++) {
      const shown = displayNumber(i, n);
      assert.ok(shown >= 1 && shown <= n);
      assert.equal(stringIndexOf(shown, n), i);
      assert.equal(drawIndex(drawIndex(i, n, true), n, true), i, 'mirroring twice is the identity');
      assert.equal(drawIndex(i, n, false), i);
      // fretboard.js draws with the same helper
      const p = positionsFor(tuning[i], tuning, { leftHanded: true }).find((x) => x.stringIndex === i);
      assert.equal(p.displayIndex, drawIndex(i, n, true));
    }
    assert.equal(displayNumber(n - 1, n), 1, 'the last string in the tuning is string 1');
  }
});

test('string names: guitar reads low E to high E; other tunings name the open note', () => {
  assert.deepEqual(TUNINGS.standard.map((_, i) => stringName(TUNINGS.standard, i)), ['low E', 'A', 'D', 'G', 'B', 'high E']);
  assert.deepEqual([28, 33, 38, 43].map((_, i, a) => stringName(a, i)), ['E', 'A', 'D', 'G']);
});
