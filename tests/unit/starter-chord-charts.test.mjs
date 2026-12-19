// Built-in chord charts for strum-along (src/song/starter/chord-charts.js):
// public-domain songs, offered on instruments that can strum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterChordCharts } from '../../src/song/starter/chord-charts.js';
import { startersFor, starterById, starterIds } from '../../src/song/starter/index.js';
import { validateSong } from '../../src/song/model.js';
import { isChordSong } from '../../src/song/chord-lesson.js';
import { byId } from '../../src/instruments/index.js';

test('two public-domain chord charts, each a valid chord song', () => {
  assert.deepEqual(starterChordCharts.map((s) => s.title), ['Red River Valley (chords)', 'Oh! Susanna (chords)']);
  for (const s of starterChordCharts) {
    assert.equal(validateSong(s).ok, true, validateSong(s).errors.join('; '));
    assert.equal(isChordSong(s), true);
    assert.equal(s.licence, 'Public domain');
    assert.match(s.source, /chords were arranged for Band Coach/);
  }
});

test('offered on guitar and keyboard, not on a violin; kept apart from the tunes; reopenable by id', () => {
  assert.ok(!startersFor(byId.gtr).fits.some((s) => s.id.endsWith('-chords')));
  const ids = (inst) => startersFor(inst).chords.map((s) => s.id);
  for (const s of starterChordCharts) {
    assert.ok(ids(byId.gtr).includes(s.id), s.id + ' on guitar');
    assert.ok(ids(byId.kbd).includes(s.id), s.id + ' on keyboard');
    assert.ok(!ids(byId.violin).includes(s.id), s.id + ' not on violin');
    assert.equal(starterById(s.id), s);
    assert.ok(starterIds.has(s.id));
  }
});
