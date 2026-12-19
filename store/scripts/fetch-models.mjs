// Downloads the four pinned Spleeter 4-stem models into store/models/ (or the
// directory given as the first argument) and checks each against its SHA-256
// pin in lib/separate/models.js. A mismatch fails and leaves nothing behind.
// store-package.yml runs it before packaging (the models ship as
// extraResources) and before the known-answer check.
//
//   node store/scripts/fetch-models.mjs [dir]
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { MODEL_PINS, modelFileName } = require('../lib/separate/models.js');

export const MODEL_REPO = 'Best-Practice/spleeter-4stems-onnx';
export const MODEL_REVISION = '486643021f18a4d057d282fff1d11b89a30e9887';
const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DIR = join(here, '..', 'models');

export function modelUrl(stem) {
  return `https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_REVISION}/${modelFileName(stem)}`;
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

export async function fetchModels({ dir = DEFAULT_DIR, pins = MODEL_PINS, fetchImpl = globalThis.fetch, log = console.log } = {}) {
  mkdirSync(dir, { recursive: true });
  const fetched = [];
  const kept = [];
  for (const stem of Object.keys(pins).sort()) {
    const file = join(dir, modelFileName(stem));
    if (existsSync(file) && sha256(readFileSync(file)) === pins[stem]) {
      kept.push(stem);
      log(`${stem}: already present, SHA-256 matches`);
      continue;
    }
    const url = modelUrl(stem);
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`${stem}: download failed with HTTP ${res.status} from ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const digest = sha256(buf);
    if (digest !== pins[stem]) {
      throw new Error(`${stem}: SHA-256 ${digest} does not match the pin ${pins[stem]}; nothing written`);
    }
    const tmp = `${file}.download`;
    try {
      writeFileSync(tmp, buf);
      renameSync(tmp, file);
    } finally {
      rmSync(tmp, { force: true });
    }
    fetched.push(stem);
    log(`${stem}: downloaded ${buf.length} bytes, SHA-256 ${digest}`);
  }
  return { fetched, kept };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fetchModels({ dir: process.argv[2] ? resolve(process.argv[2]) : DEFAULT_DIR }).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
