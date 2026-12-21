// A starter library of beginner melodies for Band Coach, built entirely
// from public-domain sources: traditional/folk tunes of unknown authorship,
// or melodies by composers who died before 1900. Every entry's `source`
// field states truthfully where the melody comes from and that THIS
// transcription (the notation string below) was made for Band Coach -- it
// does not cite any specific book, edition, or URL.
//
// Wiring-pass API: `starterSongs` is a ready-to-use array of shared-shape
// Song objects (schema 'song/1', see the shared Song shape in
// .data/handoff/band-coach-author-brief.md). `starterSongDefs` is the raw
// tune definitions (including the source notation text) -- kept around so
// tests, and any future editor/importer UI, can inspect or re-render the
// original notation instead of only the flattened note list. Songs are
// ordered easiest first (ascending `level`, 1-4); `level` is a Band-Coach
// convenience field, not part of the shared Song shape itself.
//
// A later wiring pass should treat `starterSongs` as read-only data and
// hand each entry to whatever the app already uses to load a Song (the
// same shape produced by src/song/model.js once that unit lands).

import { parse } from './notation.js';
import { starterGrooves } from './grooves.js';
import { starterFolkTunes } from './folk.js';
// Strum-along (chord-lesson.js): built-in chord charts, offered only where a chord can be strummed.
import { starterChordCharts } from './chord-charts.js';
import { canStrum } from '../chord-lesson.js';
import { PUBLIC_DOMAIN, traditional, composed } from './wording.js';
import { transpose } from '../model.js';
import { feasibility } from '../feasibility.js';

export const starterSongDefs = [
  {
    id: 'hot-cross-buns',
    title: 'Hot Cross Buns',
    composer: 'Traditional',
    licence: PUBLIC_DOMAIN,
    source: traditional('English street-cry'),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 100,
    level: 1,
    notation:
      'E4:q D4:q C4:h | E4:q D4:q C4:h | C4:q C4:q C4:q C4:q | D4:q D4:q D4:q D4:q | E4:q D4:q C4:h',
  },
  {
    id: 'mary-had-a-little-lamb',
    title: 'Mary Had a Little Lamb',
    composer: 'Traditional',
    licence: PUBLIC_DOMAIN,
    source: traditional('American nursery-rhyme'),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 100,
    level: 1,
    notation:
      'E4:q D4:q C4:q D4:q | E4:q E4:q E4:h | D4:q D4:q D4:h | E4:q G4:q G4:h | ' +
      'E4:q D4:q C4:q D4:q | E4:q E4:q E4:q E4:q | D4:q D4:q E4:q D4:q | C4:w',
  },
  {
    id: 'au-clair-de-la-lune',
    title: 'Au clair de la lune',
    composer: 'Traditional',
    licence: PUBLIC_DOMAIN,
    source: traditional('18th-century French'),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 100,
    level: 1,
    notation:
      'C4:q C4:q C4:q D4:q | E4:h D4:h | C4:q E4:q D4:q D4:q | C4:w',
  },
  {
    id: 'twinkle-twinkle',
    title: 'Twinkle, Twinkle, Little Star',
    composer: 'Traditional',
    licence: PUBLIC_DOMAIN,
    source: traditional('18th-century French ("Ah! vous dirai-je, maman")'),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 100,
    level: 2,
    notation:
      'C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h | ' +
      'G4:q G4:q F4:q F4:q | E4:q E4:q D4:h | G4:q G4:q F4:q F4:q | E4:q E4:q D4:h | ' +
      'C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h',
  },
  {
    id: 'frere-jacques',
    title: 'Frère Jacques',
    composer: 'Traditional',
    licence: PUBLIC_DOMAIN,
    source: traditional('French'),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 100,
    level: 2,
    notation:
      'C4:q D4:q E4:q C4:q | C4:q D4:q E4:q C4:q | E4:q F4:q G4:h | E4:q F4:q G4:h | ' +
      'G4:e A4:e G4:e F4:e E4:q C4:q | G4:e A4:e G4:e F4:e E4:q C4:q | C4:q G3:q C4:h | C4:q G3:q C4:h',
  },
  {
    id: 'london-bridge',
    title: 'London Bridge Is Falling Down',
    composer: 'Traditional',
    licence: PUBLIC_DOMAIN,
    source: traditional('English'),
    key: { tonic: 7, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 100,
    level: 2,
    notation:
      'G4:q A4:q G4:q F4:q | E4:q F4:q G4:h | D4:q E4:q F4:h | E4:q F4:q G4:h | ' +
      'G4:q A4:q G4:q F4:q | E4:q F4:q G4:h | D4:h G4:h | E4:q C4:h.',
  },
  {
    id: 'ode-to-joy',
    title: 'Ode to Joy (theme)',
    composer: 'Ludwig van Beethoven',
    licence: PUBLIC_DOMAIN,
    source: composed('Ludwig van Beethoven', 'died 1827; theme from the Symphony No. 9 finale'),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 120,
    level: 3,
    notation:
      'E4:q E4:q F4:q G4:q | G4:q F4:q E4:q D4:q | C4:q C4:q D4:q E4:q | E4:q. D4:e D4:h | ' +
      'E4:q E4:q F4:q G4:q | G4:q F4:q E4:q D4:q | C4:q C4:q D4:q E4:q | D4:q. C4:e C4:h',
  },
  {
    id: 'amazing-grace',
    title: 'Amazing Grace (New Britain)',
    composer: 'Traditional',
    licence: PUBLIC_DOMAIN,
    source: traditional('American hymn tune ("New Britain"), first published 1829'),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 3, den: 4 },
    bpm: 70,
    level: 3,
    notation:
      '^ G3:q | C4:h E4:e C4:e | E4:h D4:q | C4:h A3:q | G3:h G3:q | ' +
      'C4:h E4:e C4:e | E4:h D4:e E4:e | G4:h',
  },
  {
    id: 'minuet-in-g',
    title: 'Minuet in G',
    composer: 'Christian Petzold',
    licence: PUBLIC_DOMAIN,
    source: composed(
      'Christian Petzold',
      'died 1733; from the Notebook for Anna Magdalena Bach, long misattributed to J. S. Bach'
    ),
    key: { tonic: 7, mode: 'major' },
    metre: { num: 3, den: 4 },
    bpm: 100,
    level: 4,
    notation:
      'D5:q G4:e A4:e B4:e C5:e | D5:q G4:q G4:q | E5:q C5:e D5:e E5:e F#5:e | G5:q G4:q G4:q | ' +
      'C5:q D5:e C5:e B4:e A4:e | B4:q C5:e B4:e A4:e G4:e | F#4:q G4:e A4:e B4:e G4:e | A4:h.',
  },
  {
    id: 'ode-to-joy-two-hands',
    title: 'Ode to Joy (theme), both hands',
    composer: 'Ludwig van Beethoven',
    licence: PUBLIC_DOMAIN,
    source: composed(
      'Ludwig van Beethoven',
      'died 1827; theme from the Symphony No. 9 finale; left-hand part arranged for Band Coach'
    ),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 100,
    level: 4,
    notation:
      'E4:q E4:q F4:q G4:q | G4:q F4:q E4:q D4:q | C4:q C4:q D4:q E4:q | E4:q. D4:e D4:h | ' +
      'E4:q E4:q F4:q G4:q | G4:q F4:q E4:q D4:q | C4:q C4:q D4:q E4:q | D4:q. C4:e C4:h',
    lh:
      'C3:w | G3:w | C3:w | C3:h G3:h | C3:w | G3:w | C3:w | G3:h C3:h',
  },
  {
    id: 'twinkle-twinkle-two-hands',
    title: 'Twinkle, Twinkle, Little Star, both hands',
    composer: 'Traditional',
    licence: PUBLIC_DOMAIN,
    source: traditional(
      '18th-century French ("Ah! vous dirai-je, maman"); left-hand part arranged for Band Coach'
    ),
    key: { tonic: 0, mode: 'major' },
    metre: { num: 4, den: 4 },
    bpm: 90,
    level: 4,
    notation:
      'C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h | ' +
      'G4:q G4:q F4:q F4:q | E4:q E4:q D4:h | G4:q G4:q F4:q F4:q | E4:q E4:q D4:h | ' +
      'C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h',
    lh:
      'C3:w | F3:h C3:h | F3:h C3:h | G3:h C3:h | C3:h F3:h | C3:h G3:h | C3:h F3:h | C3:h G3:h | ' +
      'C3:w | F3:h C3:h | F3:h C3:h | G3:h C3:h',
  },
];

// Merges the parsed right-hand and (optional) left-hand parses of one
// starter def into a single Song: both hands live in ONE part so the
// existing hand-filter (src/song/hand-filter.js) and kbd hand-off
// (src/instruments/kbd-songs.js) treat the piece the same as any other
// starter -- only note.hand distinguishes the two hands. A stable sort by
// start keeps simultaneous rh/lh onsets in rh-then-lh order, and never
// reorders two notes that already share a start (Array.prototype.sort is
// stable in Node/V8). Exported for its unit test.
export function build(def) {
  const song = parse(def.notation, def);
  if (!def.lh) return song;
  // Each bar is already checked against the metre by parse(), so equal bar
  // counts mean both hands last exactly as long as each other.
  const rhBars = def.notation.split('|').length, lhBars = def.lh.split('|').length;
  if (rhBars !== lhBars) throw new Error(`${def.id}: the right hand has ${rhBars} bars but the left hand has ${lhBars}`);
  const lhSong = parse(def.lh, { ...def, notation: def.lh });
  song.parts[0].notes.forEach((n) => { n.hand = 'rh'; });
  lhSong.parts[0].notes.forEach((n) => { n.hand = 'lh'; });
  song.parts[0].notes = [...song.parts[0].notes, ...lhSong.parts[0].notes].sort((a, b) => a.start - b.start);
  return song;
}

export const starterSongs = starterSongDefs.map(build);
export { starterGrooves, starterFolkTunes, starterChordCharts };

// True when any note in any part of `song` carries an explicit left-hand
// tag -- i.e. the song was built from a def with an `lh` string above. The
// single source of truth for "is this a two-hand piece", used by
// starterMelodies below and available to any later caller that needs the
// same check (e.g. a hand-off UI deciding whether to show a hand selector
// before a real arrangement exists).
export function isTwoHand(song) {
  return song.parts.some((part) => part.notes.some((n) => n.hand === 'lh'));
}

// Band-key versions (F17): every one-hand tune, and every folk tune, again in
// concert B-flat and E-flat -- the two keys a band instrument reads easily
// (feasibility.js, the "transposed" level, would otherwise shift them for the
// player). Each moves the nearest way (never more than a tritone), skips a key
// the tune is already in, and is a Song of its own: id `<id>-in-b-flat`.
const BAND_KEYS = [{ slug: 'b-flat', name: 'B♭', tonic: 10 }, { slug: 'e-flat', name: 'E♭', tonic: 3 }];
function keyVersions(song) {
  return BAND_KEYS.filter((k) => k.tonic !== song.key.tonic).map((k) => ({
    ...transpose(song, ((((k.tonic - song.key.tonic + 6) % 12) + 12) % 12) - 6),
    id: `${song.id}-in-${k.slug}`,
    title: `${song.title} (in ${k.name})`,
  }));
}

// One entry per tune: its home-key song and the key versions, keyed by slug.
// Two-hand pieces have no versions (transposing both hands is not offered).
const families = [...starterSongs, ...starterFolkTunes].map((home) => {
  const versions = isTwoHand(home) ? [] : keyVersions(home);
  const find = (slug) => versions.find((v) => v.id.endsWith('-in-' + slug));
  return { home, bFlat: find('b-flat'), eFlat: find('e-flat'), versions };
});
const allStarters = [...starterSongs, ...starterFolkTunes, ...families.flatMap((f) => f.versions), ...starterGrooves, ...starterChordCharts];

export const starterIds = new Set(allStarters.map((s) => s.id)); // reserved: library.add() never stores a copy under one

// A built-in song by id: a starter tune, a folk tune or a band-key version of
// one, or a drum-kit groove (grooves.js), for every path that reopens a song
// by id (a hand-off, Carry on, Edit).
export function starterById(id) {
  return allStarters.find((s) => s.id === id);
}

// The starters for the Songs list on one instrument (strum-along chord charts
// in `chords`, below): `fits` are songs it can
// play (as written, else transposed), `others` are home-key songs with notes
// it cannot play. Per tune, a band instrument (brass, or any transposing one)
// tries the B-flat and E-flat versions before the home key, first as-written
// winning, then first transposed; everyone else keeps the home key whenever it
// is playable and reaches for a band key only when it is not.
export function startersFor(instrument) {
  const bandFirst = instrument.family === 'brass' || instrument.transposition !== 0;
  const fits = [], others = [];
  // The "both hands" pieces are keyboard pieces (their left-hand part is the keyboard's left hand,
  // arranged for no other instrument), so only a keyboard lists them.
  families.filter((f) => instrument.family === 'keys' || !isTwoHand(f.home)).forEach((f) => {
    const candidates = (bandFirst ? [f.bFlat, f.eFlat, f.home] : [f.home, f.bFlat, f.eFlat]).filter(Boolean);
    const levelOf = (song) => feasibility(song, song.parts[0].id, instrument).level;
    const levels = candidates.map(levelOf);
    const playable = (l) => l === 'as-written' || l === 'transposed';
    const pick = !bandFirst && playable(levels[0]) ? candidates[0]
      : candidates[levels.indexOf('as-written')] || candidates[levels.indexOf('transposed')];
    if (pick) fits.push(pick); else others.push(f.home);
  });
  // `chords`: the strum-along chord charts, on a guitar-family or keyboard
  // instrument only. Kept apart from `fits` -- a chord chart is judged by the
  // chord, not by whether its sounding notes sit in the instrument's range.
  return { fits, others, chords: canStrum(instrument) ? starterChordCharts.slice() : [] };
}

// The subset of starterSongs with no left-hand part: the single pool every
// melody-only consumer (ear song-dictation, song-rhythm, the roundtrip eval
// harness) should read instead of starterSongs, so a two-hand piece is
// never torn apart into a monophonic phrase or graded as if it were one.
export const starterMelodies = starterSongs.filter((s) => !isTwoHand(s));

export default starterSongs;
