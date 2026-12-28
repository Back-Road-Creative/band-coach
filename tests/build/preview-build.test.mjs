// The preview of main (`npm run preview`: build/build.mjs --preview -> dist/preview/), published
// at /band-coach/preview/ beside the live copy. Everything here is checkable without a browser;
// tests/build/preview-isolation.test.mjs drives both copies on one origin.
//
// Builds only into its own throwaway directories (see tests/build/pages.test.mjs for why).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, buildPreviewSite, buildTestApp } from '../../build/build.mjs';
import { writeTestSongStems } from '../helpers/test-song-stems.mjs';
import { buildPages } from '../../build/pages.mjs';
import { appNames } from '../../src/core/app-names.js';

const PKG = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const dirs = [];
const tmp = (p) => { const d = mkdtempSync(join(tmpdir(), p)); dirs.push(d); return d; };
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

let built;
async function preview(commit = 'abc1234') {
  if (built && built.commit === commit) return built.dir;
  const dir = await buildPages({ outDir: tmp('bc-preview-'), buildDir: tmp('bc-preview-build-'), preview: { commit } });
  built = { commit, dir };
  return dir;
}

test('the preview writes the app, its manifest, its own worker and icons, and no version.json', async () => {
  const dir = await preview();
  assert.deepEqual(readdirSync(dir).sort(), ['icon-192.png', 'icon-512-maskable.png', 'icon-512.png', 'index.html', 'manifest.webmanifest', 'sw.js']);
});

test('its manifest names it as the preview, scoped to its own folder', async () => {
  const m = JSON.parse(readFileSync(join(await preview(), 'manifest.webmanifest'), 'utf8'));
  assert.match(m.name, /Preview/);
  assert.match(m.short_name, /Preview/);
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
});

test('its page says it is a preview and of which commit, and keeps the package version', async () => {
  const html = readFileSync(join(await preview(), 'index.html'), 'utf8');
  assert.match(html, /<meta name="band-coach-preview" content="abc1234">/);
  assert.match(html, /<title>Band Coach Preview<\/title>/);
  assert.match(html, /<footer id="verFooter" aria-hidden="true">Band Coach preview of main at abc1234 · built \d{4}-\d{2}-\d{2}<\/footer>/);
  assert.match(html, new RegExp(`<meta name="band-coach-version" content="${PKG.version.replace(/\./g, '\\.')}">`));
});

test('its worker caches under the preview prefix, and a changed page gets a new cache name', async () => {
  const name = (dir) => JSON.parse(readFileSync(join(dir, 'sw.js'), 'utf8').match(/const CACHE_NAME = (".*");/)[1]);
  const a = name(await preview('abc1234'));
  const b = name(await preview('def5678'));
  assert.ok(a.startsWith(appNames(true).cachePrefix), a);
  assert.notEqual(a, b, 'main moves without a version bump, so the cache name follows the page, not the version');
});

test('the release build is unchanged by the preview flag being off', async () => {
  process.env.SOURCE_DATE_EPOCH = '1700000000';
  try {
    const a = tmp('bc-rel-a-');
    const html = readFileSync(await build({ release: true, outDir: a }), 'utf8');
    assert.doesNotMatch(html, /band-coach-preview|Band Coach Preview|preview of main/);
    const p = tmp('bc-rel-p-');
    const ph = readFileSync(await build({ release: true, outDir: p, preview: { commit: 'abc1234' } }), 'utf8');
    assert.notEqual(ph, html, 'the preview flag changes the build');
  } finally {
    delete process.env.SOURCE_DATE_EPOCH;
  }
});

// ---- The Run sheet and its test song: in the preview, beside the page, never in it.

test('the preview page carries the Run sheet and its styles; its policy lets the page fetch the test song from its own origin only', async () => {
  const html = readFileSync(join(await preview(), 'index.html'), 'utf8');
  assert.equal(html.includes('Run sheet'), true);
  assert.equal(/\.rs-sheet\s*\{/.test(html), true, 'src/ui/run-sheet.css is in the preview page');
  assert.equal(/Tom McKenzie|zenodo/.test(html), false, 'the credit and the source come from the song files, not the page');
  assert.ok(html.length < 1100000, 'no recording inside the page: it is ' + html.length + ' characters');
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
  assert.match(csp, /connect-src 'self' https:\/\/back-road-creative\.github\.io(;|$)/, 'fetch("test-song/...") is same-origin');
  assert.match(csp, /default-src 'none'/);
  assert.doesNotMatch(csp, /zenodo|media-src/, 'the page never reaches the album\'s host, and plays the recording from memory');
});

test('npm run preview adds the test song beside the page, and a song that cannot be made does not stop the build', async () => {
  const stems = tmp('bc-pv-stems-'); writeTestSongStems(stems);
  const log = [];
  const dir = await buildPreviewSite({ commit: 'abc1234', outDir: tmp('bc-pv-site-'), buildDir: tmp('bc-pv-build-'), env: { BAND_COACH_TEST_SONG_STEMS: stems }, log: (l) => log.push(l) });
  assert.deepEqual(readdirSync(dir).sort(), ['icon-192.png', 'icon-512-maskable.png', 'icon-512.png', 'index.html', 'manifest.webmanifest', 'sw.js', 'test-song']);
  assert.deepEqual(readdirSync(join(dir, 'test-song')).sort(), ['extraordinary.wav', 'song.json']);
  const m = JSON.parse(readFileSync(join(dir, 'test-song', 'song.json'), 'utf8'));
  assert.equal(m.credit, 'Extraordinary by Tom McKenzie, CC BY 4.0');
  assert.ok(log.some((l) => /^test song: Extraordinary by Tom McKenzie, CC BY 4\.0, from stems in /.test(l)), log.join('\n'));

  const quiet = [];
  const bare = await buildPreviewSite({ commit: 'abc1234', outDir: tmp('bc-pv-bare-'), buildDir: tmp('bc-pv-bare-build-'), env: { BAND_COACH_TEST_SONG: 'off' }, log: (l) => quiet.push(l) });
  assert.equal(existsSync(join(bare, 'test-song')), false);
  assert.equal(readFileSync(join(bare, 'index.html'), 'utf8').includes('<meta name="band-coach-preview" content="abc1234">'), true, 'the preview is still built');
  assert.ok(quiet.some((l) => /^::warning::built without the Run sheet test song: switched off/.test(l)), quiet.join('\n'));
});

test('--test-app writes the page for a Windows test build: the preview as one file, the test song in a folder beside it', async () => {
  const stems = tmp('bc-ta-stems-'); writeTestSongStems(stems);
  const dir = await buildTestApp({ commit: 'abc1234', outDir: tmp('bc-ta-'), buildDir: tmp('bc-ta-build-'), env: { BAND_COACH_TEST_SONG_STEMS: stems }, log: () => {} });
  assert.deepEqual(readdirSync(dir).sort(), ['band-coach.html', 'test-song']);
  assert.deepEqual(readdirSync(join(dir, 'test-song')).sort(), ['extraordinary.wav', 'song.json']);
  const html = readFileSync(join(dir, 'band-coach.html'), 'utf8');
  assert.equal(html.includes('<meta name="band-coach-preview" content="abc1234">'), true);
  assert.equal(html.includes('Run sheet'), true);
  assert.equal(/Content-Security-Policy|serviceWorker\.register/.test(html), false, 'one file, as the app loads it: no hosted-copy additions');
});
