// The strip (src/ui/songs/beat-guide.js) with reduced motion steps from note to
// note: for a cue's whole turn its blocks sit on the "now" line, and what the
// strip stamps (the guard's reading, src/ui/songs/play-view.js) is that cue.
// The try's origin is the audio clock at the count-in's end, any number: the
// stepped position must not depend on it (it did: origin + start - origin is
// not always start in floating point, so for about half of all origins a cue's
// block sat a hair right of the line and the strip showed the cue before; the
// reduced-motion guard test failed about one run in two).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCueList } from '../../src/song/cue-list.js';
import { guideSpec } from '../../src/core/beat-cues.js';

// The least of a DOM createBeatGuide needs: a canvas whose 2D context draws nothing.
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 10 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.window = { matchMedia: (q) => ({ matches: /reduce/.test(q) }) };
globalThis.document = { documentElement: {}, createElement: () => ({ dataset: {}, setAttribute() {}, getContext: () => ctx }) };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
const { createBeatGuide } = await import('../../src/ui/songs/beat-guide.js');

// The drum Play view tests' bar: eight eighth-note cues at 60 a minute, kick and hi-hat together first.
const CUES = [['hihat-closed', 'kick'], ['hihat-closed'], ['hihat-closed', 'snare'], ['hihat-closed'], ['hihat-closed', 'kick'], ['kick'], ['hihat-closed', 'snare'], ['crash']];
const song = { ticksPerQuarter: 480, metre: { num: 4, den: 4 } };
const notes = CUES.flatMap((ps, i) => ps.map((piece) => ({ start: i * 240, dur: 240, piece })));
const tickSec = (tick, origin) => (tick - origin) / 480;
const list = buildCueList({ song, step: { notes, originTick: 0, bpm: 60 }, instrument: { kit: true }, tickSec, timed: true, input: 'midi' });

test('reduced motion: at the middle of every cue the strip shows that cue, whatever the try\'s origin on the audio clock', () => {
  const spec = guideSpec({ notes, originTick: 0, song, tickSec, help: true, timed: true, kit: true, cueList: list });
  let r = 7, wrong = [];
  for (let k = 0; k < 400; k++) {
    r = (r * 1103515245 + 12345) % 2147483648;
    // The first is an origin a failing run recorded; the rest, a try started in the first seconds after the page opened, as in the test browser.
    const originSec = k === 0 ? 1.37260000000149 : 0.5 + (r / 2147483648) * 5;
    const g = createBeatGuide({ countTimes: [originSec - 4, originSec - 3, originSec - 2, originSec - 1], originSec, spec, now: () => originSec, latencyMs: 0, click() {}, clicksOn: false, cues: list.cues });
    list.cues.forEach((c, i) => {
      const s = g.stampAt(originSec + c.startSec + c.durSec / 2);
      if (s.cue !== String(i)) wrong.push(`origin ${originSec}: cue ${i} showed ${s.cue}`);
    });
  }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} of ${400 * list.cues.length} cue middles showed another cue`);
});
