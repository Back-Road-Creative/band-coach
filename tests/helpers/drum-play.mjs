// Shared walk for the drum Play view tests (songs-drum-play-*.test.mjs): one bar
// at 60 beats a minute, eight eighth-note cues, with kick and hi-hat together on
// the first beat, opened as a challenge file the way a teacher's song arrives.
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HTML_PATH } from './html-path.mjs';
import { launchPage } from './browser.mjs';
import { FAKE_MIDI_INIT, midiAddPort } from './fake-midi.mjs';

const GM = { kick: 36, snare: 38, 'hihat-closed': 42, crash: 49 };
// One entry per cue, the drums sorted as the views stamp them.
export const CUES = [['hihat-closed', 'kick'], ['hihat-closed'], ['hihat-closed', 'snare'], ['hihat-closed'], ['hihat-closed', 'kick'], ['kick'], ['hihat-closed', 'snare'], ['crash']];
export const GM_NOTE = GM;
const notes = CUES.flatMap((pieces, i) => pieces.map((piece) => ({ start: i * 240, dur: 240, midi: GM[piece], piece })));
const CHALLENGE = JSON.stringify({
  schema: 'challenge/1', title: 'Play view test',
  songs: [{ schema: 'song/1', id: 'pv-song', title: 'Play View Song', composer: null, licence: null, source: null, key: null, metre: { num: 4, den: 4 }, bpm: 60, ticksPerQuarter: 480, parts: [{ id: 'kit', name: 'Kit', role: 'percussion', notes }], chords: [] }],
});

export const KIT = "document.querySelector('.panel-songs-kit')";
export const GUIDE = "document.querySelector('.panel-songs-beat-guide')";
export const H4 = "(document.querySelector('.panel-songs-practice h4') || {}).textContent || ''";
export const btn = (text) => `Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === ${JSON.stringify(text)})`;

// `midi: true` connects a fake e-kit first, with a learned pad list (as Hit each
// pad saves it), so the app knows the port is a drum kit and the step's cue list
// is built for MIDI (every pad named); without it the kit listens through the
// microphone. `midi: 'unknown'` connects a port that is neither learned nor heard
// on MIDI channel 10 (a MIDI keyboard, as far as the app can tell): the
// microphone stays the kit (#638).
// `fakeAudioFile`: what the fake microphone plays (the default beeps are heard as hits).
export async function openDrumSong(t, { prefs, viewport, mode, initScript, reducedMotion, midi, fakeAudioFile } = {}) {
  const init = (midi ? FAKE_MIDI_INIT : '') + (initScript || '');
  const page = await launchPage(HTML_PATH, { ...(init ? { initScript: init } : {}), ...(reducedMotion ? { reducedMotion } : {}), ...(fakeAudioFile ? { fakeAudioFile } : {}) });
  t.after(() => page.close());
  if (viewport) await page.setViewport(viewport);
  if (midi) {
    await midiAddPort(page, 'kit-1', 'Test Kit');
    await page.evaluate("document.getElementById('ioBtn').click()");
    await page.waitFor("/Test Kit found/.test(document.getElementById('ioText').textContent)");
  }
  await page.evaluate(`window.__coach.setMod('drum-kit')${prefs ? `; Object.assign(window.__coach.db().prefs, ${JSON.stringify(prefs)})` : ''}`);
  if (midi === true) await page.evaluate("(() => { const p = window.__coach.db().prefs; p.kit = { ...p.kit, midiMaps: { ...(p.kit && p.kit.midiMaps), 'Test Kit': { 36: 'kick' } }, learnVersion: 2 }; })()");
  const dir = mkdtempSync(join(tmpdir(), 'band-coach-pv-'));
  const file = join(dir, 'challenge.json');
  writeFileSync(file, CHALLENGE);
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.setFileInput('#songsFileInput', file);
  await page.waitFor("Array.from(document.querySelectorAll('.panel-songs-challenge li button')).some(b => b.textContent.includes('Play View Song'))");
  await page.evaluate("Array.from(document.querySelectorAll('.panel-songs-challenge li button')).find(b => b.textContent.includes('Play View Song')).click()");
  rmSync(dir, { recursive: true, force: true });
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
  if (mode) {
    await page.evaluate(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').click()`);
    await page.waitFor(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').getAttribute('aria-pressed') === 'true'`);
  }
  return page;
}

// What the picture and the strip show, sampled in the page every 25 ms (a CDP
// round trip per sample would miss short cues). `lit` and `ringed` are read off
// the drawing itself, beside the stamps the views write.
export const SAMPLER = `(() => {
  window.__pv = [];
  const read = () => {
    const k = ${KIT}, g = ${GUIDE};
    const ids = (sel) => k ? [...k.querySelectorAll(sel)].map((e) => e.dataset.piece).sort().join(' ') : null;
    window.__pv.push({
      pic: k && { cue: k.dataset.cue, now: k.dataset.now, nextCue: k.dataset.nextCue, next: k.dataset.next, lit: ids('[data-piece].is-now'), ringed: ids('[data-piece].is-next') },
      strip: g && g.dataset.runway === 'on' ? { cue: g.dataset.cue, now: g.dataset.now, next: g.dataset.next } : null,
    });
  };
  window.__pvTimer = setInterval(read, 25);
})()`;
export const samplesAfter = async (page, ms) => {
  await new Promise((r) => setTimeout(r, ms));
  return JSON.parse(await page.evaluate('clearInterval(window.__pvTimer), JSON.stringify(window.__pv)'));
};

// Walk Next past the steps with nothing to judge, to the first "Your turn".
export async function toTurn(page) {
  while (!(await page.evaluate(`!!(${btn('Your turn')})`))) {
    await page.evaluate(`${btn('Next')}.click()`);
    await page.waitFor("document.querySelector('.panel-songs-practice h4')");
  }
}
export const countedIn = (page) => page.waitFor("document.querySelector('.panel-songs-count') && document.querySelector('.panel-songs-count').textContent.startsWith('Notes heard so far')", 10000);

// Plays `pieces` stamped `offsetSec` after the try's start (window.__coach.songsNoteAt), once the
// audio clock has reached that instant, in the same turn. The stamp keeps the hit exactly on its
// beat however late the call runs; the wait keeps it from running EARLY. The live marks judge the
// hits the audio clock has reached, and the app starts listening on a timer the audio clock can
// trail by a few milliseconds (more on a busy machine), so a hit stamped on beat one the moment
// "Notes heard so far" appeared could be ahead of the clock and read "Extra" until it caught up
// (issue 719; measured in CI on stable Chrome 159: clock 2.3 ms behind, "Extra", then "On time").
// A real hit is stamped with the clock's own time and can never be ahead of it.
export const stampOnBeat = (page, pieces, offsetSec = 0) => page.evaluate(`(async () => {
  const at = window.__coach.songsRecordStart() + ${offsetSec};
  while (window.__coach.audioNow() < at) await new Promise((r) => setTimeout(r, 4));
  ${pieces.map((p) => `window.__coach.songsNoteAt(${GM[p]}, ${offsetSec}, true)`).join('; ')};
})()`);
