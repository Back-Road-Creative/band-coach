// T6: Hit each pad is ten steps even when the kit sends the General MIDI drum notes anyway. These
// two pure helpers decide when to offer the standard layout and what accepting it saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { looksStandard, standardKitMap, isMidiKit, kitLearned, sanitizeKitPrefs, kitNoteFor } from '../../src/instruments/how/kit-presets.js';
import { DRUMS } from '../../src/core/drum-table.js';

test('two pads that sent their own General MIDI notes look standard; one pad is too few', () => {
  assert.equal(looksStandard({ kick: 36 }), false, 'one pad proves nothing');
  assert.equal(looksStandard({ kick: 36, snare: 38 }), true);
  assert.equal(looksStandard({ kick: 35, snare: 40, 'hihat-closed': 42 }), true, 'any General MIDI note of the piece counts');
  assert.equal(looksStandard({ 'tom-high': 50, ride: 51 }), true);
});

test('any pad on another note means the kit is not standard', () => {
  assert.equal(looksStandard({ kick: 60, snare: 61 }), false);
  assert.equal(looksStandard({ kick: 36, snare: 61 }), false);
  assert.equal(looksStandard({ kick: 36, snare: 38, 'hihat-closed': 70 }), false, 'a later pad off the standard withdraws it');
  assert.equal(looksStandard({ kick: 38, snare: 36 }), false, 'the right notes on the wrong pads are not standard');
  assert.equal(looksStandard({}), false);
  assert.equal(looksStandard(null), false);
  assert.equal(looksStandard({ kick: 36, cowbell: 56 }), false, 'an unknown piece is not standard');
});

test('the standard map names every General MIDI note of each piece asked for, and only those pieces', () => {
  const all = standardKitMap(DRUMS.map((d) => d.id));
  for (const d of DRUMS) for (const n of d.gm) assert.equal(all[n], d.id, `note ${n} is the ${d.id}`);
  assert.equal(Object.keys(all).length, DRUMS.reduce((a, d) => a + d.gm.length, 0));
  const some = standardKitMap(['kick', 'snare', 'nonsense']);
  assert.deepEqual(some, { 35: 'kick', 36: 'kick', 38: 'snare', 37: 'snare', 40: 'snare' });
});

test('a saved standard map survives the sanitizer, makes the device a learned kit and reads every pad as itself', () => {
  const kit = sanitizeKitPrefs({ midiMaps: { 'XKORCE Kit': standardKitMap(DRUMS.map((d) => d.id)) }, learnVersion: 2 });
  assert.equal(kitLearned(kit, 'XKORCE Kit'), true);
  assert.equal(kitLearned(kit, 'Other'), false);
  assert.equal(isMidiKit(kit, { name: 'XKORCE Kit', drumChannel: false }), true);
  for (const d of DRUMS) assert.equal(kitNoteFor(kit, 'XKORCE Kit', d.gm[0]), d.gm[0]);
  assert.equal(kitNoteFor(kit, 'XKORCE Kit', 40), 38, 'a second snare note reads as the snare');
});
