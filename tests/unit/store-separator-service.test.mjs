// store/lib/separator-service.js: main's side of the separator. It validates
// every request with lib/separate/gate.js (the page is never trusted), runs
// one job at a time, starts the utility process only on the first job, relays
// progress, and turns the worker's answer into the bridge's result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const require = createRequire(import.meta.url);
const { createSeparatorService, RESULT_CODES } = require('../../store/lib/separator-service.js');

function fakeChild() {
  const child = new EventEmitter();
  child.sent = [];
  child.postMessage = (m) => child.sent.push(m);
  child.reply = (m) => child.emit('message', m);
  return child;
}

function setup() {
  const children = [];
  const svc = createSeparatorService({
    modelDir: '/app/resources/models',
    forkWorker: () => { const c = fakeChild(); children.push(c); return c; },
  });
  return { svc, children };
}

const req = (n = 1000, over = {}) => ({ left: new Float32Array(n), right: new Float32Array(n), sampleRate: 44100, mute: ['drums'], wantMuted: true, ...over });
const tick = () => new Promise((r) => setImmediate(r));

test('the bridge result codes are exactly the documented set', () => {
  assert.deepEqual([...RESULT_CODES].sort(), ['bad-input', 'busy', 'cancelled', 'failed', 'model-hash', 'model-missing', 'too-long']);
});

test('nothing is forked until the first valid job', async () => {
  const { svc, children } = setup();
  assert.equal(children.length, 0);
  assert.deepEqual(await svc.start('C:\\Users\\me\\song.mp3'), { ok: false, code: 'bad-input' });
  assert.deepEqual(await svc.start({ path: 'C:\\song.wav' }), { ok: false, code: 'bad-input' });
  assert.equal(children.length, 0, 'a refused request never starts the utility process');
});

test('an oversized buffer is refused with too-long before anything is sent', async () => {
  const { svc, children } = setup();
  const big = new Float32Array(new ArrayBuffer((12 * 60 * 44100 + 1) * 4));
  assert.deepEqual(await svc.start(req(0, { left: big, right: big })), { ok: false, code: 'too-long' });
  assert.equal(children.length, 0);
});

test('a valid job is sent with main\'s model directory as ArrayBuffers; progress and result come back', async () => {
  const { svc, children } = setup();
  const progress = [];
  const r = req(1000);
  r.left[0] = 0.5;
  const p = svc.start(r, (x) => progress.push(x));
  await tick();
  assert.equal(children.length, 1);
  const [msg] = children[0].sent;
  assert.equal(msg.type, 'start');
  assert.equal(msg.modelDir, '/app/resources/models');
  assert.ok(msg.left instanceof ArrayBuffer && msg.right instanceof ArrayBuffer);
  assert.equal(new Float32Array(msg.left)[0], 0.5);
  assert.deepEqual(msg.mute, ['drums']);
  assert.equal(msg.wantMuted, true);
  children[0].reply({ type: 'progress', id: msg.id, done: 1, total: 2 });
  children[0].reply({ type: 'progress', id: msg.id + 99, done: 9, total: 9 }); // not this job: ignored
  const out = new Float32Array(1000).fill(0.25).buffer;
  children[0].reply({ type: 'result', id: msg.id, ok: true, left: out, right: out.slice(0), muted: { left: out.slice(0), right: out.slice(0) } });
  const res = await p;
  assert.deepEqual(progress, [{ done: 1, total: 2 }]);
  assert.equal(res.ok, true);
  assert.ok(res.left instanceof Float32Array && res.muted.right instanceof Float32Array);
  assert.equal(res.left[3], 0.25);
});

test('a second concurrent job is answered busy and is not sent to the worker', async () => {
  const { svc, children } = setup();
  const first = svc.start(req());
  await tick();
  assert.deepEqual(await svc.start(req()), { ok: false, code: 'busy' });
  assert.equal(children[0].sent.length, 1);
  const { id } = children[0].sent[0];
  children[0].reply({ type: 'result', id, ok: false, code: 'model-hash' });
  assert.deepEqual(await first, { ok: false, code: 'model-hash' });
  // Free again: the next job goes to the same process.
  const again = svc.start(req());
  await tick();
  assert.equal(children.length, 1);
  children[0].reply({ type: 'result', id: children[0].sent[1].id, ok: false, code: 'cancelled' });
  assert.deepEqual(await again, { ok: false, code: 'cancelled' });
});

test('cancel goes to the running job only', async () => {
  const { svc, children } = setup();
  assert.deepEqual(await svc.cancel(), { ok: true }); // nothing running, nothing forked
  assert.equal(children.length, 0);
  const p = svc.start(req());
  await tick();
  await svc.cancel();
  const { id } = children[0].sent[0];
  assert.deepEqual(children[0].sent[1], { type: 'cancel', id });
  children[0].reply({ type: 'result', id, ok: false, code: 'cancelled' });
  assert.deepEqual(await p, { ok: false, code: 'cancelled' });
});

test('a worker that dies mid-job answers failed, and the next job starts a fresh process', async () => {
  const { svc, children } = setup();
  const p = svc.start(req());
  await tick();
  children[0].emit('exit', 1);
  assert.deepEqual(await p, { ok: false, code: 'failed' });
  const q = svc.start(req());
  await tick();
  assert.equal(children.length, 2);
  children[1].reply({ type: 'result', id: children[1].sent[0].id, ok: false, code: 'model-missing' });
  assert.deepEqual(await q, { ok: false, code: 'model-missing' });
});

test('a worker answer that is malformed or the wrong length becomes failed; unknown codes too', async () => {
  for (const reply of [
    { ok: true, left: new ArrayBuffer(8), right: new ArrayBuffer(8), muted: null },
    { ok: true, left: 'C:\\x', right: new ArrayBuffer(4000), muted: null },
    { ok: false, code: 'rm -rf' },
  ]) {
    const { svc, children } = setup();
    const p = svc.start(req(1000));
    await tick();
    children[0].reply({ type: 'result', id: children[0].sent[0].id, ...reply });
    assert.deepEqual(await p, { ok: false, code: 'failed' });
  }
});

test('a fork that throws answers failed and frees the lock', async () => {
  const svc = createSeparatorService({ modelDir: '/m', forkWorker: () => { throw new Error('no utility process'); } });
  assert.deepEqual(await svc.start(req()), { ok: false, code: 'failed' });
  assert.deepEqual(await svc.start(req()), { ok: false, code: 'failed' }, 'not busy: the lock was released');
});
