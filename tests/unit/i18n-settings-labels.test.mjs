// Every visible word in Settings sits on a data-i18n marker (src/index.html) with
// a key in the string table, so the screen reads from the one table a language
// would be added to. The scan removes every element that carries a marker,
// strips the remaining tags, and expects nothing left to read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { en } from '../../src/core/i18n.js';

const html = readFileSync(fileURLToPath(new URL('../../src/index.html', import.meta.url)), 'utf8');
const start = html.indexOf('<section id="settingsView"');
const end = html.indexOf('</section>', start);
const settings = html.slice(start, end);

test('every visible word in Settings sits on a data-i18n marker', () => {
  assert.ok(start >= 0 && end > start, 'the Settings section was found');
  let rest = settings;
  rest = rest.replace(/<(\w+)\b[^>]*\bdata-i18n="[^"]+"[^>]*>[^<]*<\/\1>/g, ' ');
  rest = rest.replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/g, ' ').replace(/<[^>]+>/g, ' ');
  const leftover = rest.replace(/\s+/g, ' ').trim();
  assert.equal(leftover, '', 'Settings text with no data-i18n marker: ' + leftover);
});

test('every Settings marker has an English entry', () => {
  const ids = [...settings.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 20, 'the scan found the Settings markers (' + ids.length + ')');
  const missing = ids.filter((id) => !(id in en));
  assert.deepEqual(missing, []);
});
