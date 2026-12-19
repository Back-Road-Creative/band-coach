// A deterministic stand-in for the Windows app's separator bridge (window.bandCoachSeparator,
// built in store/), injected into the page for the Gap 1 journeys. It returns the input at half
// level as the kept mix and the input itself as the muted part, reports progress every
// `stepMs` for `steps` steps, honours cancel(), and fails with `code` when one is set.
// Configure before a run with window.__sepMock = { stepMs, steps, code }. Every start() request
// is summarised in window.__sepCalls; every 'bandcoach:drums-muted' event in window.__drums.
export const FAKE_SEPARATOR_INIT = `(() => {
  window.__sepMock = { stepMs: 10, steps: 4, code: null };
  window.__sepCalls = [];
  window.__sepCancels = 0;
  window.__drums = [];
  document.addEventListener('bandcoach:drums-muted', (e) => window.__drums.push({ songId: e.detail.songId, sampleRate: e.detail.sampleRate, left: e.detail.left.length, right: e.detail.right.length }));
  let listeners = [];
  let cancelled = false;
  window.bandCoachSeparator = {
    start(req) {
      window.__sepCalls.push({ sampleRate: req.sampleRate, mute: req.mute.slice(), wantMuted: req.wantMuted, left: req.left.length, right: req.right.length });
      cancelled = false;
      const { stepMs, steps, code } = window.__sepMock;
      return new Promise((resolve) => {
        let done = 0;
        const tick = () => {
          if (cancelled) return resolve({ ok: false, code: 'cancelled' });
          done++;
          listeners.forEach((fn) => fn({ done, total: steps }));
          if (done < steps) return setTimeout(tick, stepMs);
          if (code) return resolve({ ok: false, code });
          const half = (a) => a.map((x) => x * 0.5);
          resolve({ ok: true, left: half(req.left), right: half(req.right), muted: req.wantMuted ? { left: req.left, right: req.right } : null });
        };
        setTimeout(tick, stepMs);
      });
    },
    cancel() { cancelled = true; window.__sepCancels++; return Promise.resolve(); },
    onProgress(fn) { listeners.push(fn); return () => { listeners = listeners.filter((f) => f !== fn); }; },
  };
})();`;
