// Measures how long each development test file took in CI, for the lane split
// in build/ci-plan.mjs.
//
//   gh run view <run id> --log > ci.log
//   node build/ci-timings.mjs [--run <id>] [--commit <sha>] [--date <yyyy-mm-dd>] ci.log ... > tests/ci-timings.json
//
// node's TAP output gives each top-level test's duration_ms but not its file.
// It does print each file's tests together, so a test is credited to the one
// development file whose source declares that name (a template-literal name
// matches as a pattern); a name no file declares (built in a variable) goes to
// the file around it in the same TAP block. Nested subtests are inside their
// parent's time and are not added again. Tests of other files (the release
// gate every lane runs first) are left out. `_doc` and `measured` are kept from
// the current tests/ci-timings.json, with the flags given. Only `node:` built-ins.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { developmentFiles } from './ci-plan.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PREFIX = /^(?:[^\t\n]*\t[^\t\n]*\t)?\d{4}-\d\d-\d\dT[\d:.]+Z ?/;

// Every TAP block's top-level tests: [{ name, ms }].
function blocks(log) {
  const lines = log.split('\n').map((l) => l.replace(PREFIX, ''));
  const out = [];
  let cur = null;
  lines.forEach((line, i) => {
    if (line === 'TAP version 13') { cur = []; out.push(cur); return; }
    const m = cur && /^(?:ok|not ok) \d+ - (.*?)(?: # (?:SKIP|TODO)\b.*)?$/.exec(line);
    if (!m) return;
    let ms = 0;
    for (let j = i + 1; j < i + 8 && j < lines.length; j++) {
      const d = /^ {2}duration_ms: ([\d.]+)/.exec(lines[j]);
      if (d) { ms = Number(d[1]); break; }
      if (lines[j] === '  ...') break;
    }
    cur.push({ name: m[1].replace(/\\#/g, '#').replace(/\\\\/g, '\\'), ms });
  });
  return out;
}

// The names each file declares: exact strings, and patterns for template literals.
function declared(src) {
  const exact = new Set();
  const patterns = [];
  for (const m of src.matchAll(/\b(?:test|it|describe|suite)(?:\.\w+)?\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g)) {
    if (m[1] === '`' && m[2].includes('${')) {
      const parts = m[2].split(/\$\{[^}]*\}/).map((p) => p.replace(/\\(.)/g, '$1'));
      const literal = parts.join('').length;
      if (literal >= 8) patterns.push({ re: new RegExp('^' + parts.map(esc).join('.*') + '$', 's'), literal });
    } else exact.add(m[2].replace(/\\(.)/g, '$1'));
  }
  return { exact, patterns };
}

// sources: { path: source text } of the development files. Returns { path: seconds }.
export function fileSeconds(log, sources) {
  const files = Object.keys(sources);
  const decl = Object.fromEntries(files.map((f) => [f, declared(sources[f])]));
  const candidates = (name) => {
    const exact = files.filter((f) => decl[f].exact.has(name));
    if (exact.length) return exact;
    let best = 0, hits = [];
    for (const f of files) for (const p of decl[f].patterns) if (p.re.test(name)) {
      if (p.literal > best) { best = p.literal; hits = [f]; } else if (p.literal === best && !hits.includes(f)) hits.push(f);
    }
    return hits;
  };
  const seconds = {};
  for (const tests of blocks(log)) {
    const cands = tests.map((t) => candidates(t.name));
    const owner = cands.map((c) => (c.length === 1 ? c[0] : null));
    tests.forEach((t, i) => {
      if (owner[i]) return;
      let p = i - 1; while (p >= 0 && !owner[p]) p--;
      let n = i + 1; while (n < tests.length && !owner[n]) n++;
      const near = [owner[p], owner[n]].filter(Boolean);
      owner[i] = cands[i].find((f) => near.includes(f))
        || (!cands[i].length && near.length && near.every((f) => f === near[0]) ? near[0] : null);
    });
    tests.forEach((t, i) => { if (owner[i]) seconds[owner[i]] = (seconds[owner[i]] || 0) + t.ms / 1000; });
  }
  return Object.fromEntries(Object.entries(seconds).sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, s]) => [f, Math.round(s * 10) / 10]));
}

function main(argv) {
  const flags = {};
  const logs = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) flags[argv[i].slice(2)] = argv[++i];
    else logs.push(argv[i]);
  }
  if (!logs.length) throw new Error('usage: ci-timings.mjs [--run <id>] [--commit <sha>] [--date <d>] <log> ...');
  const files = developmentFiles(['test:root', 'test:build', 'test:char', 'test:unit']);
  const sources = Object.fromEntries(files.map((f) => [f, readFileSync(join(root, f), 'utf8')]));
  const seconds = fileSeconds(logs.map((l) => readFileSync(l, 'utf8')).join('\n'), sources);
  const current = JSON.parse(readFileSync(join(root, 'tests', 'ci-timings.json'), 'utf8'));
  const measured = { ...current.measured };
  if (flags.run) measured.run = Number(flags.run);
  if (flags.commit) measured.commit = flags.commit;
  if (flags.date) measured.date = flags.date;
  process.stdout.write(JSON.stringify({ _doc: current._doc, measured, seconds }, null, 1) + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
