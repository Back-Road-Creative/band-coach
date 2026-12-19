// The built-in songs an instrument lists, in Songs' order, shared by Songs' list and Play Along's
// "Use as a song's backing track" picker so both show the same songs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startersForKind } from '../../src/song/starter/for-kind.js';
import { starterSongs, starterGrooves, startersFor } from '../../src/song/starter/index.js';
import { INSTRUMENTS } from '../../src/instruments/index.js';

test('the drum kit lists the practice grooves', () => {
  assert.deepEqual(startersForKind('drum-kit', INSTRUMENTS).map((x) => x.song), starterGrooves);
});

test('another instrument lists the tunes that fit, the chord charts, then the rest marked', () => {
  const kbd = INSTRUMENTS.find((i) => i.id === 'kbd');
  const r = startersFor(kbd);
  const got = startersForKind('kbd', INSTRUMENTS);
  assert.deepEqual(got.map((x) => x.song), [...r.fits, ...r.chords, ...r.others]);
  assert.deepEqual(got.map((x) => x.notAll), [...r.fits.map(() => false), ...r.chords.map(() => false), ...r.others.map(() => true)]);
});

test('an unknown instrument lists every starter tune', () => {
  assert.deepEqual(startersForKind('nope', INSTRUMENTS).map((x) => x.song), starterSongs);
});
