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

// The least of a DOM createBeatGuide needs: a canvas whose 2D context draws
// nothing but notes each text it is asked to draw. A letter is 0.45 of the font
// size wide (Arial at 600 weight is about that; Barlow Condensed is narrower).
const texts = [];
const px = (font) => Number(/(\d+(?:\.\d+)?)px/.exec(font)[1]);
const ctx = new Proxy({ font: '10px a' }, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * px(o.font) * 0.45 }) : k === 'fillText' ? (s, x, y, max) => texts.push({ s: String(s), x, max, font: o.font }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
let phone = false;
globalThis.window = { matchMedia: (q) => ({ matches: /reduce/.test(q) || (phone && /max-width/.test(q)) }) };
globalThis.document = { documentElement: {}, createElement: () => ({ dataset: {}, isConnected: true, setAttribute() {}, scrollIntoView() {}, getContext: () => ctx }) };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
globalThis.requestAnimationFrame = () => 1;
const { createBeatGuide } = await import('../../src/ui/songs/beat-guide.js');
const { setLocale } = await import('../../src/core/i18n.js');
const { DRUM_ROWS } = await import('../../src/core/drum-table.js');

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

test('the strip\'s drum names are drawn at their own width, never squeezed: every drum, English and Spanish, phone and desktop', () => {
  const all = DRUM_ROWS.map((piece, i) => ({ start: i * 240, dur: 240, piece }));
  const l = buildCueList({ song, step: { notes: all, originTick: 0, bpm: 60 }, instrument: { kit: true }, tickSec, timed: true, input: 'midi' });
  const spec = guideSpec({ notes: all, originTick: 0, song, tickSec, help: true, timed: true, kit: true, cueList: l });
  const squeezed = [];
  for (const locale of ['en', 'es']) for (const p of [false, true]) {
    setLocale(locale); phone = p; texts.length = 0;
    const g = createBeatGuide({ countTimes: [0], originSec: 1, spec, now: () => 2, latencyMs: 0, click() {}, clicksOn: false, cues: l.cues });
    // One frame: attach() asks for it, and the stub hands it straight back.
    globalThis.requestAnimationFrame = (f) => { globalThis.requestAnimationFrame = () => 1; f(); return 1; };
    g.attach({ appendChild() {} });
    const names = texts.filter((x) => x.max !== undefined);
    assert.equal(names.length, DRUM_ROWS.length, 'every row named');
    for (const x of names) { const w = x.s.length * px(x.font) * 0.45; if (w > x.max + 0.5) squeezed.push(`${locale}${p ? ' phone' : ''}: "${x.s}" is ${w.toFixed(0)} px into ${x.max} px`); }
    for (const x of names) assert.ok(px(x.font) >= 16, `"${x.s}" stays readable (${x.font})`);
  }
  setLocale('en');
  assert.deepEqual(squeezed, []);
});
