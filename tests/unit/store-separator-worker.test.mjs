// store/separator-worker.js: the Electron utility process that runs the
// separation. Its core (createSeparatorWorker) is plain Node, so it runs here
// twice: against a fake runtime (always), and end to end on the real
// onnxruntime-node with a tiny model of the same I/O shape (skipped when
// store/node_modules has no onnxruntime-node, e.g. the root-only CI install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tinySeparatorModel } from './store-tiny-onnx.mjs';

const require = createRequire(import.meta.url);
const { createSeparatorWorker } = require('../../store/separator-worker.js');
const STEMS = ['drums', 'bass', 'vocals', 'other'];
const sha = (b) => createHash('sha256').update(b).digest('hex');

function modelDir(bodies) {
  const dir = mkdtempSync(join(tmpdir(), 'bc-worker-'));
  const pins = {};
  for (const [stem, body] of Object.entries(bodies)) {
    if (body !== null) writeFileSync(join(dir, `${stem}.fp16.onnx`), body);
    pins[stem] = sha(body ?? 'absent');
  }
  return { dir, pins };
}

function audio(n) {
  const l = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < n; i++) { l[i] = Math.sin(i * 0.02) * 0.5; r[i] = Math.sin(i * 0.005 + 1) * 0.4 + ((i * 7919) % 101) / 1010; }
  return { l, r };
}

// A stand-in for onnxruntime-node: InferenceSession.create(bytes) and
// session.run({ x }) -> { y }, with y = |x| * (1 + stem index).
function fakeOrt(log) {
  class Tensor { constructor(type, data, dims) { Object.assign(this, { type, data, dims }); } }
  return {
    Tensor,
    InferenceSession: {
      async create(bytes, opts) {
        const name = Buffer.from(bytes).toString();
        log.push({ create: name, opts });
        const gain = 1 + STEMS.indexOf(name);
        return {
          inputNames: ['x'], outputNames: ['y'],
          async run(feeds) {
            log.push({ run: name, dims: feeds.x.dims });
            const y = new Float32Array(feeds.x.data.length);
            for (let i = 0; i < y.length; i++) y[i] = Math.abs(feeds.x.data[i]) * gain;
            return { y: { data: y } };
          },
        };
      },
    },
  };
}

function run(worker, msg) {
  return worker.handle(msg);
}

function residualDb(a, b, ref) {
  let num = 0, den = 0;
  for (let i = 0; i < ref.length; i++) { const d = a[i] + b[i] - ref[i]; num += d * d; den += ref[i] * ref[i]; }
  return 10 * Math.log10(num / den + 1e-30);
}

test('a missing model file is refused with model-missing and nothing is loaded', async () => {
  const log = [], posted = [];
  const { dir, pins } = modelDir({ drums: 'drums', bass: null, vocals: 'vocals', other: 'other' });
  const w = createSeparatorWorker({ loadOrt: () => fakeOrt(log), pins, post: (m) => posted.push(m) });
  const { l, r } = audio(1000);
  await run(w, { type: 'start', id: 1, modelDir: dir, left: l.buffer, right: r.buffer, mute: ['drums'], wantMuted: false });
  assert.deepEqual(posted.at(-1), { type: 'result', id: 1, ok: false, code: 'model-missing' });
  assert.equal(log.length, 0);
});

test('a model that does not match its pin is refused with model-hash and nothing is loaded', async () => {
  const log = [], posted = [];
  const { dir, pins } = modelDir({ drums: 'drums', bass: 'bass', vocals: 'vocals', other: 'other' });
  writeFileSync(join(dir, 'other.fp16.onnx'), 'tampered');
  const w = createSeparatorWorker({ loadOrt: () => fakeOrt(log), pins, post: (m) => posted.push(m) });
  const { l, r } = audio(1000);
  await run(w, { type: 'start', id: 2, modelDir: dir, left: l.buffer, right: r.buffer, mute: ['drums'], wantMuted: false });
  assert.deepEqual(posted.at(-1), { type: 'result', id: 2, ok: false, code: 'model-hash' });
  assert.equal(log.length, 0);
});

test('verified models load once on the CPU provider; progress and an ArrayBuffer result come back', async () => {
  const log = [], posted = [];
  const { dir, pins } = modelDir({ drums: 'drums', bass: 'bass', vocals: 'vocals', other: 'other' });
  const w = createSeparatorWorker({ loadOrt: () => fakeOrt(log), pins, post: (m) => posted.push(m) });
  const { l, r } = audio(600 * 1024); // two splits
  for (const id of [3, 4]) {
    await run(w, { type: 'start', id, modelDir: dir, left: l.slice().buffer, right: r.slice().buffer, mute: ['bass'], wantMuted: true });
  }
  const creates = log.filter((e) => e.create);
  assert.deepEqual(creates.map((e) => e.create).sort(), ['bass', 'drums', 'other', 'vocals'], 'four sessions, created once');
  for (const c of creates) assert.deepEqual(c.opts.executionProviders, ['cpu']);
  assert.deepEqual(posted.filter((m) => m.type === 'progress' && m.id === 3), [
    { type: 'progress', id: 3, done: 1, total: 2 },
    { type: 'progress', id: 3, done: 2, total: 2 },
  ]);
  const res = posted.find((m) => m.type === 'result' && m.id === 3);
  assert.equal(res.ok, true);
  assert.ok(res.left instanceof ArrayBuffer && res.right instanceof ArrayBuffer);
  assert.ok(res.muted.left instanceof ArrayBuffer);
  const db = residualDb(new Float32Array(res.left), new Float32Array(res.muted.left), l);
  assert.ok(db < -100, `kept + muted vs input ${db} dB`);
});

test('cancel stops the job between splits and answers cancelled', async () => {
  const log = [], posted = [];
  const { dir, pins } = modelDir({ drums: 'drums', bass: 'bass', vocals: 'vocals', other: 'other' });
  let w;
  w = createSeparatorWorker({
    loadOrt: () => fakeOrt(log), pins,
    post: (m) => { posted.push(m); if (m.type === 'progress') w.handle({ type: 'cancel', id: 5 }); },
  });
  const { l, r } = audio(3 * 512 * 1024);
  await run(w, { type: 'start', id: 5, modelDir: dir, left: l.buffer, right: r.buffer, mute: ['drums'], wantMuted: false });
  assert.deepEqual(posted.at(-1), { type: 'result', id: 5, ok: false, code: 'cancelled' });
  assert.equal(posted.filter((m) => m.type === 'progress').length, 1);
});

test('a second start while one runs is answered busy; an unknown message is ignored', async () => {
  const posted = [];
  const { dir, pins } = modelDir({ drums: 'drums', bass: 'bass', vocals: 'vocals', other: 'other' });
  const w = createSeparatorWorker({ loadOrt: () => fakeOrt([]), pins, post: (m) => posted.push(m) });
  const { l, r } = audio(2000);
  const first = run(w, { type: 'start', id: 6, modelDir: dir, left: l.buffer, right: r.buffer, mute: ['drums'], wantMuted: false });
  await run(w, { type: 'start', id: 7, modelDir: dir, left: l.slice().buffer, right: r.slice().buffer, mute: ['drums'], wantMuted: false });
  await run(w, { type: 'eval', code: 'process.exit()' });
  await first;
  assert.deepEqual(posted.find((m) => m.id === 7), { type: 'result', id: 7, ok: false, code: 'busy' });
  assert.equal(posted.find((m) => m.type === 'result' && m.id === 6).ok, true);
});

test('a runtime that cannot load answers failed, not a crash', async () => {
  const posted = [];
  const { dir, pins } = modelDir({ drums: 'drums', bass: 'bass', vocals: 'vocals', other: 'other' });
  const w = createSeparatorWorker({ loadOrt: () => { throw new Error('no native binding'); }, pins, post: (m) => posted.push(m) });
  const { l, r } = audio(2000);
  await run(w, { type: 'start', id: 8, modelDir: dir, left: l.buffer, right: r.buffer, mute: ['drums'], wantMuted: false });
  const res = posted.at(-1);
  assert.equal(res.ok, false);
  assert.equal(res.code, 'failed');
});

test('the worker wires itself to process.parentPort only inside a utility process', () => {
  const src = readFileSync(new URL('../../store/separator-worker.js', import.meta.url), 'utf8');
  assert.match(src, /process\.parentPort/);
  assert.match(src, /require\(['"]onnxruntime-node['"]\)/);
  assert.equal(process.parentPort, undefined); // so requiring it here wired nothing
});

let realOrt = null;
try { realOrt = createRequire(new URL('../../store/package.json', import.meta.url))('onnxruntime-node'); } catch { realOrt = null; }

// BC_REQUIRE_ORT=1 (the separation-known-answer job in store-package.yml,
// which installs the runtime) turns the skip into a failure, so that job can
// never pass with this test silently skipped.
const mustRun = process.env.BC_REQUIRE_ORT === '1';
test('end to end on the real onnxruntime-node with tiny models: kept + muted == input', { skip: realOrt || mustRun ? false : 'onnxruntime-node is not installed in store/node_modules' }, async () => {
  assert.ok(realOrt, 'BC_REQUIRE_ORT=1 but onnxruntime-node did not load from store/node_modules');
  const bodies = {};
  STEMS.forEach((s, i) => { bodies[s] = Buffer.from(tinySeparatorModel(i + 1).bytes); });
  const { dir, pins } = modelDir(bodies);
  const posted = [];
  const w = createSeparatorWorker({ pins, post: (m) => posted.push(m) }); // default loader: require('onnxruntime-node')
  const { l, r } = audio(44100 * 5);
  await run(w, { type: 'start', id: 9, modelDir: dir, left: l.slice().buffer, right: r.slice().buffer, mute: ['drums', 'other'], wantMuted: true });
  const res = posted.find((m) => m.type === 'result');
  assert.equal(res.ok, true, JSON.stringify(res));
  const kept = new Float32Array(res.left);
  assert.equal(kept.length, l.length);
  const dbL = residualDb(kept, new Float32Array(res.muted.left), l);
  const dbR = residualDb(new Float32Array(res.right), new Float32Array(res.muted.right), r);
  assert.ok(dbL < -100 && dbR < -100, `L ${dbL} dB, R ${dbR} dB`);
  // The tiny models' different gains really split the signal.
  let e = 0, el = 0;
  for (let i = 0; i < l.length; i++) { e += (kept[i] - l[i]) ** 2; el += l[i] ** 2; }
  assert.ok(e / el > 1e-3, 'kept is not just the input');
});
