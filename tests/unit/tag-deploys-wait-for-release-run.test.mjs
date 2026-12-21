// A `v*` tag fires release.yml, pages.yml and store-package.yml at once. Only
// release.yml runs the test suite and the release gate, so before this pin a
// tag on a red commit still deployed GitHub Pages (which every web user and
// the version.json update check read) and still packaged a Store .appx.
//
// pages.yml and store-package.yml now start with a `release-gate` job that
// waits for the release.yml run for the SAME commit to finish, and fails
// unless it succeeded. The deploy / package job needs it. This test pins the
// wiring and runs the waiting script itself against a fake `gh`, so a wrong
// verdict (a failed run read as a pass, an unfinished run read as a pass) is
// caught here and not on the next tag. No YAML parser is installed, so the
// jobs and steps are split by indentation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA = '1874d63f13d5c4777aaee7e872cf126460644b7c';
const GATED = [
  { file: 'pages.yml', job: 'deploy' },
  { file: 'store-package.yml', job: 'package' },
];

function workflow(name) {
  return readFileSync(fileURLToPath(new URL('../../.github/workflows/' + name, import.meta.url)), 'utf8');
}

function job(text, name) {
  const at = text.search(new RegExp('^  ' + name + ':[ \\t]*$', 'm'));
  assert.notEqual(at, -1, `no job named ${name}`);
  const rest = text.slice(at).split('\n').slice(1);
  const end = rest.findIndex((l) => /^ {2}\S/.test(l));
  return [text.slice(at).split('\n')[0], ...(end === -1 ? rest : rest.slice(0, end))].join('\n');
}

function waitStep(file) {
  const block = job(workflow(file), 'release-gate');
  const at = block.search(/^ {6}- name: wait for release\.yml/m);
  assert.notEqual(at, -1, `${file}: release-gate has no "wait for release.yml" step`);
  const rest = block.slice(at).split('\n');
  const end = rest.findIndex((l, i) => i > 0 && /^ {6}- /.test(l));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n');
}

function script(file) {
  const lines = waitStep(file).split('\n');
  const at = lines.findIndex((l) => /^ {8}run: \|[ \t]*$/.test(l));
  assert.notEqual(at, -1, `${file}: the wait step has no literal block script`);
  const body = [];
  for (let i = at + 1; i < lines.length && (lines[i].trim() === '' || /^ {10}/.test(lines[i])); i++) body.push(lines[i].slice(10));
  return body.join('\n');
}

for (const { file, job: gated } of GATED) {
  test(`${file}: release-gate outwaits the release job, and its own job limit outlasts the wait`, () => {
    const release = job(workflow('release.yml'), 'release').match(/^ {4}timeout-minutes: (\d+)/m);
    assert.ok(release, 'release.yml has no job time limit');
    const text = script(file);
    const attempts = text.match(/seq 1 (\d+)/);
    const pause = text.match(/sleep (\d+)/);
    assert.ok(attempts && pause, `${file}: the wait loop's shape changed`);
    const waitMinutes = Number(attempts[1]) * Number(pause[1]) / 60;
    assert.ok(waitMinutes > Number(release[1]), `${file} stops waiting after ${waitMinutes} min, but release.yml may run ${release[1]} min`);
    const limit = job(workflow(file), 'release-gate').match(/^ {4}timeout-minutes: (\d+)/m);
    assert.ok(limit && Number(limit[1]) > waitMinutes, `${file}: release-gate's job limit must outlast its ${waitMinutes} min wait`);
  });

  test(`${file}: ${gated} needs a release-gate job that reads release.yml's run for this commit`, () => {
    const text = workflow(file);
    const gate = job(text, 'release-gate');
    assert.match(gate, /runs-on: ubuntu-latest/, 'gh is on the Linux runner; the gate must not depend on the job OS');
    assert.match(gate, /actions: read/, 'listing workflow runs needs actions: read');
    const needs = job(text, gated).match(/^ {4}needs:[ \t]*(.*)$/m);
    assert.ok(needs, `${file}: ${gated} has no needs`);
    assert.match(needs[1], /\brelease-gate\b/, `${file}: ${gated} must wait for release-gate`);
    const step = waitStep(file);
    assert.match(step, /if: github\.ref_type == 'tag'/, 'a manual run on a branch has no tag run to wait for');
    const sh = script(file);
    assert.match(sh, /--workflow release\.yml/, 'must read the release.yml runs');
    assert.match(sh, /--commit "\$GITHUB_SHA"/, 'must be the run for THIS commit, not any recent run');
    assert.match(sh, /--branch "\$GITHUB_REF_NAME"/, "must be the run for THIS tag (a tag run's branch is the tag name), not an older tag on the same commit");
  });

  // The gate only blocks if a red or unfinished release run really stops the
  // gated job. These three are the quiet ways to keep every test above green
  // while a red tag still deploys: a job condition that runs it anyway, a gate
  // step whose failure is ignored, or a gate job whose failure is ignored.
  test(`${file}: nothing lets ${gated} run after a failed or skipped release-gate`, () => {
    const text = workflow(file);
    const gatedBlock = job(text, gated);
    const jobIf = gatedBlock.match(/^ {4}if:[ \t]*(.*)$/m);
    if (jobIf) assert.doesNotMatch(jobIf[1], /always\(\)|cancelled\(\)|failure\(\)|success\(\)/, `${file}: an if on ${gated} that overrides the default "needs succeeded" lets a red tag through`);
    assert.doesNotMatch(gatedBlock, /continue-on-error/, `${file}: ${gated} must not ignore its own failures either`);
    assert.doesNotMatch(job(text, 'release-gate'), /continue-on-error/, `${file}: a gate whose failure is ignored gates nothing`);
  });
}

// A push to main also deploys (the preview of main, with the live part rebuilt from the release
// live now): release-gate then waits for ci.yml on that commit instead
// (tests/unit/pages-preview-workflow.test.mjs). A branch run by hand never deploys.
test('pages.yml: a manual run on a branch never deploys; only a tag or a push to main does', () => {
  const dep = job(workflow('pages.yml'), 'deploy');
  assert.match(dep, /^ {4}if: github\.ref_type == 'tag' \|\| \(github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\)[ \t]*$/m, 'deploy runs on a tag, where release-gate read release.yml, or on a main push, where it read ci.yml');
});

// A branch dispatch skips the gate, so the .appx it uploads has had no test
// run. The artifact keeps its name (store/scripts/install-local.ps1 and
// store/README.md download `band-coach-appx`), so the run itself must say so,
// in a warning annotation that shows on the run page.
test('store-package.yml: a branch run warns that its appx is untested, and a tag run does not', () => {
  const pkg = job(workflow('store-package.yml'), 'package');
  const at = pkg.search(/^ {6}- name: .*untested.*$/im);
  assert.notEqual(at, -1, 'package has no step that labels a branch build as untested');
  const rest = pkg.slice(at).split('\n');
  const end = rest.findIndex((l, i) => i > 0 && /^ {6}- /.test(l));
  const step = (end === -1 ? rest : rest.slice(0, end)).join('\n');
  assert.match(step, /^ {8}if: github\.ref_type != 'tag'[ \t]*$/m, 'the warning is for branch runs only; a tag run has passed the gate');
  assert.match(step, /::warning::/, 'a run annotation, so it shows on the run page');
  assert.ok(pkg.indexOf(step) < pkg.indexOf('name: upload appx artifact'), 'warn before the artifact is uploaded');
});

test('release.yml still runs the suite and the gate that pages and the store now wait for', () => {
  const text = workflow('release.yml');
  const rel = job(text, 'release');
  assert.match(rel, /- run: npm test$/m);
  assert.match(rel, /sha256sum -c "\$RUNNER_TEMP\/tested\.sha256"/, 'the release lane runs as npm test posttest; publish checks the file it tested');
  assert.match(text, /^name: release$/m, 'pages.yml and store-package.yml look the run up as release.yml');
});

// Runs the real script against a fake gh and a fake sleep. `answers` is a list
// of what successive `gh run list` calls print; the last repeats. An entry of
// null makes that call exit 1, as when the API is briefly unreachable.
function run(file, answers) {
  const dir = mkdtempSync(join(tmpdir(), 'bc-gate-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  writeFileSync(join(dir, 'answers.json'), JSON.stringify(answers));
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash
echo "$*" >> "${dir}/gh-calls"
n=$(wc -l < "${dir}/gh-calls")
node -e '
  const a = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  const r = a[Math.min(Number(process.argv[2]) - 1, a.length - 1)];
  if (r === null) process.exit(1);
  process.stdout.write(JSON.stringify(r));
' "${dir}/answers.json" "$n"
`);
  writeFileSync(join(bin, 'sleep'), `#!/usr/bin/env bash\necho "$1" >> "${dir}/sleeps"\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  chmodSync(join(bin, 'sleep'), 0o755);
  writeFileSync(join(dir, 'step.sh'), script(file));
  const r = spawnSync('bash', ['-e', join(dir, 'step.sh')], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_SHA: SHA, GITHUB_REF_NAME: 'v9.9.9', GITHUB_REPOSITORY: 'o/r', GH_TOKEN: 'x' },
    encoding: 'utf8',
  });
  const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8').trim().split('\n') : []);
  return { rc: r.status, out: r.stdout + r.stderr, calls: read('gh-calls'), sleeps: read('sleeps') };
}

const ok = { status: 'completed', conclusion: 'success' };
const bad = { status: 'completed', conclusion: 'failure' };
const going = { status: 'in_progress', conclusion: '' };

for (const { file } of GATED) {
  test(`${file}: a successful release run for the commit lets the deploy proceed`, () => {
    const r = run(file, [[ok]]);
    assert.equal(r.rc, 0, r.out);
    assert.equal(r.calls.length, 1);
    assert.match(r.calls[0], /--branch v9\.9\.9(\s|$)/);
    assert.match(r.calls[0], /--commit 1874d63f13d5c4777aaee7e872cf126460644b7c/);
    assert.match(r.calls[0], /--workflow release\.yml/);
  });

  test(`${file}: a failed release run blocks the deploy and says why`, () => {
    const r = run(file, [[bad]]);
    assert.notEqual(r.rc, 0, 'a red tag run must not let the deploy through');
    assert.match(r.out, /release\.yml/);
    assert.match(r.out, /re-run this workflow's failed jobs/, 're-running release.yml alone does not re-trigger this workflow; the operator must be told to re-run this one too');
    assert.equal(r.sleeps.length, 0, 'a finished failure is final; do not keep waiting');
  });

  test(`${file}: a release run still going is waited for, not treated as a pass`, () => {
    const r = run(file, [[going], [going], [ok]]);
    assert.equal(r.rc, 0, r.out);
    assert.equal(r.calls.length, 3);
    assert.equal(r.sleeps.length, 2);
  });

  test(`${file}: a run that ends red after being waited for blocks the deploy`, () => {
    const r = run(file, [[going], [bad]]);
    assert.notEqual(r.rc, 0);
  });

  test(`${file}: no release run ever appearing for the commit blocks the deploy`, () => {
    const r = run(file, [[]]);
    assert.notEqual(r.rc, 0, 'with no test run on record the deploy must not go ahead');
    assert.ok(r.sleeps.length >= 10, 'a run that has not started yet is given time to appear');
    assert.match(r.out, /re-run this workflow's failed jobs/, 'the operator must be told to re-run this workflow once release.yml has passed');
  });

  test(`${file}: a brief gh/API failure is retried, not read as a pass or a fail`, () => {
    const r = run(file, [null, [ok]]);
    assert.equal(r.rc, 0, r.out);
  });
}
