// Shell checks for the separator (Gap 1). main.js runs against a stubbed
// electron, so the real network block and the real IPC handlers are exercised
// without a Windows box: every non file/blob/data request is still blocked,
// and IPC refuses a file path, an oversized buffer, a foreign frame and a
// second concurrent job before the utility process is ever involved. The
// preload is run the way a sandboxed preload sees the world. Plain
// `node --test`; nothing here needs store/node_modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import Module from 'node:module';
import vm from 'node:vm';
import { EventEmitter } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const storeRoot = join(dirname(dirname(here)), 'store');
const require = createRequire(import.meta.url);
const APP_URL = pathToFileURL(join(storeRoot, 'app', 'band-coach.html')).href;

function bootMain({ isPackaged = false, resourcesPath = '/opt/band-coach/resources' } = {}) {
  const handlers = {};
  const forks = [];
  let beforeRequest = null;
  const win = {
    webContents: { on() {}, setWindowOpenHandler() {} },
    loadFile() {}, isMinimized: () => false, isFullScreen: () => false, setFullScreen() {},
  };
  function BrowserWindow() { return win; }
  BrowserWindow.getAllWindows = () => [win];
  const electron = {
    app: {
      isPackaged, requestSingleInstanceLock: () => true, on() {}, quit() {}, exit() {}, getVersion: () => '0.0.0',
      whenReady: () => ({ then(cb) { cb(); return this; } }),
    },
    BrowserWindow,
    Menu: { setApplicationMenu() {}, buildFromTemplate: (t) => t },
    session: {
      defaultSession: {
        webRequest: { onBeforeRequest(fn) { beforeRequest = fn; } },
        setPermissionRequestHandler() {}, setPermissionCheckHandler() {},
      },
    },
    shell: { openExternal: () => Promise.resolve() },
    ipcMain: { handle(channel, fn) { handlers[channel] = fn; } },
    utilityProcess: {
      fork(modulePath, args, options) {
        const child = new EventEmitter();
        child.sent = [];
        child.postMessage = (m) => child.sent.push(m);
        forks.push({ modulePath, args, options, child });
        return child;
      },
    },
  };
  const mainPath = join(storeRoot, 'main.js');
  const origLoad = Module._load;
  // Left set: main reads it lazily, on the first job (the test restores it).
  if (isPackaged) process.resourcesPath = resourcesPath;
  delete require.cache[mainPath];
  Module._load = function (request, ...rest) { return request === 'electron' ? electron : origLoad.call(this, request, ...rest); };
  try { require(mainPath); } finally {
    Module._load = origLoad;
    delete require.cache[mainPath];
  }
  return { handlers, forks, beforeRequest };
}

function sender() {
  const sent = [];
  return { sent, send: (ch, p) => sent.push([ch, p]), isDestroyed: () => false };
}
const appEvent = (s = sender()) => ({ senderFrame: { url: APP_URL }, sender: s });
const req = (n = 1000, over = {}) => ({ left: new Float32Array(n), right: new Float32Array(n), sampleRate: 44100, mute: ['drums'], wantMuted: false, ...over });
const tick = () => new Promise((r) => setImmediate(r));

test('the network block still blocks every request that is not file:, blob: or data:', () => {
  const { beforeRequest } = bootMain();
  assert.equal(typeof beforeRequest, 'function');
  const verdict = (url) => { let out; beforeRequest({ url }, (r) => { out = r; }); return out.cancel; };
  for (const url of [APP_URL, 'blob:file:///abc', 'data:text/plain,hi']) assert.equal(verdict(url), false, url);
  for (const url of [
    'https://huggingface.co/Best-Practice/spleeter-4stems-onnx/resolve/x/drums.fp16.onnx',
    'http://127.0.0.1:8080/', 'ws://localhost/', 'wss://example.com/', 'ftp://example.com/',
    'chrome-extension://abc/x.js', 'devtools://devtools/x', 'about:blank', 'javascript:alert(1)', 'not a url', '',
  ]) assert.equal(verdict(url), true, url);
});

test('main registers exactly the separator:start and separator:cancel IPC handlers', () => {
  const { handlers } = bootMain();
  assert.deepEqual(Object.keys(handlers).sort(), ['separator:cancel', 'separator:start']);
});

test('IPC refuses a file path and an oversized buffer, and never starts the utility process for them', async () => {
  const { handlers, forks } = bootMain();
  const start = handlers['separator:start'];
  assert.deepEqual(await start(appEvent(), 'C:\\Users\\me\\Music\\song.mp3'), { ok: false, code: 'bad-input' });
  assert.deepEqual(await start(appEvent(), req(10, { left: 'C:\\song.wav' })), { ok: false, code: 'bad-input' });
  assert.deepEqual(await start(appEvent(), { ...req(), path: 'C:\\song.wav' }), { ok: false, code: 'bad-input' });
  const big = new Float32Array(new ArrayBuffer((12 * 60 * 44100 + 1) * 4));
  assert.deepEqual(await start(appEvent(), req(0, { left: big, right: big })), { ok: false, code: 'too-long' });
  assert.equal(forks.length, 0);
});

test('IPC refuses a request from any frame but the app page', async () => {
  const { handlers, forks } = bootMain();
  for (const url of ['https://example.com/', 'file:///C:/Users/me/evil.html', undefined]) {
    const ev = { senderFrame: url === undefined ? null : { url }, sender: sender() };
    assert.deepEqual(await handlers['separator:start'](ev, req()), { ok: false, code: 'bad-input' }, String(url));
    assert.deepEqual(await handlers['separator:cancel'](ev), { ok: false, code: 'bad-input' }, String(url));
  }
  assert.equal(forks.length, 0);
});

test('the first valid job forks separator-worker.js once; a second concurrent job is busy; progress goes to the page', async () => {
  const { handlers, forks } = bootMain();
  const s = sender();
  const first = handlers['separator:start'](appEvent(s), req());
  await tick();
  assert.equal(forks.length, 1);
  assert.equal(forks[0].modulePath, join(storeRoot, 'separator-worker.js'));
  assert.deepEqual(await handlers['separator:start'](appEvent(), req()), { ok: false, code: 'busy' });
  assert.equal(forks.length, 1);
  const { child } = forks[0];
  const { id, modelDir } = child.sent[0];
  assert.equal(modelDir, join(storeRoot, 'models'), 'unpackaged: store/models');
  child.emit('message', { type: 'progress', id, done: 1, total: 1 });
  assert.deepEqual(s.sent, [['separator:progress', { done: 1, total: 1 }]]);
  const out = new Float32Array(1000).buffer;
  child.emit('message', { type: 'result', id, ok: true, left: out, right: out.slice(0), muted: null });
  const res = await first;
  assert.equal(res.ok, true);
  assert.equal(res.left.length, 1000);
  assert.deepEqual(await handlers['separator:cancel'](appEvent()), { ok: true });
});

test('packaged, the models come from resources/models next to app.asar', async (t) => {
  const before = process.resourcesPath;
  t.after(() => { process.resourcesPath = before; });
  const { handlers, forks } = bootMain({ isPackaged: true, resourcesPath: '/opt/band-coach/resources' });
  handlers['separator:start'](appEvent(), req());
  await tick();
  assert.equal(forks[0].child.sent[0].modelDir, join('/opt/band-coach/resources', 'models'));
});

// --- preload ---------------------------------------------------------------

function runPreload() {
  const exposed = {};
  const invoked = [];
  const listeners = {};
  const ipcRenderer = {
    invoke: (ch, ...args) => { invoked.push([ch, ...args]); return Promise.resolve({ ok: true }); },
    on: (ch, fn) => { (listeners[ch] = listeners[ch] || []).push(fn); },
    removeListener: (ch, fn) => { listeners[ch] = (listeners[ch] || []).filter((f) => f !== fn); },
  };
  const attrs = {};
  const doc = { documentElement: { setAttribute: (k, v) => { attrs[k] = v; } }, addEventListener() {} };
  const sandboxRequire = (id) => {
    if (id !== 'electron') throw new Error('a sandboxed preload can only require electron');
    return { contextBridge: { exposeInMainWorld: (name, api) => { exposed[name] = api; } }, ipcRenderer };
  };
  vm.runInNewContext(readFileSync(join(storeRoot, 'preload.js'), 'utf8'), { require: sandboxRequire, document: doc, window: {} });
  return { exposed, invoked, listeners, attrs };
}

test('preload exposes bandCoachSeparator with exactly start, cancel and onProgress, and still marks the shell', async () => {
  const { exposed, invoked, attrs } = runPreload();
  assert.deepEqual(Object.keys(exposed), ['bandCoachSeparator']);
  const api = exposed.bandCoachSeparator;
  assert.deepEqual(Object.keys(api).sort(), ['cancel', 'onProgress', 'start']);
  for (const k of Object.keys(api)) assert.equal(typeof api[k], 'function');
  assert.equal(attrs['data-shell'], 'store');
  const r = req();
  await api.start(r);
  await api.cancel();
  assert.deepEqual(invoked, [['separator:start', r], ['separator:cancel']]);
});

test('onProgress passes {done,total} only and returns an unsubscribe function', () => {
  const { exposed, listeners } = runPreload();
  const seen = [];
  const off = exposed.bandCoachSeparator.onProgress((p) => seen.push({ ...p })); // copy out of the vm's realm
  assert.equal(typeof off, 'function');
  listeners['separator:progress'].forEach((fn) => fn({ sender: 'ipc event' }, { done: 2, total: 5, extra: 'x' }));
  assert.deepEqual(seen, [{ done: 2, total: 5 }]);
  off();
  assert.equal((listeners['separator:progress'] || []).length, 0);
  assert.throws(() => exposed.bandCoachSeparator.onProgress('not a function'), (e) => e.name === 'TypeError'); // thrown in the vm's realm
});

test('preload talks to main on the separator channels only', () => {
  const src = readFileSync(join(storeRoot, 'preload.js'), 'utf8');
  const channels = [...src.matchAll(/['"](separator:[a-z]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(channels)].sort(), ['separator:cancel', 'separator:progress', 'separator:start']);
  assert.doesNotMatch(src, /ipcRenderer\.(send|sendSync|postMessage)\b/);
  assert.doesNotMatch(src, /exposeInMainWorld\([^)]*ipcRenderer\s*\)/, 'never expose ipcRenderer itself');
});

// --- packaging ---------------------------------------------------------------

const builder = JSON.parse(readFileSync(join(storeRoot, 'electron-builder.json'), 'utf8'));

function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++; } else re += '[^/]*';
    } else re += c.replace(/[.+^${}()|[\]\\?]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}
function localRequiresOf(relPath, seen = new Set()) {
  if (seen.has(relPath)) return seen;
  seen.add(relPath);
  const src = readFileSync(join(storeRoot, relPath), 'utf8');
  for (const m of src.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
    localRequiresOf(join(dirname(relPath), m[1]).split('\\').join('/'), seen);
  }
  return seen;
}

test('electron-builder packages the worker and every local module it requires', () => {
  const includes = builder.files.filter((p) => !p.startsWith('!')).map(globToRegExp);
  const needed = [...localRequiresOf('separator-worker.js')];
  assert.ok(needed.includes('lib/separate/pipeline.js'));
  const missing = needed.filter((p) => !includes.some((re) => re.test(p)));
  assert.deepEqual(missing, [], 'not packaged, so the worker would crash: ' + missing.join(', '));
});

test('the models ship as extraResources (resources/models), outside the asar', () => {
  assert.ok(Array.isArray(builder.extraResources));
  assert.ok(builder.extraResources.some((e) => e && e.from === 'models' && e.to === 'models'));
});

test('onnxruntime-node native binaries are unpacked from the asar, and only win32/x64 ships', () => {
  const unpack = [].concat(builder.asarUnpack || []);
  assert.ok(unpack.some((g) => globToRegExp(g).test('node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node')));
  assert.ok(unpack.some((g) => globToRegExp(g).test('node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime.dll')));
  const excludes = builder.files.filter((p) => p.startsWith('!')).map((p) => globToRegExp(p.slice(1)));
  for (const other of ['linux/x64/libonnxruntime.so.1', 'darwin/arm64/onnxruntime_binding.node', 'win32/arm64/onnxruntime.dll']) {
    assert.ok(excludes.some((re) => re.test(`node_modules/onnxruntime-node/bin/napi-v6/${other}`)), other);
  }
  assert.ok(!excludes.some((re) => re.test('node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime.dll')));
});

test('onnxruntime-node is an exact-pinned runtime dependency, resolved to the same version in the lockfile', () => {
  const pkg = JSON.parse(readFileSync(join(storeRoot, 'package.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(storeRoot, 'package-lock.json'), 'utf8'));
  const pin = pkg.dependencies && pkg.dependencies['onnxruntime-node'];
  assert.match(pin || '', /^\d+\.\d+\.\d+$/);
  assert.equal(lock.packages[''].dependencies['onnxruntime-node'], pin);
  assert.equal(lock.packages['node_modules/onnxruntime-node'].version, pin);
});

// Apache-2.0 section 4 (the STFT port) and the MIT licences of the Spleeter
// models and onnxruntime travel with every copy: store/NOTICE ships next to
// the models in resources/.
test('store/NOTICE carries the attributions and ships in the package', () => {
  const notice = readFileSync(join(storeRoot, 'NOTICE'), 'utf8');
  assert.match(notice, /spleeter-4stems-onnx/);
  assert.match(notice, /f59d8480fbf5e5bb20dece0cb1eab02adb725af2/);
  assert.match(notice, /Apache License, Version 2\.0/);
  assert.match(notice, /Copyright 2026 Brendan Fitzpatrick/);
  assert.match(notice, /Copyright \(c\) 2019-present Deezer SA/);
  assert.match(notice, /Permission is hereby granted, free of charge/);
  assert.match(notice, /Microsoft Corporation/);
  assert.ok(builder.extraResources.some((e) => e === 'NOTICE' || (e && e.from === 'NOTICE')), 'NOTICE in extraResources');
});
