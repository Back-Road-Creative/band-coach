// Play view (plan Part B): the "Picture / Sheet music / Both" choice is a saved
// pref, sanitized on load and carried by the progress file like the others.
// Picture is the default and is not stored, so older profiles read back unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeDB } from '../../src/core/sanitize-db.js';
import { exportProgress, importProgress } from '../../src/core/progress-file.js';

const deps = { MODS: { kbd: {} }, MOD_IDS: ['kbd'], WIND_KINDS: {}, VOICE_KINDS: {}, LOCALES: [], NOTATE_MOD_IDS: [], sanitizeModel: (x) => x, sanitizePanelData: () => ({}), skillMap: {} };
const load = (prefs) => sanitizeDB({ prefs }, 0, 0, deps).prefs;

test('sheet music and both are kept; picture and anything else leave no field', () => {
  assert.equal(load({ playView: 'sheet' }).playView, 'sheet');
  assert.equal(load({ playView: 'both' }).playView, 'both');
  for (const v of ['picture', 'Sheet', '', 1, null, {}, '__proto__', undefined]) assert.equal('playView' in load({ playView: v }), false, String(v));
});

test('the choice survives a progress-file round trip', () => {
  const db = { v: 1, mods: {}, sessions: [], prefs: { mod: 'drum-kit', playView: 'both' }, custom: [] };
  const back = importProgress(JSON.stringify(exportProgress(db, { appVersion: '1', now: () => 1 })));
  assert.equal(back.ok, true);
  assert.equal(back.db.prefs.playView, 'both');
});
