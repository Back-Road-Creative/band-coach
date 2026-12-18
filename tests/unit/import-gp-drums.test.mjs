// Guitar Pro drum tracks import as drum parts (Gap 2: real charts for the drum kit), the same
// shape a General MIDI channel-10 track already gets from src/song/import-midi.js:
// role 'percussion', every note tagged with its drum-kit piece. Real files from alphaTab's test
// data (see tests/fixtures/gp5/README.md and tests/fixtures/gp7/README.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importGp5 } from '../../src/song/import-gp5.js';
import { importGp7 } from '../../src/song/import-gp7.js';
import { pieceForMidi } from '../../src/instruments/drum-kit.js';

const bytes = (rel) => new Uint8Array(readFileSync(new URL(rel, import.meta.url)));
const songOf = (r) => r.song || r;

test('GP5: a drum track becomes one percussion part with a piece on every note', () => {
  const song = songOf(importGp5(bytes('../fixtures/gp5/percussion-all.gp5'), { fileName: 'percussion-all.gp5' }));
  assert.equal(song.parts.length, 1);
  const part = song.parts[0];
  assert.equal(part.role, 'percussion');
  assert.match(part.name, /\(percussion\)$/);
  assert.ok(part.notes.length > 40);
  for (const n of part.notes) assert.equal(n.piece, pieceForMidi(n.midi));
  assert.ok(part.notes.some((n) => n.piece === 'kick') && part.notes.some((n) => n.piece === 'snare'));
  assert.equal(part.unmapped, part.notes.filter((n) => n.piece === null).length);
});

test('GP7: a drumKit track plays each articulation\'s output sound, as a percussion part', () => {
  const song = songOf(importGp7(bytes('../fixtures/gp7/drum-tabs.gp'), { fileName: 'drum-tabs.gp' }));
  assert.equal(song.parts.length, 1);
  const part = song.parts[0];
  assert.equal(part.role, 'percussion');
  for (const n of part.notes) assert.equal(n.piece, pieceForMidi(n.midi));
  // Input numbers above 87 (rim shot 91, half-open hat 92, ...) never reach the part: each is
  // played as its articulation's General MIDI output sound.
  assert.ok(part.notes.every((n) => n.midi <= 87), JSON.stringify([...new Set(part.notes.map((n) => n.midi))]));
  assert.ok(part.notes.some((n) => n.piece === 'kick') && part.notes.some((n) => n.piece === 'snare') && part.notes.some((n) => n.piece === 'hihat-closed'));
});

test('a non-drum Guitar Pro track is unchanged (no role, no pieces)', () => {
  const song = songOf(importGp7(bytes('../fixtures/gp7/notes.gp'), { fileName: 'notes.gp' }));
  for (const p of song.parts) { assert.equal(p.role, undefined); assert.ok(p.notes.every((n) => !('piece' in n))); }
});
