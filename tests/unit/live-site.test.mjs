// build/live-site.mjs: the checks pages.yml runs on the site it is about to publish.
//   - The live part must be the release: its index.html, with the phone-copy additions taken back
//     out, is byte for byte the release's published band-coach.html, and its version.json and
//     sw.js name the release's version.
//   - The preview part must be a preview build: its own label, its own cache prefix, no version.json.
//   - On a push to main the live part must also be what is live now, file for file, so a main push
//     can never change the live site; a version.json that already reads the release is kept as is.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { createServer } from 'node:http';
import { writePagesFiles } from '../../build/pages.mjs';
import { releaseHtmlFromPagesIndex, checkLiveSite, checkPreview, sameAsLive, LIVE_FILES } from '../../build/live-site.mjs';

const dirs = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'bc-live-site-')); dirs.push(d); return d; };
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

// A release file shaped like the real one: scripts in the body, and a second </head></body>
// inside a script string (the printable report), which the strip must leave alone.
const RELEASE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="band-coach-version" content="1.2.3"><title>Band Coach</title><style>a{color:red}</style></head><body style="margin:0"><p>x</p>'
  + '<script>var r = "<html><head><title>r</title></head><body>"; var s = "</body>";</script></body></html>';
const PREVIEW_RELEASE = RELEASE.replace('<title>Band Coach</title>', '<title>Band Coach Preview</title><meta name="band-coach-preview" content="abc1234">');

async function site({ version = '1.2.3', release = RELEASE } = {}) {
  const dir = tmp();
  await writePagesFiles({ releaseHtml: release, version, outDir: dir });
  await writePagesFiles({ releaseHtml: PREVIEW_RELEASE, version, outDir: join(dir, 'preview'), preview: true });
  const asset = join(tmp(), 'band-coach.html');
  writeFileSync(asset, RELEASE);
  return { dir, asset };
}

test('taking the phone-copy additions back out of index.html gives the release file exactly', async () => {
  const { dir } = await site();
  const index = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.notEqual(index, RELEASE);
  assert.equal(releaseHtmlFromPagesIndex(index), RELEASE);
});

test('a live part built from the release passes', async () => {
  const { dir, asset } = await site();
  assert.deepEqual(checkLiveSite({ siteDir: dir, assetFile: asset, tag: 'v1.2.3' }), []);
});

test('one changed byte in the page, a wrong version.json or a wrong worker fails it', async () => {
  const a = await site({ release: RELEASE.replace('<p>x</p>', '<p>y</p>') });
  assert.match(checkLiveSite({ siteDir: a.dir, assetFile: a.asset, tag: 'v1.2.3' }).join('\n'), /index\.html is not the published band-coach\.html/);
  const b = await site({ version: '1.2.4' });
  const problems = checkLiveSite({ siteDir: b.dir, assetFile: b.asset, tag: 'v1.2.3' }).join('\n');
  assert.match(problems, /version\.json reads 1\.2\.4, not 1\.2\.3/);
  assert.match(problems, /sw\.js/);
  assert.match(checkLiveSite({ siteDir: b.dir, assetFile: b.asset, tag: 'main' }).join('\n'), /not a release tag/);
});

test('the preview part must be a preview build with its own cache and no version.json', async () => {
  const { dir } = await site();
  assert.deepEqual(checkPreview({ previewDir: join(dir, 'preview') }), []);
  const wrong = tmp();
  await writePagesFiles({ releaseHtml: RELEASE, version: '1.2.3', outDir: wrong });
  const p = checkPreview({ previewDir: wrong }).join('\n');
  assert.match(p, /band-coach-preview/);
  assert.match(p, /version\.json/);
  assert.match(p, /bcpreview-pages-/);
});

function serve(dir) {
  const server = createServer((req, res) => {
    let body;
    try { body = readFileSync(join(dir, req.url.replace(/^\/band-coach\//, '') || 'index.html')); } catch { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': extname(req.url) === '.json' ? 'application/json' : 'text/plain' });
    res.end(body);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

test('main push: a live part equal to what is live passes, and keeps the live version.json', async () => {
  const { dir } = await site();
  const live = tmp();
  for (const f of LIVE_FILES) cpSync(join(dir, f), join(live, f));
  writeFileSync(join(live, 'version.json'), JSON.stringify({ version: '1.2.3', released: '2026-11-08T12:06:01.372Z' }) + '\n');
  const server = await serve(live);
  after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}/band-coach/`;
  const r = await sameAsLive({ siteDir: dir, baseUrl: base, tag: 'v1.2.3', attempts: 1 });
  assert.deepEqual(r.problems, []);
  assert.equal(readFileSync(join(dir, 'version.json'), 'utf8'), readFileSync(join(live, 'version.json'), 'utf8'), 'the live version.json is published unchanged');
});

test('main push: a live part that differs from what is live, or a live site on another version, is refused', async () => {
  const { dir } = await site();
  const live = tmp();
  for (const f of LIVE_FILES) cpSync(join(dir, f), join(live, f));
  writeFileSync(join(live, 'version.json'), JSON.stringify({ version: '1.2.3' }));
  writeFileSync(join(live, 'sw.js'), 'changed');
  const server = await serve(live);
  after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}/band-coach/`;
  assert.match((await sameAsLive({ siteDir: dir, baseUrl: base, tag: 'v1.2.3', attempts: 1 })).problems.join('\n'), /sw\.js differs from the live one/);
  writeFileSync(join(live, 'version.json'), JSON.stringify({ version: '1.2.2' }));
  const other = (await sameAsLive({ siteDir: dir, baseUrl: base, tag: 'v1.2.3', attempts: 1 })).problems.join('\n');
  assert.match(other, /live site reads 1\.2\.2/);
  assert.match(other, /Run workflow/);
});

test('main push: a live site that cannot be read is a refusal, not a pass', async () => {
  const { dir } = await site();
  const r = await sameAsLive({ siteDir: dir, baseUrl: 'http://127.0.0.1:9/band-coach/', tag: 'v1.2.3', attempts: 1 });
  assert.match(r.problems.join('\n'), /could not read/);
});

test('the live file list is everything the phone copy writes', async () => {
  const { PRECACHE_FILES, WRITTEN_FILES } = await import('../../build/pages.mjs');
  assert.deepEqual([...LIVE_FILES].sort(), [...new Set([...PRECACHE_FILES, ...WRITTEN_FILES, 'sw.js'])].filter((f) => f !== 'version.json').sort());
});
