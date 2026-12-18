// Built-in chord charts for strum-along (src/song/chord-lesson.js): two
// public-domain songs as chord changes only, one chord a bar, offered on the
// instruments that can strum (startersFor in index.js). The tunes are
// traditional / by a composer who died in 1864; the chord choices are the
// common beginner ones, arranged for Band Coach.
import { parseChordChart, chartToSong } from '../chord-chart.js';
import { PUBLIC_DOMAIN } from './wording.js';

function chordSource(origin) {
  return `${origin}; these chords were arranged for Band Coach.`;
}

const defs = [
  {
    id: 'red-river-valley-chords',
    title: 'Red River Valley (chords)',
    composer: 'Traditional',
    source: chordSource('Traditional North American cowboy song, in print by 1896'),
    key: { tonic: 7, mode: 'major' },
    chart: '4/4 90 bpm | G | G | G | D | D | D | D | G | G | G7 | C | C | G | D | D7 | G |',
  },
  {
    id: 'oh-susanna-chords',
    title: 'Oh! Susanna (chords)',
    composer: 'Stephen Foster',
    source: chordSource('Song by Stephen Foster (died 1864; published 1848)'),
    key: { tonic: 0, mode: 'major' },
    chart: '4/4 90 bpm | C | C | C | G | C | C | G | C | F | F | C | G | C | C | G | C |',
  },
];

export const starterChordCharts = defs.map((d) => {
  const parsed = parseChordChart(d.chart);
  if (!parsed.ok) throw new Error(d.id + ': ' + parsed.errors.join('; '));
  return chartToSong(parsed, { id: d.id, title: d.title, composer: d.composer, licence: PUBLIC_DOMAIN, source: d.source, key: d.key });
});
