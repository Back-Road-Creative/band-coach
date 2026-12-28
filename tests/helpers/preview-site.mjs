// A preview build served from a loopback address, the way GitHub Pages serves /band-coach/preview/,
// with the Run sheet's test song beside it when asked for. The song is the made-up stand-in
// (tests/helpers/test-song-stems.mjs): no test downloads the real one.
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { createServer } from 'node:http';
import { buildPages } from '../../build/pages.mjs';
import { addTestSong } from '../../build/test-song.mjs';
import { writeTestSongStems } from './test-song-stems.mjs';

const TYPES = { '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav' };

// { base, dir, requests, close }. `song: false` publishes the preview without a test song.
export async function servePreview({ song = true, commit = 'abc1234' } = {}) {
  const made = [];
  const tmp = (p) => { const d = mkdtempSync(join(tmpdir(), p)); made.push(d); return d; };
  const dir = await buildPages({ outDir: tmp('bc-rs-site-'), buildDir: tmp('bc-rs-build-'), preview: { commit } });
  if (song) {
    const stems = tmp('bc-rs-stems-');
    writeTestSongStems(stems);
    const r = await addTestSong({ outDir: join(dir, 'test-song'), env: { BAND_COACH_TEST_SONG_STEMS: stems }, log: () => {} });
    if (!r.ok) throw new Error('the stand-in test song was not made: ' + r.reason);
  }
  const requests = [];
  const server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    requests.push(p);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(dir, p));
    if (!file.startsWith(dir)) { res.writeHead(403); res.end(); return; }
    try {
      const data = readFileSync(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return {
    base: `http://127.0.0.1:${server.address().port}/`, dir, requests,
    close: () => new Promise((r) => { server.closeAllConnections(); server.close(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); r(); }); }),
  };
}
