// build/ci-timings.mjs turns a CI log into tests/ci-timings.json: the seconds
// each development test file took, which build/ci-plan.mjs splits the lanes by.
// node's TAP output does not name a test's file, but it prints each file's tests
// together, so a test is credited to the file whose source declares its name,
// and a name no file declares exactly goes to the file around it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileSeconds } from '../../build/ci-timings.mjs';

const sources = {
  'tests/unit/a.test.mjs': "test('alpha one', () => {});\nfor (const n of [7]) test(`beta ${n} runs`, () => {});\n",
  'tests/unit/b.test.mjs': "describe('suite d', () => { it('inner', () => {}); });\ntest('gamma', () => {});\nconst name = 'built elsewhere';\ntest(name, () => {});\n",
};
const tap = (rows) => ['TAP version 13', ...rows.flatMap(([name, ms]) => [
  `# Subtest: ${name}`, `ok 1 - ${name}`, '  ---', `  duration_ms: ${ms}`, "  type: 'test'", '  ...']), '1..1', '# tests 1'];
// As `gh run view --log` prints it: job, step, timestamp, then the line.
const asLog = (job, lines) => lines.map((l, i) => `${job}\tsuite\t2026-12-20T18:46:${String(i % 60).padStart(2, '0')}.0000000Z ${l}`).join('\n');

test('each top-level test is credited to its file, across lanes, and other files are left out', () => {
  const log = [
    asLog('development-1 / lane', tap([['a release gate test', 9000]])), // tests/release: not a development file
    asLog('development-1 / lane', tap([['alpha one', 1000], ['beta 7 runs', 500], ['gamma', 250]])),
    asLog('development-2 / lane', tap([['suite d', 2000], ['built elsewhere', 125]])),
  ].join('\n');
  assert.deepEqual(fileSeconds(log, sources), { 'tests/unit/a.test.mjs': 1.5, 'tests/unit/b.test.mjs': 2.4 });
});

test('a nested subtest is not counted twice; plain logs without the job prefix work too', () => {
  const lines = ['TAP version 13', '# Subtest: suite d', '    # Subtest: inner', '    ok 1 - inner', '      ---', '      duration_ms: 1900', '      ...',
    'ok 1 - suite d', '  ---', '  duration_ms: 2000', "  type: 'suite'", '  ...'];
  assert.deepEqual(fileSeconds(lines.join('\n'), sources), { 'tests/unit/b.test.mjs': 2 });
});
