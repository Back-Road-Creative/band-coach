// The Run sheet, its Ready check and the test song exist in a preview or test build only. The
// file a learner downloads (dist/release/band-coach.html) must carry none of it: no code, no
// words, no styles, no test-song name, credit or address.
//
// Three proofs:
//   1. none of the Run sheet's own strings is in the release file (and every one of them is in a
//      preview build, so the list is not checking for words that are nowhere);
//   2. the release bundle is the same, byte for byte, as a bundle of the app with the Run sheet's
//      import and its one call cut out of src/app.js. Names are kept for that comparison: the
//      minifier hands out short names by counting, and an import it later drops still shifts them;
//   3. the release file is the size it would be without the Run sheet.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuild } from 'esbuild';
import { build } from '../../build/build.mjs';
import { ROWS } from '../../src/core/run-sheet.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const RELEASE = join(root, 'dist', 'release', 'band-coach.html');
const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

const css = readFileSync(join(root, 'src', 'ui', 'run-sheet.css'), 'utf8');
const NEVER = [
  'Run sheet', 'runSheet', '.runsheet', 'Ready check', 'Copy results', 'Load test song', 'Use the test recording',
  'test-song', 'song.json', 'the test song', 'Test song', 'Stand-in sound',
  'real-use results', 'Hi-hat pedal sent', 'Saved pads', 'Pass when',
  ...ROWS.map((r) => r.name), ...ROWS.map((r) => r.step),
  ...new Set(css.match(/\.rs-[a-z-]+/g)),
];

test('the release file carries none of the Run sheet or the test song', async () => {
  const release = readFileSync(RELEASE, 'utf8');
  const dir = mkdtempSync(join(tmpdir(), 'bc-rs-preview-')); dirs.push(dir);
  const preview = readFileSync(await build({ release: true, outDir: dir, preview: { commit: 'abc1234' } }), 'utf8');
  assert.ok(NEVER.length > 40, 'the list is ' + NEVER.length + ' strings');
  // The minifier writes an apostrophe inside a string its own way; compare without them.
  const flat = (s) => s.replace(/\\?['"`]/g, '');
  const rel = flat(release), pre = flat(preview);
  const missingFromPreview = NEVER.filter((s) => !pre.includes(flat(s)));
  assert.deepEqual(missingFromPreview, [], 'every string checked for is really part of a preview build');
  // Not in a preview page either (they are in the song's own files), and never in a release.
  const leaked = [...NEVER, 'mountRunSheet', 'extraordinary.wav', 'zenodo', '19683001', 'Extraordinary', 'Tom McKenzie', 'CC BY 4.0'].filter((s) => rel.includes(flat(s)));
  assert.deepEqual(leaked, [], 'in the release file: ' + leaked.join(' | '));
});

const HOOK_IMPORT = /^import \{ mountRunSheet \} from '\.\/ui\/run-sheet\.js';\n/m;
const HOOK_CALL = /^ *if \(typeof __PREVIEW__ !== 'undefined' && __PREVIEW__ === true\) mountRunSheet\(.*\);\n/m;

test('a release bundle is the bundle of the app with the Run sheet cut out', async () => {
  const appJs = join(root, 'src', 'app.js'), src = readFileSync(appJs, 'utf8');
  assert.match(src, HOOK_IMPORT);
  assert.match(src, HOOK_CALL);
  assert.equal(src.match(/mountRunSheet/g).length, 2, 'the app names the Run sheet in its import and its one call, nowhere else');
  const bundle = async (cut) => (await esbuild({
    entryPoints: [appJs], bundle: true, format: 'iife', target: 'es2020', write: false,
    minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false,
    define: { __DEBUG_HOOK__: 'false', __PREVIEW__: 'false' },
    plugins: cut ? [{ name: 'cut-run-sheet', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]app\.js$/ }, () => ({ contents: src.replace(HOOK_IMPORT, '').replace(HOOK_CALL, ''), loader: 'js' })); } }] : [],
  })).outputFiles[0].text;
  const withIt = await bundle(false), without = await bundle(true);
  assert.ok(without.length > 500000);
  assert.equal(withIt.length, without.length, 'the Run sheet adds ' + (withIt.length - without.length) + ' bytes to a release bundle');
  assert.ok(withIt === without, 'the release bundle differs from the app without the Run sheet');
});

test('the release file is the size it is without the Run sheet', async () => {
  const appJs = join(root, 'src', 'app.js'), src = readFileSync(appJs, 'utf8');
  const size = async (cut) => (await esbuild({
    entryPoints: [appJs], bundle: true, format: 'iife', target: 'es2020', write: false, minify: true,
    define: { __DEBUG_HOOK__: 'false', __PREVIEW__: 'false' },
    plugins: cut ? [{ name: 'cut-run-sheet', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]app\.js$/ }, () => ({ contents: src.replace(HOOK_IMPORT, '').replace(HOOK_CALL, ''), loader: 'js' })); } }] : [],
  })).outputFiles[0].text.length;
  assert.equal(await size(false), await size(true));
});
