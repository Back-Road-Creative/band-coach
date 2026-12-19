// Band Coach — Windows Store desktop shell.
//
// This is a thin Electron wrapper around the SAME one-file app the browser
// build ships (app/band-coach.html, staged here by scripts/prepare-app.mjs
// from ../dist/{release/,}band-coach.html). It adds no app logic: one
// window, no network, no telemetry, no remote content, ever.
//
// Separation (Gap 1, "mute a part of any song"): the page sends raw samples
// over the preload bridge (preload.js, window.bandCoachSeparator); main checks
// every request (lib/separate/gate.js via lib/separator-service.js) and hands
// it to an Electron utility process (separator-worker.js) that runs the
// pinned Spleeter models on onnxruntime-node. The page stays on file://, in
// the sandbox, with the network block unchanged.
//
// Progress persistence: nothing extra is wired up here on purpose. The
// bundled page already keeps its own state in `localStorage`; Electron
// gives that `file://` origin's localStorage a real per-app profile
// directory under Electron's default per-platform userData path (this file
// never overrides it), so progress survives across launches without the app
// code knowing anything about desktop persistence.
'use strict';

const { app, BrowserWindow, Menu, session, shell, ipcMain, utilityProcess } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { isAllowed, ALLOWED_PERMISSIONS } = require('./lib/permission-policy.js');
const { SMOKE_FLAG, MIDI_PROBE, SEPARATION_PROBE, LONG_PROBE, smokeExitCode } = require('./lib/smoke.js');
const { isSafeExternalUrl } = require('./lib/external-url.js');
const { createSeparatorService } = require('./lib/separator-service.js');

const APP_HTML_PATH = path.join(__dirname, 'app', 'band-coach.html');
const APP_FILE_URL = pathToFileURL(APP_HTML_PATH).href;

function isAppUrl(url) {
  return url === APP_FILE_URL;
}

function isAllowedNavigationTarget(url) {
  // The app is one page with no internal navigation targets of its own;
  // only the exact file it was loaded from is ever legitimate.
  return isAppUrl(url);
}

function installNetworkBlock(ses) {
  // Block every network request. The app is a single local file with no
  // fetches of its own, so this should never observe legitimate traffic —
  // it exists to make "never phones home" an enforced property, not a
  // promise. `file:` covers the loaded page and any assets it references
  // from disk; `blob:`/`data:` cover in-page constructs such as
  // AudioWorklet/Worker code loaded from a Blob URL.
  const ALLOWED_PROTOCOLS = new Set(['file:', 'blob:', 'data:']);
  ses.webRequest.onBeforeRequest((details, callback) => {
    let protocol;
    try {
      protocol = new URL(details.url).protocol;
    } catch {
      protocol = '';
    }
    callback({ cancel: !ALLOWED_PROTOCOLS.has(protocol) });
  });
}

function installPermissionHandler(ses) {
  // The decision itself lives in the pure, Electron-free
  // ./lib/permission-policy.js (unit-tested without Electron at
  // tests/unit/store-permission-policy.test.mjs). Both handlers pass every
  // identifying argument Electron gives them: `requestingUrl` from
  // `details` (documented for both handlers) and the WebContents' own
  // current URL, never `requestingOrigin` alone — Chromium's origin
  // serialization for file:// pages is not guaranteed by Electron's docs
  // (see store/README.md, "What was NOT verified here").
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    callback(
      isAllowed({
        permission,
        requestingUrl: details && details.requestingUrl,
        webContentsUrl: webContents && webContents.getURL(),
        appFileUrl: APP_FILE_URL,
      })
    );
  });
  if (typeof ses.setPermissionCheckHandler === 'function') {
    ses.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
      return isAllowed({
        permission,
        requestingOrigin,
        requestingUrl: details && details.requestingUrl,
        webContentsUrl: webContents && webContents.getURL(),
        appFileUrl: APP_FILE_URL,
      });
    });
  }
}

// Packaged, the models sit outside app.asar in resources/models
// (electron-builder.json extraResources); in development, store/models
// (scripts/fetch-models.mjs). Never a path from the page.
function modelDirectory() {
  return app.isPackaged ? path.join(process.resourcesPath, 'models') : path.join(__dirname, 'models');
}

// Created on first use; the utility process itself starts on the first job
// that passes the gate (lib/separator-service.js).
let separator = null;
function separatorService() {
  if (!separator) {
    separator = createSeparatorService({
      modelDir: modelDirectory(),
      forkWorker: () =>
        utilityProcess.fork(path.join(__dirname, 'separator-worker.js'), [], {
          serviceName: 'Band Coach separator',
        }),
    });
  }
  return separator;
}

function fromAppPage(event) {
  return Boolean(event && event.senderFrame && isAppUrl(event.senderFrame.url));
}

function installSeparatorIpc() {
  ipcMain.handle('separator:start', (event, req) => {
    if (!fromAppPage(event)) return { ok: false, code: 'bad-input' };
    const page = event.sender;
    return separatorService().start(req, (progress) => {
      if (page && !page.isDestroyed()) page.send('separator:progress', progress);
    });
  });
  ipcMain.handle('separator:cancel', (event) => {
    if (!fromAppPage(event)) return { ok: false, code: 'bad-input' };
    return separatorService().cancel();
  });
}

function buildMenu(win) {
  const isMac = process.platform === 'darwin';
  const template = [
    {
      label: 'File',
      submenu: [isMac ? { role: 'close' } : { role: 'quit', label: 'Quit' }],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: () => win.loadFile(APP_HTML_PATH),
        },
        {
          label: 'Toggle Full Screen',
          accelerator: process.platform === 'darwin' ? 'Ctrl+Cmd+F' : 'F11',
          click: () => win.setFullScreen(!win.isFullScreen()),
        },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About Band Coach',
          click: () => {
            const { dialog } = require('electron');
            dialog.showMessageBox(win, {
              type: 'info',
              title: 'About Band Coach',
              message: 'Band Coach',
              detail:
                'Version ' +
                app.getVersion() +
                '\nRuns fully offline. Your sound never leaves your computer.',
            });
          },
        },
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 780,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  Menu.setApplicationMenu(buildMenu(win));

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigationTarget(url)) {
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    // The app never legitimately opens a second window; anything a page
    // script asks to open externally goes to the OS browser instead of a
    // new Electron/Chromium window with its own capabilities. Only https
    // goes out (lib/external-url.js): any other scheme would reach the OS
    // protocol handlers.
    if (!isAppUrl(url) && isSafeExternalUrl(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  win.loadFile(APP_HTML_PATH);
  return win;
}

// `--smoke-test` (store-package.yml runs the packaged exe with it): load the
// page, collect anything that went wrong, and exit with lib/smoke.js's
// verdict instead of staying open. A main-process crash before this runs
// shows an error dialog and never exits, which the workflow's timeout
// catches.
function runSmokeTest(win) {
  const state = { loaded: false, failedLoad: null, rendererGone: null, pageErrors: [], separation: null, long: null };
  const wc = win.webContents;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    // BC_SMOKE_REPORT (set by store-package.yml) names a file for the verdict's
    // inputs, so a failed run says why; nothing is written without it.
    const report = process.env.BC_SMOKE_REPORT;
    if (report) {
      try {
        require('node:fs').writeFileSync(report, JSON.stringify({ ...state, exitCode: smokeExitCode(state) }, null, 2));
      } catch {
        // The exit code alone still fails the run.
      }
    }
    app.exit(smokeExitCode(state));
  };
  wc.on('console-message', (event, level, message) => {
    const lvl = typeof level === 'number' ? level : event && event.level;
    if (lvl === 3 || lvl === 'error') {
      state.pageErrors.push(String(message !== undefined ? message : event && event.message));
    }
  });
  wc.on('did-fail-load', (_event, _code, description) => {
    state.failedLoad = description || 'load failed';
  });
  wc.on('render-process-gone', (_event, details) => {
    state.rendererGone = (details && details.reason) || 'gone';
    finish();
  });
  wc.on('did-finish-load', () => {
    state.loaded = true;
    const askMidi = wc.executeJavaScript(MIDI_PROBE, true).then(
      (answer) => { state.midi = answer; },
      (error) => { state.midi = 'probe failed: ' + error.message; }
    );
    // A 5 s CPU separation through the real bridge and models (lib/smoke.js).
    // Then a 12-minute one (the gate's longest), with the peak memory of every
    // app process sampled while it runs (lib/smoke.js LONG_PROBE, longPassed).
    const askSeparation = wc.executeJavaScript(SEPARATION_PROBE, true).then(
      (answer) => { state.separation = answer; },
      (error) => { state.separation = 'probe failed: ' + error.message; }
    ).then(() => {
      let peakMB = 0;
      const sample = () => {
        const kb = app.getAppMetrics().reduce((sum, m) => sum + ((m.memory && m.memory.workingSetSize) || 0), 0);
        peakMB = Math.max(peakMB, Math.round(kb / 1024));
      };
      sample();
      const timer = setInterval(sample, 250);
      return wc.executeJavaScript(LONG_PROBE, true).then(
        (answer) => { clearInterval(timer); sample(); state.long = answer && typeof answer === 'object' ? { ...answer, peakMB } : answer; },
        (error) => { clearInterval(timer); state.long = 'probe failed: ' + error.message; }
      );
    }).then(async () => {
      // S1: a real recording (a WAV named by BC_SMOKE_SONG, 44.1 kHz) through
      // the separator service with the drums muted; kept.wav and muted.wav go
      // to BC_SMOKE_SONG_OUT. Only this smoke check reads a file; the page's
      // bridge never takes a path.
      const songPath = process.env.BC_SMOKE_SONG;
      if (!songPath) return;
      state.songRequested = true;
      try {
        const fs = require('node:fs');
        const { readWav, writeWav16 } = require('./lib/wav.js');
        const w = readWav(fs.readFileSync(songPath));
        const t0 = Date.now();
        const res = await separatorService().start({ left: w.left, right: w.right, sampleRate: w.sampleRate, mute: ['drums'], wantMuted: true }, () => {});
        if (!res.ok) { state.song = { ok: false, code: res.code }; return; }
        const out = process.env.BC_SMOKE_SONG_OUT || path.dirname(songPath);
        fs.writeFileSync(path.join(out, 'kept.wav'), writeWav16({ left: res.left, right: res.right, sampleRate: 44100 }));
        fs.writeFileSync(path.join(out, 'muted.wav'), writeWav16({ left: res.muted.left, right: res.muted.right, sampleRate: 44100 }));
        state.song = { ok: true, seconds: (Date.now() - t0) / 1000, samples: res.left.length, expected: w.left.length };
      } catch (error) {
        state.song = { ok: false, code: 'threw: ' + error.message };
      }
    });
    // Give start-up scripts a moment to throw before the verdict.
    const settle = new Promise((resolve) => setTimeout(resolve, 3000));
    Promise.all([askMidi, askSeparation, settle]).then(finish);
  });
  setTimeout(finish, process.env.BC_SMOKE_SONG ? 840000 : 420000);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    installNetworkBlock(session.defaultSession);
    installPermissionHandler(session.defaultSession);
    installSeparatorIpc();
    const win = createWindow();
    if (process.argv.includes(SMOKE_FLAG)) runSmokeTest(win);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

module.exports = {
  isAppUrl,
  isAllowedNavigationTarget,
  ALLOWED_PERMISSIONS,
};
