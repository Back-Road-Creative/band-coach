// ci.yml used to lose its evidence: a failing run left no screenshots or logs
// behind, the Chrome version it ran against was not recorded, and the 20-minute
// budget sat only ~5 minutes over the measured 12.9-15.0 minute passing runs of
// 2026-10-02. This pins the fix, and the weekly current-browser run that is a
// SEPARATE file: bin/autoland.py's `_ci_runs` counts every ci.yml run on a
// commit whatever its event, so a `schedule` trigger inside ci.yml would feed the
// merge barrier. Both run their lanes through .github/workflows/test-lane.yml,
// so the steps pinned here are that file's. Plain text and regexes, like
// ci-workflow-no-duplicate-run: a workflow cannot be imported and there is no
// YAML dependency.
//
// The weekly run was cancelled by its 30-minute limit six weeks running
// (2026-11-09 to 2026-12-15), and its alert opened an issue only on `failure`,
// so a run that timed out (reported as cancelled) said nothing. It now runs the
// same split lanes as ci.yml, and anything but success opens the issue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { planSelection, planLanes, developmentFiles } from '../../build/ci-plan.mjs';

const read = (name) => {
  const file = fileURLToPath(new URL('../../.github/workflows/' + name, import.meta.url));
  assert.ok(existsSync(file), `.github/workflows/${name} must exist`);
  return readFileSync(file, 'utf8');
};
const ci = () => read('ci.yml');
const lane = () => read('test-lane.yml');
const weekly = () => read('weekly-current-browser.yml');

// The text of a top-level key's block, up to the next top-level key.
function block(text, key) {
  const m = new RegExp('^' + key + ':[^\\n]*\\n((?:[ \\t].*\\n|[ \\t]*\\n)*)', 'm').exec(text);
  assert.ok(m, `workflow must have a top-level \`${key}:\` block`);
  return m[1];
}
const jobBody = (text, name) => {
  const m = new RegExp('^ {2}' + name + ':[^\\n]*\\n((?:(?: {4}.*)?\\n)*)', 'm').exec(text);
  assert.ok(m, `workflow must have a \`${name}:\` job`);
  return m[1];
};
const noComments = (t) => t.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const bodySteps = (body) => body.slice(body.search(/^ {4}steps:\s*$/m)).split('\n').slice(1).join('\n')
  .split(/^ {6}- /m).slice(1).map((s) => s.replace(/\s+/g, ' ').trim());
// The lane job's steps, code only.
const codeSteps = () => bodySteps(noComments(jobBody(lane(), 'lane')));
const find = (list, re, what) => {
  const s = list.find((x) => re.test(x));
  assert.ok(s, `test-lane.yml needs ${what}`);
  return s;
};
const uploads = (list) => list.filter((s) => /\buses: actions\/upload-artifact@[0-9a-f]{40}\b/.test(s));

test('a lane uploads failure evidence as its last step, on failure or cancel', () => {
  const last = codeSteps().pop();
  assert.match(last, /\buses: actions\/upload-artifact@[0-9a-f]{40}\b/, 'the last lane step must be actions/upload-artifact pinned to a commit SHA');
  assert.match(last, /if: failure\(\) \|\| cancelled\(\)/, 'upload only when the run failed or was cancelled');
  assert.match(last, /path: dist\/test-artifacts\/?(?: |$)/, 'upload dist/test-artifacts/, where the acceptance lane writes failure evidence');
  assert.match(last, /if-no-files-found: ignore/, 'a run with nothing to keep must not fail the upload');
});

test('the artifact name is unique to the lane, run and attempt, and retention is short', () => {
  const last = codeSteps().pop();
  const name = /with: name: (.+?) path:/.exec(last);
  assert.ok(name, 'the upload step needs a name');
  assert.match(name[1], /inputs\.name/, 'the name must carry the lane, or parallel lanes collide');
  assert.match(name[1], /github\.run_id/, 'the name must carry the run id');
  assert.match(name[1], /github\.run_attempt/, 'the name must carry the attempt so a re-run does not collide');
  assert.match(last, /retention-days: \$\{\{ inputs\.evidence-days \}\}/);
  const days = /evidence-days:[\s\S]*?default: (\d+)/.exec(lane());
  assert.ok(days && Number(days[1]) === 1, 'ci.yml keeps failure evidence one day');
  assert.match(jobBody(weekly(), 'test'), /evidence-days: 7\b/, 'the weekly run keeps it a week, for the issue');
  for (const [name] of [['development-1'], ['release']]) assert.doesNotMatch(jobBody(ci(), name), /evidence-days/);
});

test('a lane records the Chrome version in the step summary, after locating it', () => {
  const text = lane();
  const locate = text.indexOf('name: locate Chrome');
  const summary = text.search(/"\$CHROME_BIN"\s+--version[^\n]*\$GITHUB_STEP_SUMMARY/);
  assert.ok(locate >= 0, 'the locate Chrome step must stay');
  assert.ok(summary >= 0, 'a step must write `"$CHROME_BIN" --version` to $GITHUB_STEP_SUMMARY');
  assert.ok(summary > locate, 'the version step must come after CHROME_BIN is set');
  assert.ok(summary < text.indexOf('npm ci'), 'record the browser before the suite installs and runs');
});

test('ci.yml has no schedule or workflow_dispatch trigger', () => {
  const on = block(ci(), 'on');
  assert.doesNotMatch(on, /^\s*schedule:/m, 'a scheduled ci.yml run would feed the autoland barrier');
  assert.doesNotMatch(on, /^\s*workflow_dispatch:/m, 'a manual ci.yml run would feed the autoland barrier');
  const inline = /^on:([^\n]*)$/m.exec(ci());
  assert.doesNotMatch(inline[1], /schedule|workflow_dispatch/, 'nor in the inline form, on: [push, workflow_dispatch]');
});

test('the weekly workflow triggers only on schedule and workflow_dispatch', () => {
  const on = block(weekly(), 'on');
  assert.match(on, /^\s+schedule:\s*\n\s+- cron: ['"]?[\d*/,\- ]+['"]?\s*$/m, 'a weekly cron schedule');
  assert.match(on, /^\s+workflow_dispatch:/m, 'a manual trigger');
  assert.doesNotMatch(on, /^\s+push:/m, 'no push trigger');
  assert.doesNotMatch(on, /^\s+pull_request/m, 'no pull_request trigger');
  const keys = [...on.matchAll(/^ {2}([a-z_]+):/gm)].map((x) => x[1]).sort();
  assert.deepEqual(keys, ['schedule', 'workflow_dispatch'], 'exactly these two triggers');
});

test('the weekly workflow has its own concurrency group and read-only permissions', () => {
  const text = weekly();
  const group = /^concurrency:\s*\n\s+group:\s*(\S+)/m.exec(text);
  assert.ok(group, 'the weekly workflow needs a concurrency group');
  assert.doesNotMatch(group[1], /^ci-/, 'it must not share the ci- group');
  assert.match(block(text, 'permissions'), /^\s+contents:\s*read\s*$/m, 'permissions: contents: read');
});

test('the weekly workflow runs every lane of the full plan, on stable and on beta, through the same lane file', () => {
  const plan = jobBody(weekly(), 'plan');
  assert.match(plan, /run: node build\/ci-plan\.mjs plan\n/, 'the same plan as ci.yml');
  // A scheduled or manual run plans every family: the whole split plus release.
  const cli = fileURLToPath(new URL('../../build/ci-plan.mjs', import.meta.url));
  for (const event of ['schedule', 'workflow_dispatch']) {
    const dir = mkdtempSync(join(tmpdir(), 'bc-weekly-plan-'));
    const env = { ...process.env, GITHUB_OUTPUT: join(dir, 'out'), GITHUB_EVENT_NAME: event };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, [cli, 'plan'], { cwd: dir, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const got = JSON.parse(readFileSync(join(dir, 'out'), 'utf8').trim().slice(5));
    rmSync(dir, { recursive: true, force: true });
    const full = planSelection(['test:all']);
    assert.deepEqual(got, planLanes(full, developmentFiles(full.development)), event);
  }
  for (const [name, prefix] of [['test', 'stable'], ['test-beta', 'beta']]) {
    const body = jobBody(weekly(), name);
    assert.match(body, /^ {4}needs: plan$/m);
    assert.match(body, /^ {6}fail-fast: false$/m, 'one red lane must not cancel the others');
    assert.match(body, /^ {8}lane: \$\{\{ fromJSON\(needs\.plan\.outputs\.plan\)\.lanes \}\}$/m, 'the matrix is the plan\'s lanes');
    assert.match(body, /^ {4}uses: \.\/\.github\/workflows\/test-lane\.yml$/m);
    for (const line of ['lane: ${{ matrix.lane.lane }}', `name: ${prefix}-\${{ matrix.lane.name }}`,
      "families: ${{ join(fromJSON(needs.plan.outputs.plan).development, ' ') }}", 'shard: ${{ matrix.lane.shard }}',
      'shards: ${{ fromJSON(needs.plan.outputs.plan).shards }}', 'timeout-minutes: ${{ matrix.lane.timeout }}', 'keep-summary: true']) {
      assert.ok(body.includes(`\n      ${line}\n`), `${name}: ${line}`);
    }
    assert.equal(/\n {6}chrome: beta\n/.test(body), prefix === 'beta', `${name} runs ${prefix} Chrome`);
  }
  // The lane keeps the strict release summary.
  assert.ok(codeSteps().some((s) => s.includes('node build/ci-summary.mjs')));
});

test('the build date is pinned to the commit before the first build', () => {
  const list = codeSteps();
  const at = list.findIndex((s) => s.includes('git log -1 --format=%ct') && s.includes('>> "$GITHUB_ENV"') && s.includes('SOURCE_DATE_EPOCH='));
  assert.ok(at >= 0, 'a step must export SOURCE_DATE_EPOCH=$(git log -1 --format=%ct) to $GITHUB_ENV');
  const build = list.findIndex((s) => s.includes('build/build.mjs'));
  assert.ok(build > at, 'the epoch must be exported before the first step that builds, or the candidate hash moves with the wall clock');
});

test('the gate and suite steps keep their own exit code and log outside dist/', () => {
  const list = codeSteps();
  for (const name of ['gate', 'suite']) {
    const s = find(list, new RegExp(`^id: ${name}\\b`), `a step with \`id: ${name}\``);
    assert.match(s, /\bshell: bash\b/, `${name}: shell: bash, so PIPESTATUS exists`);
    assert.match(s, /\$\{PIPESTATUS\[0\]\}/, `${name}: the exit code is the command's, not tee's`);
    assert.ok(s.includes(`tee "$RUNNER_TEMP/${name}.log"`), `${name}: the log is teed to $RUNNER_TEMP/${name}.log`);
    assert.ok(s.includes(`> "$RUNNER_TEMP/${name}.rc"`), `${name}: the exit code is written to $RUNNER_TEMP/${name}.rc`);
    assert.match(s, /exit "\$rc"/, `${name}: the step exits with that code`);
    assert.doesNotMatch(s, /dist\/[^ ]*\.(?:log|rc)\b/, `${name}: the dev build deletes dist/, so nothing is kept there`);
  }
});

test('the run summary is computed after the suite, always, from both outcomes', () => {
  const list = codeSteps();
  const at = list.findIndex((s) => s.includes('build/ci-summary.mjs'));
  assert.ok(at >= 0, 'a step must run build/ci-summary.mjs');
  const s = list[at];
  assert.match(s, /\bif: always\(\)/, 'the summary runs when the suite failed too');
  assert.ok(s.includes('steps.gate.outcome') && s.includes('steps.suite.outcome'), 'it reads both step outcomes');
  const suite = list.findIndex((x) => /^id: suite\b/.test(x));
  assert.ok(suite >= 0 && at > suite, 'the summary must come after the suite step');
  const firstUpload = list.findIndex((x) => /\buses: actions\/upload-artifact@[0-9a-f]{40}\b/.test(x));
  assert.ok(at < firstUpload, 'the summary must come before both uploads, or it uploads nothing');
});

test('run summaries: one aggregate in ci.yml, one per lane in the weekly run, named by run and attempt', () => {
  const agg = find(uploads(bodySteps(noComments(jobBody(ci(), 'test')))), /path: dist\/test-artifacts\/run-summary\.json\b/, 'ci.yml: an aggregate run-summary upload');
  const own = find(uploads(codeSteps()), /path: dist\/test-artifacts\/run-summary\.json\b/, 'a lane run-summary upload');
  for (const s of [agg, own]) {
    const name = /with: name: (.+?) path:/.exec(s);
    assert.ok(name && /github\.run_id/.test(name[1]) && /github\.run_attempt/.test(name[1]), 'the name carries run id and attempt');
    assert.match(s, /if-no-files-found: error/, 'a missing summary means the step did not run, which is worth a red mark');
    const days = /retention-days: (\d+)/.exec(s);
    assert.ok(days && Number(days[1]) >= 1 && Number(days[1]) <= 14, 'short retention (1-14)');
  }
  assert.match(agg, /\bif: always\(\)/, 'upload on success as well as failure');
  assert.match(own, /\bif: always\(\) && inputs\.keep-summary\b/, 'a lane keeps its own summary only when asked (the weekly run)');
  assert.ok(own.includes('name: run-summary-${{ inputs.name }}-${{ github.run_id }}-${{ github.run_attempt }} path:'));
  assert.equal(uploads(codeSteps()).length, 2, 'a lane uploads its summary when asked and failure evidence, nothing else');
  assert.equal(uploads(bodySteps(noComments(ci()))).length, 1, 'ci.yml uploads nothing but the aggregate');
});

// The weekly alert: a red Monday run used to be visible only on the Actions tab,
// so users on auto-updated Chrome hit a break for days. The run now opens (or
// comments on) ONE issue, closes it when the run is green again, and runs the
// same lanes on Chrome beta so a break shows up before it ships.
test('the weekly workflow keeps read-only defaults; only the alert job may write issues', () => {
  const text = weekly();
  assert.doesNotMatch(block(text, 'permissions'), /issues:/, 'the workflow-wide permissions stay contents: read');
  const report = jobBody(text, 'report');
  assert.match(report, /^ {4}permissions:\s*\n(?: {6}.*\n)*? {6}issues:\s*write\s*$/m, 'the alert job needs issues: write');
  assert.match(report, / {6}actions:\s*read\s*$/m, 'and actions: read to download the run summaries');
  for (const name of ['plan', 'test', 'test-beta']) assert.doesNotMatch(jobBody(text, name), /\bpermissions:/, `${name} runs with the read-only defaults`);
  assert.doesNotMatch(lane(), /issues:|contents: write/, 'the lane never writes');
});

test('the alert job runs after both test jobs, whatever their result', () => {
  const report = jobBody(weekly(), 'report');
  assert.match(report, /^ {4}needs:\s*\[\s*test\s*,\s*test-beta\s*\]\s*$/m, 'needs both test jobs');
  assert.match(report, /^ {4}if:\s*always\(\)\s*$/m, 'it runs when a needed job failed');
});

// GitHub's `if:` here uses only ==, !=, || and && on quoted strings, which mean
// the same in JavaScript: substitute the results and evaluate.
const evalIf = (expr, results) => Function(`return (${expr.replace(/needs\.([\w-]+)\.result/g, (_, n) => JSON.stringify(results[n]))});`)();
const reportStep = (re) => bodySteps(noComments(jobBody(weekly(), 'report'))).find((x) => re.test(x));
const ifOf = (s) => /\bif: (.+?) (?:env|run):/.exec(s)[1];
const RESULTS = ['success', 'failure', 'cancelled', 'skipped'];

test('a failed, cancelled or timed-out leg opens or updates the issue; only two green legs close it', () => {
  const open = reportStep(/\bgh issue create\b/);
  const close = reportStep(/\bgh issue close\b/);
  assert.ok(open && close);
  for (const stable of RESULTS) {
    for (const beta of RESULTS) {
      const r = { test: stable, 'test-beta': beta };
      const green = stable === 'success' && beta === 'success';
      assert.equal(evalIf(ifOf(open), r), !green, `open when stable=${stable} beta=${beta}`);
      assert.equal(evalIf(ifOf(close), r), green, `close when stable=${stable} beta=${beta}`);
    }
  }
});

// Runs the step's own shell with a fake `gh` that records what it was asked.
function runOpenStep(t, { stable, beta, openIssue, summaries = {} }) {
  const s = reportStep(/\bgh issue create\b/);
  const script = noComments(jobBody(weekly(), 'report')).split('- name: open or update the failing-run issue\n')[1]
    .split('        run: |\n')[1].split(/\n {6}- /)[0].replace(/^ {10}/gm, '');
  assert.ok(s && script.includes('gh issue create'));
  const dir = mkdtempSync(join(tmpdir(), 'bc-weekly-alarm-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'gh'), `#!/bin/bash
echo "$*" >> "${dir}/calls"
case "$1 $2" in
  "issue list") ${openIssue ? `echo ${openIssue}` : 'true'} ;;
  "run download")
    while [ $# -gt 0 ]; do case "$1" in -p) pat="$2"; shift ;; -D) out="$2"; shift ;; esac; shift; done
    ${Object.entries(summaries).map(([name, chrome]) => `case "${name}" in $pat) mkdir -p "$out/${name}"; echo '{"facts":{"chrome":"${chrome}"}}' > "$out/${name}/run-summary.json" ;; esac`).join('\n    ')}
    ;;
  "issue create"|"issue comment") while [ $# -gt 0 ]; do [ "$1" = --body ] && printf '%s' "$2" > "${dir}/body"; shift; done ;;
esac
`, { mode: 0o755 });
  const r = spawnSync('bash', ['-c', script], { encoding: 'utf8', timeout: 15000, env: { ...process.env,
    PATH: `${dir}:${process.env.PATH}`, GITHUB_RUN_ID: '77', GITHUB_RUN_ATTEMPT: '1', GITHUB_REPOSITORY: 'o/r',
    RUN_URL: 'https://example.invalid/run/77', STABLE_RESULT: stable, BETA_RESULT: beta } });
  assert.equal(r.status, 0, r.stderr);
  const calls = readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n');
  return { calls, body: existsSync(join(dir, 'body')) ? readFileSync(join(dir, 'body'), 'utf8') : '' };
}

test('a cancelled leg opens the issue with the run, both results and both Chrome versions', (t) => {
  const { calls, body } = runOpenStep(t, { stable: 'cancelled', beta: 'success', summaries: {
    'run-summary-stable-release-77-1': 'Google Chrome 150.0', 'run-summary-beta-development-2-77-1': 'Google Chrome 151.0 beta' } });
  assert.ok(calls.some((c) => c.startsWith('issue list') && c.includes('--state open')), 'looks for the open issue first');
  const create = calls.filter((c) => c.startsWith('issue create'));
  assert.equal(create.length, 1, calls.join('\n'));
  assert.ok(create[0].includes('--title weekly browser run failing'));
  assert.ok(!calls.some((c) => c.startsWith('issue comment')));
  assert.match(body, /Run: https:\/\/example\.invalid\/run\/77/);
  assert.match(body, /Stable Chrome \(cancelled\): Google Chrome 150\.0/);
  assert.match(body, /Chrome beta \(success\): Google Chrome 151\.0 beta/);
});

test('a cancelled leg updates the issue already open, rather than opening a second', (t) => {
  const { calls, body } = runOpenStep(t, { stable: 'success', beta: 'cancelled', openIssue: 42 });
  assert.ok(calls.some((c) => c.startsWith('issue comment 42 ')), calls.join('\n'));
  assert.ok(!calls.some((c) => c.startsWith('issue create')));
  assert.match(body, /Chrome beta \(cancelled\): unknown \(no run summary was uploaded\)/);
});

test('the issue step finds only the issue with exactly its title', () => {
  for (const re of [/\bgh issue create\b/, /\bgh issue close\b/]) {
    const s = reportStep(re);
    assert.ok(s.includes("title='weekly browser run failing'"), 'one fixed title');
    assert.match(s, /\bgh issue list\b[^|]*--state open/, 'only an open issue');
    assert.ok(s.includes('select(.title == \\"$title\\")'), 'only the issue with exactly that title, not one the fuzzy search merely returned');
    assert.match(s, /GH_TOKEN: \$\{\{ github\.token \}\}/, 'gh needs the token');
    assert.match(s, /\bRUN_URL: \$\{\{ github\.server_url \}\}\/\$\{\{ github\.repository \}\}\/actions\/runs\/\$\{\{ github\.run_id \}\}/, 'RUN_URL points at this run');
  }
});

test('the beta lane installs Chrome beta and proves it before the same steps', () => {
  const list = codeSteps();
  const install = list.find((s) => s.startsWith('name: install Chrome beta'));
  assert.ok(install, 'the lane installs Chrome beta when asked');
  assert.match(install, /\bif: inputs\.chrome == 'beta'/);
  // Install the .deb, put the beta first on PATH as google-chrome (what the
  // unchanged `locate Chrome` step finds), then fail unless that browser calls
  // itself a beta, so the leg cannot quietly test stable.
  assert.match(install, /apt-get install -y "\$RUNNER_TEMP\/chrome-beta\.deb" sudo ln -sf \/usr\/bin\/google-chrome-beta \/usr\/local\/bin\/google-chrome \/usr\/local\/bin\/google-chrome --version \| tee -a "\$GITHUB_STEP_SUMMARY" \| \/bin\/grep -qi beta$/);
  assert.ok(list.indexOf(install) < list.findIndex((s) => s.startsWith('name: locate Chrome')), 'before Chrome is located');
});

test('lane names never collide on an artifact, and no new action is introduced', () => {
  const full = planSelection(['test:all']);
  const lanes = planLanes(full, developmentFiles(full.development)).lanes.map((l) => l.name);
  const weeklyNames = ['stable', 'beta'].flatMap((p) => lanes.map((l) => `${p}-${l}`));
  assert.equal(new Set(weeklyNames).size, weeklyNames.length, 'upload-artifact fails the second upload of a name');
  const ciNames = [...ci().matchAll(/^ {6}name: (\S+)$/gm)].map((m) => m[1]);
  assert.equal(new Set(ciNames).size, ciNames.length);
  const known = new Set([...(ci() + lane()).matchAll(/\buses: (\S+)/g)].map((m) => m[1]));
  for (const m of weekly().matchAll(/\buses: (\S+)/g)) assert.ok(known.has(m[1]), `${m[1]} must be a ref ci.yml already uses, copied verbatim`);
});
