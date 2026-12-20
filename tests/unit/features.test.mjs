// Each new feature has its own switch, so one that misbehaves in a release can be turned off in
// the next without reverting the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES } from '../../src/core/features.js';

test('backing tracks have a switch, on by default', () => {
  assert.equal(FEATURES.backingTracks, true);
});

test('Songs checks the switch before offering or using a backing track', () => {
  const src = readFileSync(new URL('../../src/ui/songs.js', import.meta.url), 'utf8');
  assert.match(src, /FEATURES\.backingTracks && backing\.has\(song\.id\)/);
  assert.match(src, /if \(FEATURES\.backingTracks\) songHeaderSection\.appendChild\(headerBackingButton\(song\)\)/);
});

test('muting a part has its own switch, on by default, and Songs checks it before offering it', () => {
  assert.equal(FEATURES.muteParts, true);
  const src = readFileSync(new URL('../../src/ui/songs.js', import.meta.url), 'utf8');
  assert.match(src, /muteOffer\(FEATURES\.muteParts, window\.bandCoachSeparator\)/);
});

test('the Play view and Wait for me each have a switch, on by default, and Songs checks them', () => {
  assert.equal(FEATURES.playView, true);
  assert.equal(FEATURES.waitForMe, true);
  const src = readFileSync(new URL('../../src/ui/songs.js', import.meta.url), 'utf8');
  // Off: the step shows the sheet music only (no picture, no choice) and offers no Wait for me.
  assert.match(src, /view = failed \|\| !FEATURES\.playView \? 'sheet'/);
  assert.match(src, /playWrap\(step, list, FEATURES\.playView\)/);
  assert.match(src, /FEATURES\.waitForMe && !!api\.db\(\)\.prefs\.waitForMe/);
  assert.match(src, /allowed = FEATURES\.waitForMe && !practice\.repair/);
});
