// store/scripts/fetch-models.mjs downloads the four pinned Spleeter models
// into store/models/ for packaging and the known-answer check. huggingface.co
// is not reachable from every machine that runs the tests, so fetch is
// injected here; CI's store-package workflow runs it for real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchModels, modelUrl, MODEL_REVISION } from '../../store/scripts/fetch-models.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const bodies = { drums: 'DRUMS', bass: 'BASS', vocals: 'VOCALS', other: 'OTHER' };
const pins = Object.fromEntries(Object.entries(bodies).map(([k, v]) => [k, sha(v)]));

function fakeFetch(served, seen = []) {
  return async (url) => {
    seen.push(url);
    const stem = Object.keys(served).find((s) => url.endsWith(`/${s}.fp16.onnx`));
    if (!stem) return new Response('nope', { status: 404 });
    return new Response(served[stem], { status: 200 });
  };
}

test('URLs are pinned to the Hugging Face revision, never "main"', () => {
  assert.equal(MODEL_REVISION, '486643021f18a4d057d282fff1d11b89a30e9887');
  assert.equal(
    modelUrl('drums'),
    'https://huggingface.co/Best-Practice/spleeter-4stems-onnx/resolve/486643021f18a4d057d282fff1d11b89a30e9887/drums.fp16.onnx',
  );
});

test('downloads all four, checks each hash, and writes <stem>.fp16.onnx', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bc-fetch-'));
  const seen = [];
  const r = await fetchModels({ dir, pins, fetchImpl: fakeFetch(bodies, seen), log: () => {} });
  assert.deepEqual(r.fetched.sort(), ['bass', 'drums', 'other', 'vocals']);
  assert.equal(seen.length, 4);
  for (const [stem, body] of Object.entries(bodies)) assert.equal(readFileSync(join(dir, `${stem}.fp16.onnx`), 'utf8'), body);
});

test('a file already present with the right hash is not downloaded again', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bc-fetch-'));
  writeFileSync(join(dir, 'drums.fp16.onnx'), 'DRUMS');
  const seen = [];
  const r = await fetchModels({ dir, pins, fetchImpl: fakeFetch(bodies, seen), log: () => {} });
  assert.deepEqual(r.kept, ['drums']);
  assert.equal(seen.length, 3);
});

test('a hash mismatch fails and leaves no file behind', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bc-fetch-'));
  await assert.rejects(
    fetchModels({ dir, pins, fetchImpl: fakeFetch({ ...bodies, vocals: 'SWAPPED' }), log: () => {} }),
    /vocals.*SHA-256/,
  );
  assert.equal(existsSync(join(dir, 'vocals.fp16.onnx')), false);
  assert.deepEqual(readdirSync(dir).filter((f) => f.includes('vocals')), []);
});

test('a stale local file with the wrong hash is replaced, not trusted', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bc-fetch-'));
  writeFileSync(join(dir, 'bass.fp16.onnx'), 'OLD');
  const r = await fetchModels({ dir, pins, fetchImpl: fakeFetch(bodies), log: () => {} });
  assert.ok(r.fetched.includes('bass'));
  assert.equal(readFileSync(join(dir, 'bass.fp16.onnx'), 'utf8'), 'BASS');
});

test('an HTTP error fails with the status', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bc-fetch-'));
  await assert.rejects(fetchModels({ dir, pins, fetchImpl: fakeFetch({}), log: () => {} }), /404/);
});

test('store/models/ is ignored by git', () => {
  const ignore = readFileSync(new URL('../../store/.gitignore', import.meta.url), 'utf8');
  assert.match(ignore, /^models\/$/m);
});
