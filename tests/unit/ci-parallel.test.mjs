import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  planSelection, planLanes, aggregateResults, developmentFiles, shardFiles, shardManifest,
  DEVELOPMENT_SHARDS, LANE_TIMEOUT,
} from '../../build/ci-plan.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const all = ['test:root', 'test:build', 'test:char', 'test:unit'];
const sha = 'a'.repeat(40);
const seconds = JSON.parse(readFileSync(new URL('../ci-timings.json', import.meta.url), 'utf8')).seconds;
const SHARDS = Array.from({ length: DEVELOPMENT_SHARDS }, (_, i) => i + 1);
const plan = (selection) => {
  const p = planSelection(selection);
  return planLanes(p, developmentFiles(p.development));
};
const expectedFor = (p) => shardFiles(developmentFiles(p.development), seconds, p.shards)
  .map((s) => shardManifest(s.index, p.shards, s.files));
const result = (selection, shard) => ({
  verdict: 'READY', selection, facts: { sha }, ...(shard ? { shard } : {}),
  steps: { gate: { rc: 0, outcome: 'success' }, suite: { rc: 0, outcome: 'success' } },
  releaseRun: selection.includes('test:release') ? 'ran' : 'not run (narrow selection)',
});
const evaluate = (p, overrides = {}) => {
  const expectedShards = expectedFor(p);
  return aggregateResults({
    planResult: 'success', plan: p, sha, expectedShards,
    developmentResults: SHARDS.map((k) => (k <= p.shards ? 'success' : 'skipped')),
    developmentReports: SHARDS.map((k) => (k <= p.shards ? result(p.development, expectedShards[k - 1]) : null)),
    releaseResult: p.release ? 'success' : 'skipped',
    release: p.release ? result(['test:release']) : null,
    ...overrides,
  });
};
const replace = (list, i, value) => list.map((x, j) => (j === i ? value : x));

test('full selection covers every family once in independent development/release jobs', () => {
  assert.deepEqual(planSelection(['test:all']), { development: all, release: true });
  assert.equal(plan(['test:all']).shards, DEVELOPMENT_SHARDS);
});
test('a narrow PR keeps its selected coverage and does not invent release work', () => {
  assert.deepEqual(planSelection(['test:unit', 'test:build']), {
    development: ['test:build', 'test:unit'], release: false,
  });
  assert.deepEqual(planSelection(['test:release']), { development: [], release: true });
});
test('empty selection widens to full; invalid family names cannot become shell commands', () => {
  assert.deepEqual(planSelection([]), planSelection(['test:all']));
  for (const selection of [['test:bad'], ['test:unit; echo injected'], ['test:all', 'bad']]) {
    assert.throws(() => planSelection(selection), /unknown/);
  }
});
test('aggregate accepts complete successful full and narrow runs', () => {
  for (const selected of [['test:all'], ['test:unit'], ['test:root'], ['test:release']]) {
    const r = evaluate(plan(selected));
    assert.equal(r.verdict, 'READY', `${selected}: ${r.reasons.join(' | ')}`);
  }
});
test('a failure, cancellation or missing selected job cannot become a green aggregate', () => {
  const p = plan(['test:all']);
  for (const status of ['failure', 'cancelled', 'skipped', '', undefined]) {
    assert.equal(evaluate(p, { planResult: status }).verdict, 'NOT READY', `plan: ${status}`);
    assert.equal(evaluate(p, { releaseResult: status }).verdict, 'NOT READY', `release: ${status}`);
    for (const k of SHARDS) {
      const developmentResults = replace(SHARDS.map(() => 'success'), k - 1, status);
      assert.equal(evaluate(p, { developmentResults }).verdict, 'NOT READY', `development-${k}: ${status}`);
    }
  }
});
test('aggregate requires every shard report from this candidate, its exact families and its exact files', () => {
  const p = plan(['test:all']);
  const expected = expectedFor(p);
  const good = SHARDS.map((k) => result(all, expected[k - 1]));
  for (const k of SHARDS) {
    const mine = expected[k - 1];
    for (const bad of [null, {}, result(['test:unit'], mine), { ...result(all, mine), facts: { sha: 'b'.repeat(40) } },
      { ...result(all, mine), verdict: 'NOT READY' },
      result(all), // no shard manifest
      result(all, { ...mine, index: k === 1 ? 2 : 1 }), // another shard's report
      result(all, { ...mine, of: p.shards + 1 }),
      result(all, { ...mine, sha256: 'f'.repeat(64) }), // ran a different file set
      { ...result(all, mine), steps: { gate: { rc: 1, outcome: 'failure' }, suite: { rc: 0, outcome: 'success' } } },
      { ...result(all, mine), steps: { gate: { rc: 0, outcome: 'success' }, suite: { rc: 1, outcome: 'failure' } } }]) {
      const r = evaluate(p, { developmentReports: replace(good, k - 1, bad) });
      assert.equal(r.verdict, 'NOT READY', `development-${k}: ${JSON.stringify(bad)?.slice(0, 120)}`);
    }
  }
  assert.equal(evaluate(p, { release: { ...result(['test:release']), releaseRun: 'missing' } }).verdict, 'NOT READY');
});
test('an unselected job must be skipped; malformed/empty plans fail closed', () => {
  const p = plan(['test:unit']);
  assert.equal(evaluate(p, { releaseResult: 'failure' }).verdict, 'NOT READY');
  const rel = plan(['test:release']);
  for (const k of SHARDS) {
    const developmentResults = replace(SHARDS.map(() => 'skipped'), k - 1, 'success');
    assert.equal(evaluate(rel, { developmentResults }).verdict, 'NOT READY', `development-${k} ran when no shard was planned`);
  }
  for (const invalid of [null, {}, { development: [], release: false, shards: 0 },
    { development: ['test:all'], release: false, shards: 1 },
    { ...p, shards: 0 }, { ...p, shards: DEVELOPMENT_SHARDS + 1 }, { ...p, shards: '2' },
    { ...rel, shards: 1 }]) {
    assert.equal(evaluate(p, { plan: invalid }).verdict, 'NOT READY', JSON.stringify(invalid));
  }
  // The plan's shard count must be the one the candidate's own file list gives.
  assert.equal(evaluate(p, { expectedShards: expectedFor(p).slice(1) }).verdict, 'NOT READY');
});

const read = (name) => readFileSync(`${ROOT}.github/workflows/${name}`, 'utf8');
const workflow = read('ci.yml');
const laneFile = read('test-lane.yml');
function job(name, text = workflow) {
  const m = new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [a-z][\\w-]*:|$(?![\\s\\S]))`, 'm').exec(text);
  assert.ok(m, `missing job ${name}`);
  return m[1];
}
const laneJobs = () => [...SHARDS.map((k) => [`development-${k}`, 'development', k]), ['release', 'release', 0]];
// The suite step's shell script, with the YAML indentation taken off.
const suiteScript = () => job('lane', laneFile).split('      - id: suite\n')[1].split('      - name: summarise')[0]
  .split('        run: |\n')[1].replace(/^          /gm, '');

test('each lane is its own hosted job that waits only for the plan', () => {
  for (const [name, lane, shard] of laneJobs()) {
    const body = job(name);
    assert.match(body, /needs: plan\n/);
    assert.match(body, /uses: \.\/\.github\/workflows\/test-lane\.yml\n/);
    assert.match(body, /github\.event\.repository\.private == false/);
    assert.match(body, new RegExp(`\\n      lane: ${lane}\\n`));
    assert.match(body, new RegExp(`\\n      name: ${name}\\n`));
    assert.match(body, new RegExp(`\\n      timeout-minutes: ${LANE_TIMEOUT[lane]}\\n`));
    if (lane === 'development') {
      assert.match(body, new RegExp(`fromJSON\\(needs\\.plan\\.outputs\\.plan\\)\\.shards >= ${shard}\\b`), `${name} runs only when the plan has that shard`);
      assert.match(body, new RegExp(`\\n      shard: ${shard}\\n`));
      assert.match(body, /\n      shards: \$\{\{ fromJSON\(needs\.plan\.outputs\.plan\)\.shards \}\}\n/);
      assert.match(body, /\n      families: \$\{\{ join\(fromJSON\(needs\.plan\.outputs\.plan\)\.development, ' '\) \}\}\n/);
    } else assert.match(body, /fromJSON\(needs\.plan\.outputs\.plan\)\.release\b/);
  }
  const names = [...workflow.slice(workflow.indexOf('\njobs:\n')).matchAll(/^  ([a-z][\w-]*):\n/gm)].map((m) => m[1]);
  assert.deepEqual(names, ['plan', ...laneJobs().map(([n]) => n), 'test'], 'one job per planned shard, no more');
});
test('the lane workflow is only callable, runs on a hosted runner and takes its budget from the caller', () => {
  assert.match(laneFile, /^on:\n  workflow_call:\n/m);
  assert.doesNotMatch(laneFile, /^  (?:push|pull_request|schedule|workflow_dispatch):/m);
  const body = job('lane', laneFile);
  assert.match(body, /runs-on: ubuntu-latest/);
  assert.match(body, /if: github\.event\.repository\.private == false/);
  assert.match(body, /timeout-minutes: \$\{\{ inputs\.timeout-minutes \}\}/);
  assert.match(laneFile, /\n {6}report:\n(?: {8}.*\n)*? {8}value: \$\{\{ jobs\.lane\.outputs\.report \}\}\n/);
});
test('a development shard runs exactly its planned files through test:files, never an empty run', (t) => {
  const pkg = JSON.parse(readFileSync(`${ROOT}package.json`, 'utf8'));
  // The same runner and flags as npm test, so a shard is a slice of npm test.
  assert.ok(pkg.scripts.test.startsWith(pkg.scripts['test:files'] + ' '), 'npm test and test:files share their node --test flags');
  const dir = mkdtempSync(join(tmpdir(), 'bc-shard-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'npm'), `#!/bin/bash
if [ "$*" = "run build" ]; then [ "\${FAIL_BUILD:-0}" = 0 ] || exit 71; exit 0; fi
if [ "$1 $2 $3" = "run test:files --" ]; then shift 3; printf '%s\\n' "$@" > "$RUNNER_TEMP/ran.txt"; exit 0; fi
exit 73
`, { mode: 0o755 });
  const run = (env) => {
    rmSync(join(dir, 'ran.txt'), { force: true });
    const r = spawnSync('bash', ['-c', suiteScript()], { cwd: ROOT, encoding: 'utf8', timeout: 30000,
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, RUNNER_TEMP: dir, LANE: 'development', ...env } });
    return { ...r, ran: existsSync(join(dir, 'ran.txt')) ? readFileSync(join(dir, 'ran.txt'), 'utf8').trim().split('\n') : null };
  };
  const files = developmentFiles(all);
  const shards = shardFiles(files, seconds, DEVELOPMENT_SHARDS);
  const ran = [];
  for (const k of SHARDS) {
    const r = run({ FAMILIES: all.join(' '), SHARD: String(k), SHARDS: String(DEVELOPMENT_SHARDS) });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.deepEqual(r.ran, shards[k - 1].files, `development-${k} runs its planned files, longest first`);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'shard.json'), 'utf8')), shardManifest(k, DEVELOPMENT_SHARDS, shards[k - 1].files));
    assert.equal(readFileSync(join(dir, 'selection.txt'), 'utf8').trim(), all.join(' '));
    assert.equal(readFileSync(join(dir, 'suite.rc'), 'utf8').trim(), '0');
    ran.push(...r.ran);
  }
  assert.deepEqual(ran.sort(), [...files].sort(), 'together the shards run every development file once');
  // A shard the plan does not have, a count that is not this tree's, or a failed
  // build fails the step before any test starts.
  for (const env of [{ SHARD: '0' }, { SHARD: String(DEVELOPMENT_SHARDS + 1) }, { SHARDS: '1' }, { FAIL_BUILD: '1' }, { FAMILIES: '' }]) {
    const r = run({ FAMILIES: all.join(' '), SHARD: '1', SHARDS: String(DEVELOPMENT_SHARDS), ...env });
    assert.notEqual(r.status, 0, JSON.stringify(env));
    assert.equal(r.ran, null, `${JSON.stringify(env)}: no test may start`);
    assert.notEqual(readFileSync(join(dir, 'suite.rc'), 'utf8').trim(), '0');
  }
});
test('one final test check always evaluates every lane result', () => {
  const body = job('test');
  assert.match(body, new RegExp(`needs: \\[plan, ${laneJobs().map(([n]) => n).join(', ')}\\]`));
  assert.match(body, /always\(\)/);
  assert.match(body, /node build\/ci-plan\.mjs aggregate/);
  assert.match(body, /needs\.plan\.result/);
  for (const [name] of laneJobs()) {
    const env = name.toUpperCase().replace('-', '_');
    assert.ok(body.includes(`${env}_RESULT: \${{ needs.${name}.result }}`), `${name} result`);
    assert.ok(body.includes(`${env}_REPORT: \${{ needs.${name}.outputs.report }}`), `${name} report`);
  }
});
test('release shell builds its development fixture in isolation and stops on build failure', (t) => {
  const script = suiteScript();
  const dir = mkdtempSync(join(tmpdir(), 'bc-release-prerequisite-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const npm = join(dir, 'npm');
  writeFileSync(npm, `#!/bin/bash
if [ "$*" = "run build" ]; then
  [ "\${FAIL_BUILD:-0}" = 0 ] || exit 71
  touch "$RUNNER_TEMP/development-html"
elif [ "$*" = "run test:release" ]; then
  touch "$RUNNER_TEMP/release-started"
  [ -f "$RUNNER_TEMP/development-html" ] || exit 72
else
  exit 73
fi
`, { mode: 0o755 });
  for (const fail of ['0', '1']) {
    for (const file of ['development-html', 'release-started']) rmSync(join(dir, file), { force: true });
    const run = spawnSync('bash', ['-c', script], {
      cwd: dir, env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, RUNNER_TEMP: dir, FAIL_BUILD: fail, LANE: 'release' },
      encoding: 'utf8', timeout: 15000,
    });
    assert.equal(run.status, fail === '0' ? 0 : 71, run.stderr);
    assert.equal(existsSync(join(dir, 'release-started')), fail === '0');
    assert.equal(readFileSync(join(dir, 'suite.rc'), 'utf8').trim(), fail === '0' ? '0' : '71');
    assert.equal(readFileSync(join(dir, 'selection.txt'), 'utf8').trim(), 'test:release');
  }
});
test('no new paid runner, cache, or summary artifacts are introduced', () => {
  for (const text of [workflow, laneFile]) {
    assert.equal((text.match(/runs-on:/g) || []).length, (text.match(/runs-on: ubuntu-latest/g) || []).length);
    assert.doesNotMatch(text, /actions\/cache@|--test-concurrency=\d/);
  }
  assert.equal((workflow.match(/runs-on:/g) || []).length, 2, 'plan and test; the lanes run in test-lane.yml');
  assert.equal((laneFile.match(/runs-on:/g) || []).length, 1);
  assert.equal((workflow.match(/github\.event\.repository\.private == false/g) || []).length, 2 + laneJobs().length);
  assert.equal((workflow.match(/name: run-summary-/g) || []).length, 1);
  for (const [name] of laneJobs()) assert.doesNotMatch(job(name), /keep-summary/, 'ci.yml keeps one aggregate run summary');
});

test('real CLI emits a plan and blocks missing evidence while saving the aggregate report', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bc-parallel-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('../../build/ci-plan.mjs', import.meta.url));
  const env = { ...process.env, GITHUB_OUTPUT: join(dir, 'outputs'), GITHUB_SHA: sha,
    GITHUB_EVENT_NAME: 'push', GITHUB_STEP_SUMMARY: join(dir, 'summary'), RUNNER_TEMP: dir };
  delete env.NODE_TEST_CONTEXT;
  const run = (mode, extra = {}) => spawnSync(process.execPath, [cli, mode], {
    cwd: dir, encoding: 'utf8', env: { ...env, ...extra }, timeout: 10000,
  });
  assert.equal(run('plan').status, 0);
  const p = JSON.parse(readFileSync(env.GITHUB_OUTPUT, 'utf8').trim().slice(5));
  assert.deepEqual(p, plan(['test:all']));
  const failure = run('aggregate', { PLAN: JSON.stringify(p), PLAN_RESULT: 'success' });
  assert.equal(failure.status, 1, failure.stderr);
  assert.ok(existsSync(join(dir, 'dist/test-artifacts/run-summary.json')));
  const expected = expectedFor(p);
  const pass = run('aggregate', { PLAN: JSON.stringify(p), PLAN_RESULT: 'success', RELEASE_RESULT: 'success',
    RELEASE_REPORT: JSON.stringify(result(['test:release'])),
    ...Object.fromEntries(SHARDS.flatMap((k) => [[`DEVELOPMENT_${k}_RESULT`, 'success'],
      [`DEVELOPMENT_${k}_REPORT`, JSON.stringify(result(all, expected[k - 1]))]])),
  });
  assert.equal(pass.status, 0, pass.stderr + pass.stdout);
  const report = JSON.parse(readFileSync(join(dir, 'dist/test-artifacts/run-summary.json')));
  assert.equal(report.verdict, 'READY');
  // report mode must emit parseable compact JSON for GitHub job outputs, with
  // the shard manifest the suite step wrote.
  writeFileSync(join(dir, 'dist/test-artifacts/run-summary.json'), JSON.stringify({
    ...result(['test:release']), reasons: [], steps: {
      gate: { rc: 0, outcome: 'success', blocks: [] }, suite: { rc: 0, outcome: 'success', blocks: [] },
    },
  }));
  writeFileSync(join(dir, 'shard.json'), JSON.stringify(expected[0]));
  assert.equal(run('report').status, 0);
  const line = readFileSync(env.GITHUB_OUTPUT, 'utf8').split('\n').find((s) => s.startsWith('report='));
  const compact = JSON.parse(line.slice(7));
  assert.equal(compact.facts.sha, sha);
  assert.deepEqual(compact.shard, expected[0]);
});
