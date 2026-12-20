// "Wait for me" (plan Part C) is a saved pref, sanitized on load and carried by
// the progress file (Save a backup / Restore) like the others. Off is the
// default and is not stored, so older profiles read back unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeDB } from '../../src/core/sanitize-db.js';
import { exportProgress, importProgress } from '../../src/core/progress-file.js';

const deps = { MODS: { kbd: {} }, MOD_IDS: ['kbd'], WIND_KINDS: {}, VOICE_KINDS: {}, LOCALES: [], NOTATE_MOD_IDS: [], sanitizeModel: (x) => x, sanitizePanelData: () => ({}), skillMap: {} };
const load = (prefs) => sanitizeDB({ prefs }, 0, 0, deps).prefs;

test('on is kept as true; off and anything else leave no field', () => {
  assert.equal(load({ waitForMe: true }).waitForMe, true);
  for (const v of [false, 'true', 1, null, {}, [], undefined]) assert.equal('waitForMe' in load({ waitForMe: v }), false, String(v));
});

test('the choice survives a progress-file round trip', () => {
  const db = { v: 1, mods: {}, sessions: [], prefs: { mod: 'drum-kit', waitForMe: true }, custom: [] };
  const back = importProgress(JSON.stringify(exportProgress(db, { appVersion: '1', now: () => 1 })));
  assert.equal(back.ok, true);
  assert.equal(back.db.prefs.waitForMe, true);
});
