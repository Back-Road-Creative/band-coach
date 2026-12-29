// Drives the PACKAGED Windows test build (its app.asar, over file://) the way the owner will: opens
// the Run sheet, presses "Load test song", waits until the Ready check says it is loaded, then opens
// it and waits for the lesson with its backing track. A page opened from a file may be refused its
// neighbouring files, so that the browser preview can load the song proves nothing here.
//
// Uses Chromium's own remote debugging port with a throwaway data folder; the app has no hook for
// this. Needs Node 22 (WebSocket). Used by the store-package workflow on the test package only.
//
//   node store/scripts/check-test-song.mjs "<path to Band Coach Test.exe>"
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const exe = process.argv[2], PORT = 9333, LIMIT_MS = 180000, started = Date.now();
if (!exe) { console.error('usage: node store/scripts/check-test-song.mjs <exe>'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'bc-song-'))}`, ...(process.env.BC_EXTRA_ARGS || '').split(' ').filter(Boolean)], { stdio: 'ignore' });
let failed = null;
child.on('error', (e) => { failed = e; });

try {
  let target = null;
  while (!target) {
    if (failed) throw failed;
    if (child.exitCode !== null) throw new Error('the app exited with ' + child.exitCode);
    if (Date.now() - started > 60000) throw new Error('no page answered on the debugging port in 60 s');
    await sleep(500);
    target = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page' && t.url.startsWith('file:')), () => null);
  }
  console.log('page: ' + target.url);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('could not attach to the page')); });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } };
  const evaluate = async (expression) => {
    const d = await new Promise((resolve) => { waiting.set(++id, resolve); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } })); });
    if (d.error || d.result.exceptionDetails) throw new Error(JSON.stringify(d.error || d.result.exceptionDetails));
    return d.result.result.value;
  };
  const songLine = "(document.getElementById('runSheetReady-song') || {}).textContent || ''";
  const until = async (what, expression) => {
    while (!(await evaluate(`!!(${expression})`))) {
      if (Date.now() - started > LIMIT_MS) throw new Error(`${what}: not within ${LIMIT_MS / 1000} s. The test song line reads: "${await evaluate(songLine)}"`);
      await sleep(250);
    }
    console.log('ok: ' + what);
  };
  await until('the Run sheet button is there', "document.getElementById('runSheetBtn')");
  await evaluate("document.getElementById('runSheetBtn').click()");
  await until('the test song was found beside the page', "document.getElementById('runSheetLoadSong')");
  await evaluate("document.getElementById('runSheetLoadSong').click()");
  await until('the test song is loaded', "document.getElementById('runSheetOpenSong')");
  console.log(await evaluate(songLine));
  await evaluate("document.getElementById('runSheetOpenSong').click()");
  await until('it opens as a lesson with its backing track', "/Backing track: Extraordinary/.test(document.getElementById('panelHost').textContent)");
  ws.close();
} catch (err) {
  console.error('test song check failed: ' + err.message);
  process.exitCode = 1;
} finally {
  child.kill();
  setTimeout(() => process.exit(), 2000).unref();
}
