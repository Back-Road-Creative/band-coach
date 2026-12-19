// store/lib/separate/models.js: the four Spleeter model files, pinned by
// SHA-256. A file that is missing or does not match is reported, never loaded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { MODEL_PINS, modelFileName, verifyModels, readVerifiedModels, sha256File } = require('../../store/lib/separate/models.js');

const sha = (b) => createHash('sha256').update(b).digest('hex');

test('the pins are the four fp16 models from the spike run, by full SHA-256', () => {
  assert.deepEqual(MODEL_PINS, {
    bass: 'ba4c4949a27222492cca49859901a873b4b71461dc48c7c5a51f93d31eb11f55',
    drums: '7ae4002e5633634674f74dc3356d5875b0da894d59ce0f60e844bb8f9cb8aa92',
    other: '3cc59116cb7195946ab9596d8ca25984d09c0f8a70db8cf85d063132f97bc61d',
    vocals: 'db47148ab1c52709ce694893f532c91abfe3edc4d46238939570e036a22878ca',
  });
  assert.ok(Object.isFrozen(MODEL_PINS));
});

test('file names are <stem>.fp16.onnx', () => {
  assert.equal(modelFileName('drums'), 'drums.fp16.onnx');
  assert.throws(() => modelFileName('../drums'), /stem/);
});

function fixture(contents) {
  const dir = mkdtempSync(join(tmpdir(), 'bc-models-'));
  const pins = {};
  for (const [stem, body] of Object.entries(contents)) {
    if (body !== null) writeFileSync(join(dir, `${stem}.fp16.onnx`), body);
    pins[stem] = sha(body ?? 'absent');
  }
  return { dir, pins };
}

test('sha256File streams a file through SHA-256', async () => {
  const { dir } = fixture({ drums: Buffer.alloc(3 * 1024 * 1024, 7) });
  assert.equal(await sha256File(join(dir, 'drums.fp16.onnx')), sha(Buffer.alloc(3 * 1024 * 1024, 7)));
});

test('verifyModels passes when every file matches its pin', async () => {
  const { dir, pins } = fixture({ drums: 'd', bass: 'b', vocals: 'v', other: 'o' });
  const r = await verifyModels(dir, pins);
  assert.equal(r.ok, true);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.mismatch, []);
});

test('verifyModels reports missing and mismatched files separately', async () => {
  const { dir, pins } = fixture({ drums: 'd', bass: null, vocals: 'v', other: 'o' });
  writeFileSync(join(dir, 'vocals.fp16.onnx'), 'tampered');
  const r = await verifyModels(dir, pins);
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing, ['bass']);
  assert.deepEqual(r.mismatch, ['vocals']);
});

test('verifyModels defaults to the pinned hashes (a wrong file fails)', async () => {
  const { dir } = fixture({ drums: 'd', bass: 'b', vocals: 'v', other: 'o' });
  const r = await verifyModels(dir);
  assert.equal(r.ok, false);
  assert.deepEqual(r.mismatch.sort(), ['bass', 'drums', 'other', 'vocals']);
});

test('readVerifiedModels returns the bytes it hashed, so nothing can change between check and load', async () => {
  const { dir, pins } = fixture({ drums: 'd', bass: 'b', vocals: 'v', other: 'o' });
  const r = await readVerifiedModels(dir, pins);
  assert.equal(r.ok, true);
  assert.equal(Buffer.from(r.bytes.drums).toString(), 'd');
  assert.ok(r.bytes.other instanceof Uint8Array);
});

test('readVerifiedModels answers model-missing before model-hash', async () => {
  const missing = fixture({ drums: 'd', bass: null, vocals: 'v', other: 'o' });
  assert.deepEqual(await readVerifiedModels(missing.dir, missing.pins), { ok: false, code: 'model-missing', stems: ['bass'] });
  const wrong = fixture({ drums: 'd', bass: 'b', vocals: 'v', other: 'o' });
  writeFileSync(join(wrong.dir, 'other.fp16.onnx'), 'x');
  assert.deepEqual(await readVerifiedModels(wrong.dir, wrong.pins), { ok: false, code: 'model-hash', stems: ['other'] });
});
