// Writes the Run sheet's copied results into the newest "## Candidate:" section of
// docs/release-acceptance-record.md, in the row format build/check-acceptance-record.mjs reads.
//
//   node build/record-results.mjs pc.txt phone.txt windows.txt
//   node build/record-results.mjs --row "S1: packaged app separates a real song on a Windows machine=Pass. <run link>, <numbers>." pc.txt
//   pbpaste | node build/record-results.mjs -          (one sitting from standard input)
//   --record <file>   another record file      --dry-run   print the rows, write nothing
//
// Each file is one press of the Run sheet's "Copy results" (preview and test builds only,
// src/core/run-sheet.js buildResultsText):
//
//   Band Coach real-use results
//   Copy tested: preview of main at <commit>
//   Where: <browser and device>
//   Copied: <date>
//
//   <row name> | Pass | <note> | <date>
//     <an extra line for the row above, e.g. K3's saved pads>
//   <P3's name> | Pass (drums half only; ...) | <note> | <date>
//   Test song: ...                         (ignored)
//   Not answered on this device: ...       (ignored)
//
// A row is written "Pass. <note>. <Copy tested>, <where>, <date>." under the name
// docs/required-real-use-rows.json spells. P3 is one row run in two halves (drums on the PC, guitar
// on the phone): it stays **open** until both are in, and fails if either failed. A row with no
// result here is left as it is. Results for a commit the candidate section does not name are
// refused: a real-use result counts only for the commit it was run on (docs/real-use-run-sheet.md).
// Tested by tests/unit/record-results.test.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REQUIRED = JSON.parse(readFileSync(new URL('../docs/required-real-use-rows.json', import.meta.url), 'utf8')).rows;
const HEAD = 'Band Coach real-use results';
const HALVED = 'P3 Wait for me never held on a note you had played';
const HALVES = ['drums', 'guitar'];

const cell = (s) => String(s == null ? '' : s).replace(/\s*\|\s*/g, ' / ').replace(/\s+/g, ' ').trim();
const sentence = (s) => { const t = cell(s); return !t || t.toLowerCase() === 'no note' ? '' : /[.!?]$/.test(t) ? t : t + '.'; };
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// One "Copy results" text -> { copy, commit, where, copied, rows: [{ name, result, half, note, at, extra }] }.
export function parseResults(text, required = REQUIRED) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const start = lines.findIndex((l) => l.trim() === HEAD);
  if (start === -1) throw new Error(`this is not the Run sheet's copied results: no "${HEAD}" line`);
  const head = (label) => {
    const l = lines.slice(start, start + 6).find((x) => x.startsWith(label + ': '));
    if (!l) throw new Error(`the copied results have no "${label}:" line`);
    return l.slice(label.length + 2).trim();
  };
  const copy = head('Copy tested'), where = head('Where'), copied = head('Copied');
  const commit = (copy.match(/\b[0-9a-f]{7,40}\b/i) || [null])[0];
  if (!commit) throw new Error(`"Copy tested: ${copy}" names no commit`);
  const rows = [];
  for (const raw of lines.slice(start + 1)) {
    if (!raw.trim()) continue;
    if (/^(Copy tested|Where|Copied|Test song|Not answered on this device): /.test(raw) || raw.trim() === 'Nothing answered yet.') continue;
    if (/^\s/.test(raw)) { if (rows.length) rows[rows.length - 1].extra.push(raw.trim()); continue; }
    const parts = raw.split(' | ');
    if (parts.length < 4) throw new Error(`cannot read this line of the copied results (want "name | Pass or Fail | note | date"): ${raw}`);
    const name = parts[0].trim(), at = parts[parts.length - 1].trim(), note = parts.slice(2, -1).join(' / ').trim();
    if (!required.includes(name)) throw new Error(`"${name}" is not a required row (docs/required-real-use-rows.json); the Run sheet and the release check must use the same names`);
    const m = /^(Pass|Fail)(?: \((\w+) half only[^)]*\))?$/.exec(parts[1].trim());
    if (!m) throw new Error(`row "${name}": the result must be Pass or Fail, got "${parts[1].trim()}"`);
    rows.push({ name, result: m[1], half: m[2] || null, note, at, extra: [] });
  }
  return { copy, commit, where, copied, rows };
}

const proof = (sitting, row) => `${upper(sitting.copy)}, ${sitting.where}, ${row.at || sitting.copied}.`;
const body = (sitting, row) => [sentence(row.note), ...row.extra.map(sentence), proof(sitting, row)].filter(Boolean).join(' ');

// Sittings (parseResults) and extra { name, value } rows -> { rows: Map(name -> value), commits }.
// A later sitting's answer for the same row (or the same half) replaces an earlier one.
export function mergeResults(sittings, extra = []) {
  const rows = new Map(), halves = {};
  for (const s of sittings) {
    for (const r of s.rows) {
      if (r.name === HALVED) { halves[r.half || 'whole'] = { s, r }; continue; }
      rows.set(r.name, `${r.result}. ${body(s, r)}`);
    }
  }
  if (halves.whole) rows.set(HALVED, `${halves.whole.r.result}. ${body(halves.whole.s, halves.whole.r)}`);
  else if (HALVES.some((h) => halves[h])) {
    const have = HALVES.filter((h) => halves[h]), missing = HALVES.filter((h) => !halves[h]);
    const part = (h, withResult) => `${upper(h)} half: ${withResult ? halves[h].r.result + '. ' : ''}${body(halves[h].s, halves[h].r)}`;
    if (missing.length) rows.set(HALVED, `**open**: the ${missing[0]} half has not been run. ${have.map((h) => part(h, true)).join(' ')}`);
    else rows.set(HALVED, `${have.every((h) => halves[h].r.result === 'Pass') ? 'Pass' : 'Fail'}. ${have.map((h) => part(h, false)).join(' ')}`);
  }
  for (const e of extra) rows.set(e.name, cell(e.value));
  return { rows, commits: [...new Set(sittings.map((s) => s.commit.toLowerCase()))] };
}

// Writes merged rows into the newest candidate section. -> { text, written, open } (open: required
// rows still without a result, as the release check will see them).
export function applyResults(recordText, merged, required = REQUIRED) {
  const lines = recordText.split('\n');
  let start = -1;
  lines.forEach((l, i) => { if (/^## Candidate:/.test(l)) start = i; });
  if (start === -1) throw new Error('no "## Candidate:" section in the record');
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end === -1) end = lines.length;
  const first = (l) => (l.startsWith('|') ? l.split('|')[1].trim() : null);
  const named = (lines.slice(start, end).join('\n').match(/\b[0-9a-f]{7,40}\b/gi) || []).map((h) => h.toLowerCase());
  for (const c of merged.commits) {
    if (!named.some((h) => h.startsWith(c) || c.startsWith(h))) {
      throw new Error(`these results were run on ${c}, which is not the candidate the newest section names (${lines[start]}). Record the candidate first, or run the rows again on it.`);
    }
  }
  const written = [];
  for (const [name, value] of merged.rows) {
    const row = `| ${name} | ${value} |`;
    const at = lines.findIndex((l, i) => i > start && i < end && first(l) === name);
    if (at !== -1) lines[at] = row;
    else {
      let before = lines.findIndex((l, i) => i > start && i < end && first(l) === 'Reviewer / date');
      if (before === -1) { before = end; while (before > start && !lines[before - 1].startsWith('|')) before--; }
      lines.splice(before, 0, row);
      end++;
    }
    written.push(name);
  }
  const open = required.filter((name) => {
    const l = lines.find((x, i) => i > start && i < end && first(x) === name);
    const value = l ? l.split('|').slice(2, -1).join('|') : '';
    return !value.trim() || /\*\*(open\b|Pending\.|Not run|device-only\b)/i.test(value);
  });
  return { text: lines.join('\n'), written, open };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let record = fileURLToPath(new URL('../docs/release-acceptance-record.md', import.meta.url)), dry = false;
  const files = [], extra = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--record') record = args[++i];
    else if (args[i] === '--dry-run') dry = true;
    else if (args[i] === '--row') {
      const v = args[++i] || '', eq = v.indexOf('=');
      if (eq < 1 || !REQUIRED.includes(v.slice(0, eq))) { console.error(`--row wants "<required row name>=<result>", got: ${v}`); process.exit(2); }
      extra.push({ name: v.slice(0, eq), value: v.slice(eq + 1) });
    } else files.push(args[i]);
  }
  if (!files.length && !extra.length) { console.error('usage: record-results.mjs [--record <file>] [--dry-run] [--row "<name>=<result>"] <copied results file | -> ...'); process.exit(2); }
  try {
    const sittings = files.map((f) => parseResults(readFileSync(f === '-' ? 0 : f, 'utf8')));
    const out = applyResults(readFileSync(record, 'utf8'), mergeResults(sittings, extra));
    if (!dry) writeFileSync(record, out.text);
    for (const name of out.written) console.log((dry ? 'would write: ' : 'wrote: ') + out.text.split('\n').filter((l) => l.startsWith(`| ${name} |`)).pop());
    console.log(out.open.length ? `Still without a result (${out.open.length}): ${out.open.join('; ')}` : 'Every required real-use row has a result.');
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
