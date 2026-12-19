// The Store shell's preload. It does two things and nothing else.
//
// 1. Marks <html> as the Store shell (data-shell="store"). The shell blocks
//    every network request (main.js installNetworkBlock) and the Store delivers
//    updates, so the page's "Check for updates" group could only ever fail;
//    src/styles.css hides it under this attribute. A sandboxed preload runs
//    before the page has an <html> element, hence the wait.
//
// 2. Exposes window.bandCoachSeparator, the bridge for "mute a part of any
//    song" (Gap 1), with exactly three calls:
//      start({ left, right, sampleRate: 44100, mute: [...], wantMuted })
//        -> Promise<{ ok: true, left, right, muted: { left, right } | null }
//                  | { ok: false, code }>
//        left/right are Float32Array samples; code is one of busy, too-long,
//        bad-input, cancelled, model-missing, model-hash, failed.
//      cancel() -> Promise<{ ok: true }>
//      onProgress(fn) -> unsubscribe function; fn gets { done, total }.
//    No file paths and no other API: main validates every request
//    (lib/separate/gate.js) and the separation runs in a utility process.
//    ipcRenderer itself is never exposed. contextIsolation is on and
//    nodeIntegration is off (main.js).
'use strict';
const mark = () => document.documentElement.setAttribute('data-shell', 'store');
if (document.documentElement) mark();
else document.addEventListener('DOMContentLoaded', mark);

// Only a real preload has require; tests/unit/store-shell-page.test.mjs also
// runs this file as a plain page script to check the mark above.
if (typeof require === 'function') {
  const { contextBridge, ipcRenderer } = require('electron');
  contextBridge.exposeInMainWorld('bandCoachSeparator', {
    start: (req) => ipcRenderer.invoke('separator:start', req),
    cancel: () => ipcRenderer.invoke('separator:cancel'),
    onProgress: (fn) => {
      if (typeof fn !== 'function') throw new TypeError('onProgress needs a function');
      const listener = (_event, p) => fn({ done: p && p.done, total: p && p.total });
      ipcRenderer.on('separator:progress', listener);
      return () => ipcRenderer.removeListener('separator:progress', listener);
    },
  });
}
