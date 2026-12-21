// The preview of main (`npm run preview`: build/build.mjs --preview -> dist/preview/), published
// at /band-coach/preview/ beside the live copy. Everything here is checkable without a browser;
// tests/build/preview-isolation.test.mjs drives both copies on one origin.
//
// Builds only into its own throwaway directories (see tests/build/pages.test.mjs for why).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../../build/build.mjs';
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
