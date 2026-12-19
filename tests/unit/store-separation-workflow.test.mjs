// CI for the separator (Gap 1). store-package.yml gains a job that fetches the
// pinned models and runs the known-answer quality check on the REAL models
// (onnxruntime-node on ubuntu), plus the separator tests with the runtime
// required; the Windows package job waits for it, fetches the models before
// packaging, and its launch check now separates a song through the packaged
// app. The throwaway spike workflow and script are gone. No YAML parser is
// installed, so jobs and steps are split by indentation, as in
// tag-deploys-wait-for-release-run.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const text = readFileSync(`${root}.github/workflows/store-package.yml`, 'utf8');

function job(name) {
  const at = text.search(new RegExp('^  ' + name + ':[ \\t]*$', 'm'));
  assert.notEqual(at, -1, `no job named ${name}`);
  const rest = text.slice(at).split('\n').slice(1);
  const end = rest.findIndex((l) => /^ {2}\S/.test(l));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n');
}
function steps(block) {
  return block.split(/^ {6}- /m).slice(1);
}

test('a separation-known-answer job runs on standard ubuntu with a time limit and read-only permissions', () => {
  const j = job('separation-known-answer');
  assert.match(j, /^ {4}runs-on: ubuntu-latest$/m);
  assert.match(j, /^ {4}timeout-minutes: \d+$/m);
  assert.match(text, /^permissions:\s*\n\s+contents: read$/m);
  assert.doesNotMatch(j, /permissions:|secrets\.|vars\./);
});

test('it installs the shell from the lockfile without the Electron download or the CUDA fetch', () => {
  const install = steps(job('separation-known-answer')).find((s) => /npm ci/.test(s));
  assert.ok(install, 'npm ci step');
  assert.match(install, /working-directory: store/);
  assert.match(install, /ELECTRON_SKIP_BINARY_DOWNLOAD: '1'/);
  assert.match(install, /ONNXRUNTIME_NODE_INSTALL: skip/);
});

test('it fetches the pinned models, runs the separator tests with the runtime required, then the known-answer check', () => {
  const s = steps(job('separation-known-answer'));
  const at = (re) => s.findIndex((x) => re.test(x));
  const fetch = at(/node scripts\/fetch-models\.mjs/);
  const tests = at(/store-separator-worker\.test\.mjs/);
  const known = at(/node scripts\/separation-known-answer\.mjs/);
  assert.ok(fetch !== -1 && tests !== -1 && known !== -1);
  assert.ok(fetch < known, 'models before the check');
  assert.match(s[tests], /BC_REQUIRE_ORT: '1'/, 'the real-runtime test must not be able to skip here');
  assert.match(s[known], /--out /);
});

test('the known-answer result reaches the run summary even when it fails', () => {
  const summary = steps(job('separation-known-answer')).find((x) => /GITHUB_STEP_SUMMARY/.test(x));
  assert.ok(summary);
  assert.match(summary, /if: always\(\)/);
});

test('the Windows package job waits for the known-answer check as well as the release gate', () => {
  const needs = job('package').match(/^ {4}needs:[ \t]*(.*)$/m);
  assert.ok(needs);
  assert.match(needs[1], /\brelease-gate\b/);
  assert.match(needs[1], /\bseparation-known-answer\b/);
});

test('the package job fetches the models before either packaging step', () => {
  const s = steps(job('package'));
  const fetch = s.findIndex((x) => /node scripts\/fetch-models\.mjs/.test(x));
  const pack = s.findIndex((x) => /npm run dist:appx/.test(x));
  assert.ok(fetch !== -1 && fetch < pack);
  assert.match(s[fetch], /working-directory: store/);
});

test('the launch check writes its verdict inputs to a report and prints it', () => {
  const launch = steps(job('package')).find((x) => /--smoke-test/.test(x));
  assert.match(launch, /BC_SMOKE_REPORT/);
  assert.match(launch, /Get-Content/);
});

test('the throwaway spike workflow and script are deleted', () => {
  assert.equal(existsSync(`${root}.github/workflows/separation-spike.yml`), false);
  assert.equal(existsSync(`${root}tests/spike`), false);
});
