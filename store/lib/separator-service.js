// Main's side of the separator (Gap 1: mute a part of any song). main.js wires
// this to ipcMain ('separator:start', 'separator:cancel') and to
// utilityProcess.fork('separator-worker.js'); here it takes a forkWorker
// function so it is tested without Electron
// (tests/unit/store-separator-service.test.mjs).
//
// Every request is validated with lib/separate/gate.js first: the page is never
// trusted. One job runs at a time. The utility process starts on the first job
// that passes the gate, and again after it dies. The model directory is main's
// own, never the page's.
'use strict';

const { validateStartRequest, createJobLock } = require('./separate/gate.js');

const RESULT_CODES = Object.freeze(['busy', 'too-long', 'bad-input', 'cancelled', 'model-missing', 'model-hash', 'failed']);
const WORKER_CODES = new Set(['busy', 'cancelled', 'model-missing', 'model-hash', 'failed']);

// Structured clone hands over a copy; give it exactly the view's bytes.
function exactBuffer(view) {
  if (view.byteOffset === 0 && view.byteLength === view.buffer.byteLength) return view.buffer;
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength);
}

function samples(buf, n) {
  if (!(buf instanceof ArrayBuffer) && Object.prototype.toString.call(buf) !== '[object ArrayBuffer]') return null;
  if (buf.byteLength !== n * 4) return null;
  return new Float32Array(buf);
}

function toBridgeResult(msg, n, wantMuted) {
  const failed = { ok: false, code: 'failed' };
  if (!msg.ok) return WORKER_CODES.has(msg.code) ? { ok: false, code: msg.code } : failed;
  const left = samples(msg.left, n);
  const right = samples(msg.right, n);
  if (!left || !right) return failed;
  let muted = null;
  if (wantMuted) {
    if (!msg.muted || typeof msg.muted !== 'object') return failed;
    const ml = samples(msg.muted.left, n);
    const mr = samples(msg.muted.right, n);
    if (!ml || !mr) return failed;
    muted = { left: ml, right: mr };
  } else if (msg.muted != null) {
    return failed;
  }
  return { ok: true, left, right, muted };
}

function createSeparatorService({ forkWorker, modelDir }) {
  const lock = createJobLock();
  let child = null;
  let nextId = 1;
  let job = null; // { id, n, wantMuted, onProgress, resolve }

  function finish(result) {
    const current = job;
    job = null;
    lock.release();
    if (current) current.resolve(result);
  }

  function onMessage(msg) {
    if (!job || !msg || typeof msg !== 'object' || msg.id !== job.id) return;
    if (msg.type === 'progress') {
      if (job.onProgress && Number.isInteger(msg.done) && Number.isInteger(msg.total)) {
        job.onProgress({ done: msg.done, total: msg.total });
      }
    } else if (msg.type === 'result') {
      finish(toBridgeResult(msg, job.n, job.wantMuted));
    }
  }

  function ensureChild() {
    if (child) return child;
    const c = forkWorker();
    c.on('message', onMessage);
    c.on('exit', () => {
      if (child === c) child = null;
      if (job) finish({ ok: false, code: 'failed' });
    });
    child = c;
    return c;
  }

  return {
    start(req, onProgress) {
      const v = validateStartRequest(req);
      if (!v.ok) return Promise.resolve({ ok: false, code: v.code });
      if (!lock.acquire()) return Promise.resolve({ ok: false, code: 'busy' });
      const { left, right, mute, wantMuted } = v.value;
      return new Promise((resolve) => {
        job = { id: nextId++, n: left.length, wantMuted, onProgress, resolve };
        try {
          ensureChild().postMessage({
            type: 'start',
            id: job.id,
            modelDir,
            left: exactBuffer(left),
            right: exactBuffer(right),
            mute,
            wantMuted,
          });
        } catch {
          finish({ ok: false, code: 'failed' });
        }
      });
    },
    cancel() {
      if (job && child) child.postMessage({ type: 'cancel', id: job.id });
      return Promise.resolve({ ok: true });
    },
    get busy() { return lock.busy; },
  };
}

module.exports = { createSeparatorService, RESULT_CODES };
