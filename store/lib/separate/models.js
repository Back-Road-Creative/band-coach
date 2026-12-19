// The four Spleeter 4-stem models (fp16 ONNX, from Hugging Face
// Best-Practice/spleeter-4stems-onnx at revision
// 486643021f18a4d057d282fff1d11b89a30e9887), pinned by SHA-256. The hashes are
// the ones the Gap 1 spike recorded (GitHub Actions run 50497768456). Nothing
// is loaded unless it matches. No Electron, no onnxruntime: only node:fs and
// node:crypto.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const MODEL_PINS = Object.freeze({
  bass: 'ba4c4949a27222492cca49859901a873b4b71461dc48c7c5a51f93d31eb11f55',
  drums: '7ae4002e5633634674f74dc3356d5875b0da894d59ce0f60e844bb8f9cb8aa92',
  other: '3cc59116cb7195946ab9596d8ca25984d09c0f8a70db8cf85d063132f97bc61d',
  vocals: 'db47148ab1c52709ce694893f532c91abfe3edc4d46238939570e036a22878ca',
});

function modelFileName(stem) {
  if (!Object.prototype.hasOwnProperty.call(MODEL_PINS, stem)) throw new Error('unknown stem: ' + stem);
  return `${stem}.fp16.onnx`;
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    fs.createReadStream(file)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')));
  });
}

// Streams each file through SHA-256. { ok, missing: [stem], mismatch: [stem] }.
async function verifyModels(dir, pins = MODEL_PINS) {
  const missing = [];
  const mismatch = [];
  for (const stem of Object.keys(pins).sort()) {
    const file = path.join(dir, modelFileName(stem));
    let digest;
    try {
      digest = await sha256File(file);
    } catch (err) {
      if (err && err.code === 'ENOENT') { missing.push(stem); continue; }
      throw err;
    }
    if (digest !== pins[stem]) mismatch.push(stem);
  }
  return { ok: missing.length === 0 && mismatch.length === 0, missing, mismatch };
}

// Reads each file once, hashes those bytes and returns them, so the bytes the
// runtime loads are the bytes that were checked (no window to swap the file
// between the check and the load).
// { ok: true, bytes: { stem: Uint8Array } } | { ok: false, code: 'model-missing' | 'model-hash', stems }
async function readVerifiedModels(dir, pins = MODEL_PINS) {
  const bytes = {};
  const missing = [];
  const mismatch = [];
  for (const stem of Object.keys(pins).sort()) {
    let buf;
    try {
      buf = await fs.promises.readFile(path.join(dir, modelFileName(stem)));
    } catch (err) {
      if (err && err.code === 'ENOENT') { missing.push(stem); continue; }
      throw err;
    }
    if (createHash('sha256').update(buf).digest('hex') !== pins[stem]) mismatch.push(stem);
    else bytes[stem] = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  if (missing.length) return { ok: false, code: 'model-missing', stems: missing };
  if (mismatch.length) return { ok: false, code: 'model-hash', stems: mismatch };
  return { ok: true, bytes };
}

module.exports = { MODEL_PINS, modelFileName, sha256File, verifyModels, readVerifiedModels };
