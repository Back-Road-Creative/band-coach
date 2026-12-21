// CI-only planning and aggregation. Local npm test keeps its existing hooks.
// No network, new dependency, cache or artifact transfer between worker jobs.
//
//   node build/ci-plan.mjs plan        the plan job: families, shards, lanes
//   node build/ci-plan.mjs files       a development lane: print its shard's files
//   node build/ci-plan.mjs report      a lane: its compact report as a job output
//   node build/ci-plan.mjs aggregate   the final `test` job: one verdict
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectFamilies, loadManifest, globToRegExp } from './ci-select.mjs';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// The development files run in this many parallel jobs (development-1..N in
// ci.yml; weekly-current-browser.yml takes the same lanes from the plan). The
// split is by the seconds each file took in CI, tests/ci-timings.json;
// tests/unit/ci-shards.test.mjs fails when the measured split no longer fits
// under 15 minutes per job, which is the signal to raise this number.
export const DEVELOPMENT_SHARDS = 3;
// Each lane's timeout-minutes. The time alarm (build/ci-time-alarm.mjs) fails a
// job that passes 80% of its limit. Measured 2026-12-20: release 6m02s; the
// development suite 26.4 min in one job, so about 9 min per shard of three.
export const LANE_TIMEOUT = { development: 20, release: 15 };
// Checkout, npm ci, the release gate and the dev build before the first test.
export const SETUP_SECONDS = 90;

const development = ['test:root', 'test:build', 'test:char', 'test:unit'];
const allowed = [...development, 'test:release', 'test:all'];
export function planSelection(selection) {
  if (!Array.isArray(selection) || selection.some((s) => !allowed.includes(s))) throw new Error('unknown test family');
  const full = !selection.length || selection.includes('test:all');
  return {
    development: development.filter((s) => full || selection.includes(s)),
    release: full || selection.includes('test:release'),
  };
}

// The files a set of development family scripts runs, from tests/families.json
// globs (each is `<dir>/*.test.mjs`: `*` never crosses a directory), sorted.
export function developmentFiles(scripts, manifest = loadManifest(), base = root) {
  const files = new Set();
  for (const family of Object.values(manifest.families)) {
    if (!scripts.includes(family.script) || !development.includes(family.script)) continue;
    for (const glob of family.globs) {
      const dir = posix.dirname(glob);
      if (/[*?[]/.test(dir)) throw new Error(`unsupported glob ${glob}`);
      const re = globToRegExp(glob);
      for (const name of readdirSync(join(base, dir))) if (re.test(`${dir}/${name}`)) files.add(`${dir}/${name}`);
    }
  }
  return [...files].sort();
}

// Longest file first, each to the lightest shard (ties: the lower shard, then
// the file name), so the split follows the measured seconds. A file with no
// measurement is counted at the mean. Each shard lists its files longest first,
// so the long ones start first under node's file concurrency.
export function shardFiles(files, seconds, count) {
  const known = Object.values(seconds);
  const mean = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
  const cost = (f) => (Object.hasOwn(seconds, f) ? seconds[f] : mean);
  const order = [...new Set(files)].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : a > b ? 1 : 0));
  const shards = Array.from({ length: count }, (_, i) => ({ index: i + 1, files: [], seconds: 0 }));
  for (const f of order) {
    const s = shards.reduce((min, x) => (x.seconds < min.seconds ? x : min));
    s.files.push(f);
    s.seconds += cost(f);
  }
  for (const s of shards) s.seconds = Math.round(s.seconds * 10) / 10;
  return shards;
}

// What a shard reports it ran: its place in the split and a fingerprint of its
// file list, so the final check can tell a shard that ran other files.
export function shardManifest(index, of, files) {
  const list = [...files].sort();
  return { index, of, count: list.length, sha256: createHash('sha256').update(list.join('\n')).digest('hex') };
}

export function loadTimings(base = root) {
  return JSON.parse(readFileSync(join(base, 'tests', 'ci-timings.json'), 'utf8')).seconds;
}

// The plan plus its lanes: one per development shard (never more shards than
// files) and the release lane. ci.yml has one job per possible shard; the
// weekly run takes `lanes` as its matrix.
export function planLanes(plan, files) {
  const shards = plan.development.length ? Math.min(DEVELOPMENT_SHARDS, files.length) : 0;
  const lanes = Array.from({ length: shards }, (_, i) => ({
    name: `development-${i + 1}`, lane: 'development', shard: i + 1, timeout: LANE_TIMEOUT.development,
  }));
  if (plan.release) lanes.push({ name: 'release', lane: 'release', shard: 0, timeout: LANE_TIMEOUT.release });
  return { ...plan, shards, lanes };
}

const PASSED = (report) => ['gate', 'suite'].every((step) => report?.steps?.[step]?.rc === 0 && report?.steps?.[step]?.outcome === 'success');

// input: { plan, sha, planResult, developmentResults[DEVELOPMENT_SHARDS],
// developmentReports[DEVELOPMENT_SHARDS], releaseResult, release, expectedShards }
// expectedShards is the shard manifests this candidate's own file list gives.
export function aggregateResults(input) {
  const { plan, sha, planResult, releaseResult } = input;
  const results = input.developmentResults || [];
  const reports = input.developmentReports || [];
  const expectedShards = input.expectedShards || [];
  const reasons = [];
  const validPlan = plan && Array.isArray(plan.development)
    && plan.development.every((s) => development.includes(s))
    && new Set(plan.development).size === plan.development.length
    && typeof plan.release === 'boolean' && (plan.development.length || plan.release)
    && Number.isInteger(plan.shards) && plan.shards >= 0 && plan.shards <= DEVELOPMENT_SHARDS
    && (plan.shards > 0) === (plan.development.length > 0);
  if (planResult !== 'success') reasons.push(`plan: ${planResult || 'missing'}`);
  if (!validPlan) reasons.push('missing or invalid plan');
  if (!/^[a-f0-9]{40}$/.test(sha || '')) reasons.push('missing candidate SHA');
  if (validPlan) {
    if (expectedShards.length !== plan.shards) reasons.push(`plan: ${plan.shards} development shards, but this candidate's files make ${expectedShards.length}`);
    for (let k = 1; k <= DEVELOPMENT_SHARDS; k++) {
      const name = `development-${k}`;
      const status = results[k - 1];
      if (k > plan.shards) {
        if (status !== 'skipped') reasons.push(`${name}: unplanned shard must be skipped`);
        continue;
      }
      const report = reports[k - 1];
      if (status !== 'success') reasons.push(`${name}: ${status || 'missing'}`);
      if (!report || report.verdict !== 'READY') reasons.push(`${name}: no READY report`);
      if (report?.facts?.sha !== sha) reasons.push(`${name}: report is not for this candidate`);
      if (JSON.stringify(report?.selection) !== JSON.stringify(plan.development)) reasons.push(`${name}: family selection differs from plan`);
      const want = expectedShards[k - 1];
      const got = report?.shard;
      if (!want || !got || got.index !== k || got.of !== plan.shards || got.count !== want.count || got.sha256 !== want.sha256) {
        reasons.push(`${name}: did not run its planned files`);
      }
      if (!PASSED(report)) reasons.push(`${name}: gate or suite did not pass`);
    }
    if (!plan.release) {
      if (releaseResult !== 'skipped') reasons.push('release: unselected job must be skipped');
    } else {
      const report = input.release;
      if (releaseResult !== 'success') reasons.push(`release: ${releaseResult || 'missing'}`);
      if (!report || report.verdict !== 'READY') reasons.push('release: no READY report');
      if (report?.facts?.sha !== sha) reasons.push('release: report is not for this candidate');
      if (JSON.stringify(report?.selection) !== JSON.stringify(['test:release'])) reasons.push('release: family selection differs from plan');
      if (!PASSED(report)) reasons.push('release: gate or suite did not pass');
      if (report?.releaseRun !== 'ran') reasons.push('release: no release test evidence');
    }
  }
  return { verdict: reasons.length ? 'NOT READY' : 'READY', reasons, plan, facts: { sha },
    jobs: { ...Object.fromEntries(Array.from({ length: DEVELOPMENT_SHARDS }, (_, i) => [`development-${i + 1}`, reports[i] || null])),
      release: input.release || null } };
}

// Detailed failures remain in each job's step summary/logs. Outputs carry a
// small report, not screenshots or unbounded TAP logs (job-output size limit).
export function compactReport(report) {
  return { verdict: report.verdict, reasons: report.reasons.slice(0, 25), selection: report.selection,
    releaseRun: report.releaseRun, facts: report.facts, ...(report.shard ? { shard: report.shard } : {}),
    steps: Object.fromEntries(Object.entries(report.steps).map(([name, step]) => [name, {
      rc: step.rc, outcome: step.outcome,
      counts: step.blocks.map((b) => ({ script: b.banner?.script || 'gate', summary: b.summary })),
    }])) };
}
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
function main() {
  const mode = process.argv[2];
  if (mode === 'plan') {
    // Refuse manifest drift rather than silently dropping a new test family.
    const manifest = loadManifest();
    const scripts = Object.values(manifest.families).map((f) => f.script);
    if (JSON.stringify(scripts) !== JSON.stringify(allowed.slice(0, -1)) || manifest.all !== 'test:all') throw new Error('update CI plan for changed test families');
    let files = [];
    if (process.env.GITHUB_EVENT_NAME === 'pull_request') {
      try { files = execFileSync('git', ['diff', '--name-only', 'HEAD^1...HEAD'], { encoding: 'utf8' }).split('\n'); } catch { /* full selection */ }
    }
    const selection = planSelection(selectFamilies(files));
    const plan = planLanes(selection, developmentFiles(selection.development));
    appendFileSync(process.env.GITHUB_OUTPUT, `plan=${JSON.stringify(plan)}\n`);
  } else if (mode === 'files') {
    // FAMILIES (space separated), SHARD (1-based) and SHARDS from the plan. The
    // count must be the one this tree's files give, or the shards would not
    // add up to every file; an empty shard is refused, because `node --test`
    // with no file runs everything it can find.
    const families = (process.env.FAMILIES || '').split(/\s+/).filter(Boolean);
    if (!families.length || families.some((f) => !development.includes(f))) throw new Error(`invalid FAMILIES: ${process.env.FAMILIES}`);
    const all = developmentFiles(families);
    const expected = planLanes({ development: families, release: false }, all).shards;
    const index = Number(process.env.SHARD);
    if (Number(process.env.SHARDS) !== expected) throw new Error(`SHARDS=${process.env.SHARDS}, but these families make ${expected} shards`);
    if (!Number.isInteger(index) || index < 1 || index > expected) throw new Error(`no shard ${process.env.SHARD} of ${expected}`);
    const shard = shardFiles(all, loadTimings(), expected)[index - 1];
    if (!shard.files.length) throw new Error(`shard ${index} has no files`);
    writeFileSync(join(process.env.RUNNER_TEMP, 'shard.json'), JSON.stringify(shardManifest(index, expected, shard.files)) + '\n');
    process.stdout.write(shard.files.join('\n') + '\n');
  } else if (mode === 'report') {
    const report = JSON.parse(readFileSync('dist/test-artifacts/run-summary.json', 'utf8'));
    const shardFile = process.env.RUNNER_TEMP && join(process.env.RUNNER_TEMP, 'shard.json');
    if (shardFile && existsSync(shardFile)) report.shard = parse(readFileSync(shardFile, 'utf8'));
    appendFileSync(process.env.GITHUB_OUTPUT, `report=${JSON.stringify(compactReport(report))}\n`);
  } else if (mode === 'aggregate') {
    const plan = parse(process.env.PLAN);
    let expectedShards = [];
    try {
      const files = developmentFiles(plan.development);
      const count = planLanes(plan, files).shards;
      expectedShards = shardFiles(files, loadTimings(), count).map((s) => shardManifest(s.index, count, s.files));
    } catch { /* an invalid plan is reported below */ }
    const shardEnv = (k, what) => process.env[`DEVELOPMENT_${k}_${what}`];
    const report = aggregateResults({ plan, sha: process.env.GITHUB_SHA, planResult: process.env.PLAN_RESULT, expectedShards,
      developmentResults: Array.from({ length: DEVELOPMENT_SHARDS }, (_, i) => shardEnv(i + 1, 'RESULT')),
      developmentReports: Array.from({ length: DEVELOPMENT_SHARDS }, (_, i) => parse(shardEnv(i + 1, 'REPORT'))),
      releaseResult: process.env.RELEASE_RESULT, release: parse(process.env.RELEASE_REPORT) });
    mkdirSync('dist/test-artifacts', { recursive: true });
    writeFileSync('dist/test-artifacts/run-summary.json', JSON.stringify(report, null, 2) + '\n');
    const text = `## CI: ${report.verdict}\n\n${report.reasons.map((r) => `- ${r}`).join('\n')}\n`;
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
    process.stdout.write(text);
    if (report.verdict !== 'READY') process.exitCode = 1;
  } else throw new Error('usage: ci-plan.mjs plan|files|report|aggregate');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
