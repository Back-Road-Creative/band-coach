// Copies the built one-file app into store/app/band-coach.html so
// electron-builder's `files` list (a plain relative glob) can find it.
//
// build/build.mjs writes either ../dist/release/band-coach.html (a --release
// build: minified, debug hook off, version footer filled) or the plain
// ../dist/band-coach.html. The release file wins when both exist. With
// --require-release (what dist:appx:submission passes) the plain file is
// refused: a Store package built from it ships the dev HTML with an empty
// version footer, and nothing downstream inspects the packaged HTML.
//
// `--test` stages the file named by BC_TEST_HTML instead: the Windows TEST
// package (dist:test) gets the test page, which the Store package never does.
// An unset variable or a missing file is an error, never a fall back to
// another build. (An environment variable, not an argument: npm runs scripts
// through cmd.exe on Windows, which would not expand one in package.json.)
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const storeRoot = dirname(here);
const repoRoot = dirname(storeRoot);

const RELEASE_HTML = join(repoRoot, 'dist', 'release', 'band-coach.html');
const PLAIN_HTML = join(repoRoot, 'dist', 'band-coach.html');
const APP_DIR = join(storeRoot, 'app');
const OUT_HTML = join(APP_DIR, 'band-coach.html');

export function resolveSourceHtml({
  requireRelease = false,
  releaseHtml = RELEASE_HTML,
  plainHtml = PLAIN_HTML,
  html = null,
} = {}) {
  if (html !== null) {
    if (!html || !existsSync(html)) throw new Error('BC_TEST_HTML ("' + html + '") does not name a file; build the test page first.');
    return html;
  }
  if (existsSync(releaseHtml)) {
    return releaseHtml;
  }
  if (requireRelease) {
    throw new Error(
      releaseHtml + ' does not exist and --require-release refuses the plain build. ' +
        'Run `npm run build -- --release` at the repo root first.'
    );
  }
  if (existsSync(plainHtml)) {
    return plainHtml;
  }
  throw new Error(
    'Neither ' + releaseHtml + ' nor ' + plainHtml + ' exists. ' +
      'Run the root build (npm run build, optionally --release) first.'
  );
}

// Copies `src` to appDir/band-coach.html. A test page (`test: true`) also brings the folder named
// test-song beside it, if there is one (the Run sheet's test song, written by the preview build),
// to appDir/test-song. Any other staging removes a test-song folder left by an earlier test build in
// the same checkout; the Store package's file list names the page alone either way
// (electron-builder.json), and only the test package's adds app/test-song (apply-identity.mjs).
export function stageApp({ src, appDir = APP_DIR, test = false }) {
  mkdirSync(appDir, { recursive: true });
  copyFileSync(src, join(appDir, 'band-coach.html'));
  const songTo = join(appDir, 'test-song'), songFrom = join(dirname(src), 'test-song');
  rmSync(songTo, { recursive: true, force: true });
  const testSong = test && existsSync(songFrom);
  if (testSong) cpSync(songFrom, songTo, { recursive: true });
  return { html: join(appDir, 'band-coach.html'), testSong };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const test = process.argv.includes('--test');
  const testHtml = test ? (process.env.BC_TEST_HTML ? resolve(process.env.BC_TEST_HTML) : '') : null;
  const src = resolveSourceHtml({ requireRelease: process.argv.includes('--require-release'), html: testHtml });
  const staged = stageApp({ src, test });
  console.log('staged ' + src + ' -> ' + staged.html + (test ? (staged.testSong ? ' with its test-song folder' : ' (no test-song folder beside it)') : ''));
}
