// Fails when a file that goes to the Store is a preview build: the build with
// the __PREVIEW__ flag (build/build.mjs --preview), which carries the test-only
// screens (the Run sheet, the Ready check and the test song) and goes only to
// the preview of main and the Windows TEST package. The
// store-package workflow runs it on the staged page and on the packaged
// app.asar before the submission .appx is uploaded, on every event. With
// --expect-present it checks the opposite, for the test package: a test build
// that quietly came out without its test screens would be a wasted hand check.
//
// A plain byte search: app.asar stores its files uncompressed. The marker is the
// name of the <meta name="band-coach-preview"> tag a preview build stamps into
// the page; tests/build/store-test-screens.test.mjs builds a release and a
// preview and checks it is in the one and not in the other.
//
//   node store/scripts/assert-no-test-screens.mjs <file> [<file> ...]
//   node store/scripts/assert-no-test-screens.mjs --expect-present <file> [...]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TEST_BUILD_MARKERS = Object.freeze(['band-coach-preview']);

export function findTestScreens(bytes, markers = TEST_BUILD_MARKERS) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  return markers.filter((m) => buf.includes(Buffer.from(m, 'utf8')));
}

export function check(files, { expectPresent = false, read = readFileSync, markers = TEST_BUILD_MARKERS } = {}) {
  if (!files.length) throw new Error('no file given');
  for (const file of files) {
    const found = findTestScreens(read(file), markers);
    if (expectPresent && found.length !== markers.length) {
      throw new Error(`${file} is meant to be a test build but lacks ${markers.filter((m) => !found.includes(m)).join(', ')}`);
    }
    if (!expectPresent && found.length) {
      throw new Error(`${file} carries the test-only screens (${found.join(', ')}); it must never go to the Store`);
    }
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2), expectPresent = args.includes('--expect-present');
  const files = args.filter((a) => a !== '--expect-present');
  try {
    check(files, { expectPresent });
    console.log((expectPresent ? 'test screens present in: ' : 'no test-only screens in: ') + files.join(', '));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
