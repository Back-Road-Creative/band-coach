// Band Coach separator: the Electron utility process (utilityProcess.fork in
// main.js) that splits a song into drums / bass / vocals / other and gives back
// everything except the parts the player muted.
//
// It checks every model file against its pinned SHA-256 before loading it
// (refusing with model-missing / model-hash), loads the four onnxruntime-node
// sessions on the CPU provider once, and runs lib/separate/pipeline.js. Audio
// comes and goes as ArrayBuffers. It talks only to the main process, over
// process.parentPort; the page never reaches it directly, and main has already
// validated the request (lib/separate/gate.js).
//
// The core is plain Node (createSeparatorWorker) so it is tested without
// Electron: tests/unit/store-separator-worker.test.mjs.
'use strict';

const { separate } = require('./lib/separate/pipeline.js');
const { readVerifiedModels, MODEL_PINS } = require('./lib/separate/models.js');

function createSeparatorWorker({ post, pins = MODEL_PINS, loadOrt = () => require('onnxruntime-node') }) {
  let ort = null;
  let sessions = null;
  let job = null; // { id, cancelled }

  async function ensureSessions(modelDir) {
    if (sessions) return { ok: true };
    // Verified on every load attempt; a failure is not cached, so fixing the
    // files and trying again works without restarting the app.
    const verified = await readVerifiedModels(modelDir, pins);
    if (!verified.ok) return { ok: false, code: verified.code };
    if (!ort) ort = loadOrt();
    const loaded = {};
    for (const stem of Object.keys(verified.bytes)) {
      const session = await ort.InferenceSession.create(verified.bytes[stem], { executionProviders: ['cpu'] });
      if (!session.inputNames.includes('x') || !session.outputNames.includes('y')) {
        throw new Error(`the ${stem} model does not have input "x" and output "y"`);
      }
      loaded[stem] = session;
    }
    sessions = loaded;
    return { ok: true };
  }

  async function runModel(stem, data, dims) {
    const out = await sessions[stem].run({ x: new ort.Tensor('float32', data, dims) });
    return out.y.data;
  }

  async function start(msg) {
    const { id } = msg;
    if (job) {
      post({ type: 'result', id, ok: false, code: 'busy' });
      return;
    }
    const current = { id, cancelled: false };
    job = current;
    try {
      const ready = await ensureSessions(msg.modelDir);
      if (!ready.ok) {
        post({ type: 'result', id, ok: false, code: ready.code });
        return;
      }
      const out = await separate({
        left: new Float32Array(msg.left),
        right: new Float32Array(msg.right),
        mute: msg.mute,
        wantMuted: msg.wantMuted,
        runModel,
        onProgress: ({ done, total }) => post({ type: 'progress', id, done, total }),
        isCancelled: () => current.cancelled,
      });
      post({
        type: 'result',
        id,
        ok: true,
        left: out.left.buffer,
        right: out.right.buffer,
        muted: out.muted ? { left: out.muted.left.buffer, right: out.muted.right.buffer } : null,
      });
    } catch (err) {
      const cancelled = err && err.code === 'cancelled';
      post(cancelled
        ? { type: 'result', id, ok: false, code: 'cancelled' }
        : { type: 'result', id, ok: false, code: 'failed', message: String((err && err.message) || err) });
    } finally {
      job = null;
    }
  }

  return {
    async handle(msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'cancel') {
        if (job && job.id === msg.id) job.cancelled = true;
        return;
      }
      if (msg.type === 'start') await start(msg);
    },
  };
}

// Inside an Electron utility process only; requiring this file elsewhere (the
// tests) wires nothing.
if (process.parentPort) {
  const port = process.parentPort;
  const worker = createSeparatorWorker({ post: (m) => port.postMessage(m) });
  port.on('message', (event) => { worker.handle(event && event.data); });
}

module.exports = { createSeparatorWorker };
