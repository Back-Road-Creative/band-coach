// Play Along's own wording must go through t(), so Español shows Spanish (its older labels,
// status lines and errors were English literals). Scans src/ui/playalong.js for string literals
// that put English words on screen, checks every playalong.* key it uses is in en and es with the
// same {params}, and that each call site passes exactly the params its string declares.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { en, es } from '../../src/core/i18n.js';

const SRC = readFileSync(fileURLToPath(new URL('../../src/ui/playalong.js', import.meta.url)), 'utf8');
const CODE = SRC.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"])\/\/[^\n]*/g, '$1'); // comments are not shown

// Literal text -> why it may stay English.
const ALLOWED = {
  'Play Along': 'the panel name on its tool button stays English, as the README says',
  'audio is not available': 'an internal Error message, recorded for diagnostics, never shown',
  'no song': 'an internal Error message, recorded for diagnostics, never shown',
};

// Words a learner reads in one literal: element text plus aria-label/title/placeholder values.
function shownText(lit) {
  const attrs = [...lit.matchAll(/\b(?:aria-label|title|placeholder|alt)="([^"]*)/g)].map((m) => m[1]);
  return [lit.replace(/<[^>]*(>|$)/g, ' '), ...attrs].join(' '); // a tag may run on into the next literal
}

const literals = [];
for (const m of CODE.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g)) {
  const before = CODE.slice(Math.max(0, m.index - 20), m.index);
  if (/\bt\(\s*$/.test(before)) continue; // a t() key
  const body = m[0].slice(1, -1);
  literals.push({ body, line: CODE.slice(0, m.index).split('\n').length });
}

test('the scan finds literals (a scan that finds none proves nothing)', () => {
  assert.ok(literals.length > 50, 'found ' + literals.length);
});

test('no Play Along literal puts English words on screen (or it is allowlisted with a reason)', () => {
  const bad = literals.filter(({ body }) => {
    if (body in ALLOWED) return false;
    if (/^[a-z][\w:/*#.-]*$/.test(body)) return false; // one lower-case token: an id, class, event or key name
    const text = shownText(body).replace(/&\w+;/g, ' ');
    return /[A-Z][a-z]/.test(text) || (/[A-Za-z]{2,}/.test(text) && /\S\s+\S/.test(text.trim()));
  });
  assert.deepEqual(bad.map((l) => `playalong.js:${l.line} ${l.body.slice(0, 70)}`), []);
});

test('every api.say() in Play Along passes t()', () => {
  const calls = [...CODE.matchAll(/\bsay\(\s*([^,)]*)/g)].map((m) => m[1].trim());
  assert.ok(calls.length >= 2, 'found ' + calls.length);
  assert.deepEqual(calls.filter((a) => !/^t\('playalong\.[\w.]+'/.test(a)), []);
});

const params = (s) => [...new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
const used = new Set([...SRC.matchAll(/'(playalong\.[\w.]+)'/g)].map((m) => m[1])); // t(), tx() and t(cond ? 'a' : 'b')

test('every playalong.* key is in en and es with the same {params}, Spanish, and used', () => {
  assert.ok(used.size >= 30, 'used ' + used.size);
  for (const k of used) {
    assert.equal(typeof en[k], 'string', 'en missing ' + k);
    assert.equal(typeof es[k], 'string', 'es missing ' + k);
    assert.deepEqual(params(es[k]), params(en[k]), 'param mismatch ' + k);
    assert.notEqual(es[k], en[k], 'es is still English for ' + k);
  }
  for (const k of Object.keys(en)) if (k.startsWith('playalong.')) assert.ok(used.has(k), 'unused key ' + k);
});

// Splits at depth-0 commas from `start` (just after an opening brace) to its closing bracket.
function topLevelArgs(src, start) {
  const args = []; let depth = 0, cur = '', q = null;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (q) { cur += c; if (c === '\\') { cur += src[++i]; } else if (c === q) q = null; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; cur += c; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    if (c === ')' || c === ']' || c === '}') { if (depth === 0) { args.push(cur.trim()); return args; } depth--; }
    if (c === ',' && depth === 0) { args.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  return args;
}

test('each t(playalong.*, {...}) call site passes exactly the params its string declares', () => {
  for (const m of SRC.matchAll(/\bt\(\s*'(playalong\.[\w.]+)'\s*(,\s*\{)?/g)) {
    const passed = m[2] ? topLevelArgs(SRC, m.index + m[0].length).map((a) => /^\s*(\w+)/.exec(a)[1]).sort() : [];
    assert.deepEqual(passed, params(en[m[1]]), m[1]);
  }
});
