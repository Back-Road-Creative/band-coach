// The Windows TEST package (band-coach-windows-test.zip) is packaged from a
// preview build, which carries the test-only screens; the Store package never
// is. store/scripts/assert-no-test-screens.mjs is the check the store-package
// workflow runs on the Store package before upload, and with --expect-present
// on the test package. This builds the real release and preview pages and
// checks the script tells them apart, also when the page sits inside a larger
// file the way it does in app.asar.
//
// Builds only into its own throwaway directories (see tests/build/pages.test.mjs for why).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../../build/build.mjs';
import { check, findTestScreens, TEST_BUILD_MARKERS } from '../../store/scripts/assert-no-test-screens.mjs';
import { resolveSourceHtml } from '../../store/scripts/prepare-app.mjs';

const SCRIPT = fileURLToPath(new URL('../../store/scripts/assert-no-test-screens.mjs', import.meta.url));
const dirs = [];
const tmp = (p) => { const d = mkdtempSync(join(tmpdir(), p)); dirs.push(d); return d; };
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

let pages;
async function built() {
  if (!pages) {
    pages = {
      release: await build({ release: true, outDir: tmp('bc-ts-release-') }),
      preview: await build({ release: true, outDir: tmp('bc-ts-preview-'), preview: { commit: 'abc1234' } }),
    };
  }
  return pages;
}

test('the release page carries no test-build marker; the preview page carries every one', async () => {
  const { release, preview } = await built();
  assert.deepEqual(findTestScreens(readFileSync(release)), []);
  assert.deepEqual(findTestScreens(readFileSync(preview)), [...TEST_BUILD_MARKERS]);
});

test('the Store check passes the release page and refuses the preview page, also inside a larger file', async () => {
  const { release, preview } = await built();
  assert.doesNotThrow(() => check([release]));
  assert.throws(() => check([preview]), /test-only screens.*never go to the Store/);
  const asar = join(tmp('bc-ts-asar-'), 'app.asar');
  writeFileSync(asar, Buffer.concat([Buffer.alloc(4096, 1), readFileSync(preview), Buffer.alloc(4096, 2)]));
  assert.throws(() => check([release, asar]), /app\.asar carries the test-only screens/);
});

test('--expect-present is the opposite check, for the test package', async () => {
  const { release, preview } = await built();
  assert.doesNotThrow(() => check([preview], { expectPresent: true }));
  assert.throws(() => check([release], { expectPresent: true }), /meant to be a test build but lacks/);
});

test('from the command line: exit 0 or 1, and no file is an error', async () => {
  const { release, preview } = await built();
  assert.equal(spawnSync(process.execPath, [SCRIPT, release]).status, 0);
  assert.equal(spawnSync(process.execPath, [SCRIPT, preview]).status, 1);
  assert.equal(spawnSync(process.execPath, [SCRIPT, '--expect-present', preview]).status, 0);
  assert.equal(spawnSync(process.execPath, [SCRIPT]).status, 1);
});

test('prepare-app --test stages only the named file, and never falls back to another build', async () => {
  const { release, preview } = await built();
  assert.equal(resolveSourceHtml({ html: preview, releaseHtml: release }), preview);
  assert.throws(() => resolveSourceHtml({ html: '', releaseHtml: release }), /BC_TEST_HTML/);
  assert.throws(() => resolveSourceHtml({ html: join(tmp('bc-ts-none-'), 'missing.html'), releaseHtml: release }), /does not name a file/);
  // Without it, nothing changes: the release file, as before.
  assert.equal(resolveSourceHtml({ releaseHtml: release, requireRelease: true }), release);
});

// The Run sheet's test song (a folder named test-song beside the test page, written by the
// preview build) goes into the TEST package's app folder beside the page, and nowhere else.
test('staging a test page takes the test-song folder beside it; staging the Store page removes one left behind', async () => {
  const { stageApp } = await import('../../store/scripts/prepare-app.mjs');
  const { existsSync, mkdirSync } = await import('node:fs');
  const { release, preview } = await built();
  const from = tmp('bc-ts-testapp-'), appDir = join(tmp('bc-ts-app-'), 'app');
  writeFileSync(join(from, 'band-coach.html'), readFileSync(preview));
  mkdirSync(join(from, 'test-song'));
  writeFileSync(join(from, 'test-song', 'song.json'), '{}');
  writeFileSync(join(from, 'test-song', 'extraordinary.wav'), 'RIFF');
  const staged = stageApp({ src: join(from, 'band-coach.html'), appDir, test: true });
  assert.equal(staged.testSong, true);
  assert.deepEqual(readFileSync(join(appDir, 'band-coach.html')), readFileSync(preview));
  assert.equal(readFileSync(join(appDir, 'test-song', 'song.json'), 'utf8'), '{}');
  assert.ok(existsSync(join(appDir, 'test-song', 'extraordinary.wav')));
  // The same checkout then stages the Store page: the song must not stay.
  const store = stageApp({ src: release, appDir, test: false });
  assert.equal(store.testSong, false);
  assert.equal(existsSync(join(appDir, 'test-song')), false);
  assert.deepEqual(readFileSync(join(appDir, 'band-coach.html')), readFileSync(release));
  // A test page with no song beside it is staged alone.
  assert.equal(stageApp({ src: preview, appDir, test: true }).testSong, false);
});

test('only the test package\'s file list takes app/test-song; the Store package\'s list is the page alone', async () => {
  const { applyIdentity, applyTestIdentity } = await import('../../store/scripts/apply-identity.mjs');
  const storeFiles = applyIdentity({}, { rootVersion: '1.2.3' }).config.files;
  assert.ok(storeFiles.includes('app/band-coach.html'));
  assert.ok(!storeFiles.some((f) => /test-song|app\/\*\*|^app$|^app\/$/.test(f)), 'the Store package lists the page by name, never the folder');
  assert.ok(applyTestIdentity({}, { rootVersion: '1.2.3' }).config.files.includes('app/test-song/**'));
});
