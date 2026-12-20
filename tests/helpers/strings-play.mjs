// Shared walk for the guitar-family and keyboard Play view tests
// (songs-strings-play-*.test.mjs): open a built-in song on an instrument, with
// that instrument's saved setup (capo, tuning, left-handed) and prefs, and read
// what the fretboard, the keyboard, the tab, the chord boxes and the strip stamp.
import { HTML_PATH } from './html-path.mjs';
import { launchPage } from './browser.mjs';

export const FRET = "document.querySelector('.panel-songs-fret')";
export const KEYS = "document.querySelector('.panel-songs-keys')";
export const TAB = "document.querySelector('.panel-songs-tab')";
export const BOXES = "document.querySelector('.panel-songs-chord-boxes')";
export const GUIDE = "document.querySelector('.panel-songs-beat-guide')";
export const H4 = "(document.querySelector('.panel-songs-practice h4') || {}).textContent || ''";
// The Fingerings panel's saved setup for one instrument (DB.panels.fingerings, as that panel writes it).
const SET_UP = (instrument, setup) => `(() => { const db = window.__coach.db(); db.panels = db.panels || {}; db.panels.fingerings = { byInstrument: { ${JSON.stringify(instrument)}: ${JSON.stringify(setup)} } }; })()`;
export const btn = (text) => `Array.from(document.querySelectorAll('.panel-songs-practice button')).find(b => b.textContent === ${JSON.stringify(text)})`;

// `setup`: the Fingerings setup for this instrument ({ capo, tuning, leftHanded }).
export async function openSong(t, { instrument = 'gtr', song = 'Hot Cross Buns', setup, prefs, viewport, mode, initScript, reducedMotion } = {}) {
  const page = await launchPage(HTML_PATH, { ...(initScript ? { initScript } : {}), ...(reducedMotion ? { reducedMotion } : {}) });
  t.after(() => page.close());
  if (viewport) await page.setViewport(viewport);
  await page.evaluate(`window.__coach.setMod(${JSON.stringify(instrument)})`);
  if (setup) await page.evaluate(SET_UP(instrument, setup));
  if (prefs) await page.evaluate(`Object.assign(window.__coach.db().prefs, ${JSON.stringify(prefs)})`);
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === ${JSON.stringify(song)}).click()`);
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
  if (mode) {
    await page.evaluate(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').click()`);
    await page.waitFor(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').getAttribute('aria-pressed') === 'true'`);
  }
  return page;
}

// A typed chord chart, opened as its strum-along lesson.
export async function openChart(t, { instrument = 'gtr', chart = 'G C G D', setup, viewport, mode } = {}) {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  if (viewport) await page.setViewport(viewport);
  await page.evaluate(`window.__coach.setMod(${JSON.stringify(instrument)})`);
  if (setup) await page.evaluate(SET_UP(instrument, setup));
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelector('.add-song-row')");
  await page.evaluate("Array.from(document.querySelectorAll('.add-song-row button')).find(b => b.textContent.trim() === 'Add a song').click()");
  await page.waitFor("!!document.getElementById('songsChordChart')");
  await page.evaluate(`document.getElementById('songsChordChart').value = ${JSON.stringify(chart)}; document.getElementById('songsChordChartTitle').value = 'Chart test'`);
  await page.evaluate("document.querySelector('.panel-songs-chart-btn').click()");
  await page.waitFor("((document.querySelector('.panel-songs-practice h4') || {}).textContent || '').startsWith('Play the chord shapes')", 15000);
  if (mode) {
    await page.evaluate(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').click()`);
    await page.waitFor(`document.querySelector('.panel-songs-mode [data-mode="${mode}"]').getAttribute('aria-pressed') === 'true'`);
  }
  return page;
}

// Walk Next until the step title starts with `title`.
export async function toStep(page, title, tries = 12) {
  for (let i = 0; i < tries && !(await page.evaluate(`(${H4}).startsWith(${JSON.stringify(title)})`)); i++) {
    await page.evaluate(`(${btn('Next')} || ${btn('Your turn')}).click()`);
    await page.waitFor("document.querySelector('.panel-songs-practice h4')");
  }
  return page.evaluate(H4);
}

// What every view and the strip show, sampled in the page every 25 ms. Each
// view's `lit`/`ringed` are read off the drawing itself, beside its stamp; the
// test hook exposes the step's cue list so each sample can be checked against it.
export const SAMPLER = `(() => {
  window.__pv = [];
  const view = (e) => {
    if (!e) return null;
    const names = (sel) => [...new Set([...e.querySelectorAll(sel)].map((x) => x.dataset.name))].sort().join(' ');
    return { cue: e.dataset.cue, nextCue: e.dataset.nextCue, now: e.dataset.now, next: e.dataset.next, lit: names('[data-name].is-now'), ringed: names('[data-name].is-next') };
  };
  const read = () => {
    const g = ${GUIDE}, b = ${BOXES};
    window.__pv.push({
      fret: view(${FRET}), keys: view(${KEYS}), tab: view(${TAB}),
      boxes: b && { cue: b.dataset.cue, nextCue: b.dataset.nextCue, now: b.dataset.now, next: b.dataset.next, lit: [...b.querySelectorAll('svg.is-now')].map((s) => s.dataset.symbol).sort().join(' '), ringed: [...b.querySelectorAll('svg.is-next')].map((s) => s.dataset.symbol).sort().join(' ') },
      strip: g && g.dataset.runway === 'on' ? { cue: g.dataset.cue, now: g.dataset.now, next: g.dataset.next, nowText: g.dataset.nowText } : null,
    });
  };
  window.__pvTimer = setInterval(read, 25);
})()`;
export const samplesAfter = async (page, ms) => {
  await new Promise((r) => setTimeout(r, ms));
  return JSON.parse(await page.evaluate('clearInterval(window.__pvTimer), JSON.stringify(window.__pv)'));
};
// Sample until view `key` has shown cue `last` as NOW and moved on (the test
// browser's audio clock can lag well behind real time under load), at most `capMs`.
export async function samplesThrough(page, key, last, capMs = 30000) {
  const t0 = Date.now(), seen = `window.__pv.some((s) => s.${key} && s.${key}.cue === '${last}')`, past = `window.__pv.length && (s => !s.${key} || s.${key}.cue !== '${last}')(window.__pv[window.__pv.length - 1])`;
  while (Date.now() - t0 < capMs && !(await page.evaluate(`${seen} && ${past}`))) await new Promise((r) => setTimeout(r, 250));
  return JSON.parse(await page.evaluate('clearInterval(window.__pvTimer), JSON.stringify(window.__pv)'));
}
export const countedIn = (page) => page.waitFor("document.querySelector('.panel-songs-count') && document.querySelector('.panel-songs-count').textContent.startsWith('Notes heard so far')", 10000);
