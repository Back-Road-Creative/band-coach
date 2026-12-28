// usage: node probe.mjs <repo> <n>
import { pathToFileURL } from 'node:url';
const repo = process.argv[2], n = +process.argv[3] || 5;
const H = await import(pathToFileURL(repo + '/tests/helpers/drum-play.mjs'));
const { CUES, GM_NOTE, H4, btn, openDrumSong, toTurn, countedIn } = H;
const hit = (...pieces) => `(${pieces.map((p) => `window.__coach.songsNote(${GM_NOTE[p]}, true)`).join(', ')})`;
const out = [];
for (let i = 0; i < n; i++) {
  const after = []; const t = { after: (f) => after.push(f) };
  const page = await openDrumSong(t, { mode: 'rehearse', midi: true });
  await toTurn(page);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await countedIn(page);
  for (const pieces of CUES) await page.evaluate(hit(...pieces));
  await page.evaluate(`${btn('Stop and check')}.click()`);
  await page.waitFor(`!(${H4}).startsWith('Play the drums in order')`, 8000);
  await toTurn(page);
  // in-page: at the first instant the count line says listening began, stamp the note and read the mark
  await page.evaluate(`(() => { window.__probe = null; const iv = setInterval(() => { const c = document.querySelector('.panel-songs-count'); if (c && c.textContent.startsWith('Notes heard so far')) { clearInterval(iv); const lag = window.__coach.audioNow() - window.__coach.songsRecordStart(); ${CUES[0].map((p) => `window.__coach.songsNoteAt(${GM_NOTE[p]}, 0, true)`).join('; ')}; window.__probe = { lag, last: (document.querySelector('.panel-songs-mark-last') || {}).textContent || '' }; setTimeout(() => { window.__probe.later = (document.querySelector('.panel-songs-mark-last') || {}).textContent || ''; }, 200); } }, 1); })()`);
  await page.evaluate(`${btn('Your turn')}.click()`);
  await page.waitFor('window.__probe && window.__probe.later !== undefined', 15000);
  out.push(JSON.parse(await page.evaluate('JSON.stringify(window.__probe)')));
  for (const f of after) await f();
}
console.log(JSON.stringify(out));
const neg = out.filter((o) => o.lag < 0);
console.log(`runs ${out.length}; audio clock behind the try's start when listening began: ${neg.length}; of those marked Extra at once: ${neg.filter((o) => o.last === 'Extra').length}; Extra with clock not behind: ${out.filter((o) => o.lag >= 0 && o.last === 'Extra').length}`);
