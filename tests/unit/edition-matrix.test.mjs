// The edition matrix in docs/capabilities.md ("## Editions") against what the code offers each
// edition: the Windows app's preload exposes window.bandCoachSeparator; the downloaded file and the
// phone copy have none. A cell that drifts from muteOffer()/FEATURES fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURES } from '../../src/core/features.js';
import { muteOffer } from '../../src/core/mute-gates.js';

const doc = readFileSync(new URL('../../docs/capabilities.md', import.meta.url), 'utf8');
const section = doc.split('## Editions')[1].split('\n## ')[0];
const rows = section.split('\n').filter((l) => l.startsWith('|') && !l.startsWith('| ---'));
const head = rows[0].split('|').slice(1, -1).map((c) => c.trim());
const table = Object.fromEntries(rows.slice(1).map((l) => { const c = l.split('|').slice(1, -1).map((x) => x.trim()); return [c[0], Object.fromEntries(head.slice(1).map((h, i) => [h, c[i + 1]]))]; }));
const BRIDGE = { start() {}, cancel() {}, onProgress() {} };
const EDITIONS = { 'Downloaded file': undefined, 'Phone copy': undefined, 'Windows app': BRIDGE };
const CELL = { mute: 'yes', elsewhere: 'no (one line: works in the Windows app)' };

test('the matrix names the three editions', () => {
  assert.deepEqual(head.slice(1), Object.keys(EDITIONS));
});

test('each edition offers exactly what the matrix lists', () => {
  for (const [edition, bridge] of Object.entries(EDITIONS)) {
    assert.equal(table['Backing tracks'][edition], FEATURES.backingTracks ? 'yes' : 'no', 'Backing tracks, ' + edition);
    assert.equal(table['Mute a part'][edition], CELL[muteOffer(FEATURES.muteParts, bridge)] || 'no', 'Mute a part, ' + edition);
  }
});
