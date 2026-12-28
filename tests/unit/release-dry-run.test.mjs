// release.yml also runs on workflow_dispatch so the whole release path (build,
// npm test with its posttest release lane, the tested-file hash) can be
// exercised on main without a tag. A dispatch run must publish nothing and
// notify nobody, and must not look like a release to the workflows that wait
// on it. No YAML parser is installed, so steps are split by indentation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const wf = (n) => readFileSync(fileURLToPath(new URL('../../.github/workflows/' + n, import.meta.url)), 'utf8');
const release = wf('release.yml');
const TAG_ONLY = "github.event_name == 'push' && github.ref_type == 'tag'";

const stepsText = release.slice(release.search(/^ {4}steps:[ \t]*$/m)).split('\n').slice(1).join('\n');
const steps = stepsText.split(/\n(?= {6}- )/).filter((s) => /^ {6}- /.test(s));
const find = (name) => {
  const s = steps.find((x) => x.includes('- name: ' + name));
  assert.ok(s, `no step named "${name}"`);
  return s;
};
const ifLine = (s) => (s.match(/^ {8}if: (.*)$/m) || [])[1] || '';

test('release.yml has a workflow_dispatch trigger beside the tag push', () => {
  assert.match(release, /^on:\n(?:  .*\n)*?  workflow_dispatch:/m);
  assert.match(release, /tags:\s*\n\s*- 'v\*'/);
});

test('every step that needs a tag or has an outside effect runs only on a tag push', () => {
  for (const name of [
    'tag must match package.json version',
    'publish GitHub release',
    'prove the downloaded release file',
    'check for HEADLESSMODE_DISPATCH_TOKEN',
    'warn if the Headless Mode site will not be notified',
    'Notify the Headless Mode site',
  ]) {
    assert.ok(ifLine(find(name)).startsWith(TAG_ONLY), `"${name}" must start its if: with ${TAG_ONLY}, got: ${ifLine(find(name))}`);
  }
});

test('nothing that creates a release or dispatches elsewhere is left unguarded', () => {
  for (const s of steps) {
    if (/gh release (create|download)|\/dispatches|gh api/.test(s)) {
      assert.ok(ifLine(s).startsWith(TAG_ONLY), `unguarded outside-effect step:\n${s}`);
    }
  }
});

test('a dispatch run builds, tests and records the tested-file hash, and says what it would publish', () => {
  for (const name of ['record the hash of the file the release lane tested', 'ci.yml must have succeeded on this commit', 'acceptance record must name this candidate']) {
    assert.equal(ifLine(find(name)), '', `"${name}" must run on a dispatch too`);
  }
  assert.equal(ifLine(steps.find((s) => /run: npm test/.test(s))), '');
  const sum = find('summarise what a tag run would publish');
  assert.match(ifLine(sum), /github\.event_name == 'workflow_dispatch'/);
  assert.match(sum, /GITHUB_STEP_SUMMARY/);
  assert.match(sum, /tested\.sha256/);
});

test('SOURCE_DATE_EPOCH is pinned to the commit before the build, as ci.yml\'s lanes do', () => {
  const line = 'echo "SOURCE_DATE_EPOCH=$(git log -1 --format=%ct)" >> "$GITHUB_ENV"';
  assert.ok(wf('test-lane.yml').includes(line));
  const at = release.indexOf(line);
  assert.notEqual(at, -1, 'release.yml does not set SOURCE_DATE_EPOCH');
  assert.ok(at < release.indexOf('run: npm test'), 'it must precede the build (npm test builds in posttest)');
  assert.ok(at > release.indexOf('actions/checkout@'), 'it needs the checkout');
  assert.match(release, /fetch-depth: 0/);
});

test('downstream workflows ignore a dispatch run of release.yml', () => {
  for (const f of ['pages.yml', 'store-package.yml']) {
    assert.match(wf(f), /--workflow release\.yml [^\n]*--event push /, `${f}: the release-gate must only count push runs`);
  }
  const rc = wf('release-consistency.yml');
  const check = rc.slice(rc.search(/^ {2}check:/m));
  assert.match(check, /^ {4}if: .*github\.event\.workflow_run\.event == 'push'/m, 'release-consistency must ignore workflow_run of a dispatch run');
  assert.match(check, /github\.event_name == 'workflow_dispatch' \|\|/, 'its own manual re-run stays');
});

// A dry run is a rehearsal: it must be able to run the suite and the time alarm before the release's
// real-use rows are filled in. Until 2026-12-28 the two gates below stopped a dispatch run exactly as
// they stop a tag, so a dry run could only pass at the moment the tag itself could, and none was ever
// run. Now a dispatch run notes what a tag would be refused for and carries on; a tag still stops.
test('on a dispatch the two pre-publish gates report and carry on; on anything else they stop the run', () => {
  for (const name of ['ci.yml must have succeeded on this commit', 'acceptance record must name this candidate']) {
    const s = find(name);
    assert.doesNotMatch(s, /continue-on-error/, `"${name}" must still fail a tag run`);
    const soft = s.match(/if \[ "\$GITHUB_EVENT_NAME" = "workflow_dispatch" \]; then\n([\s\S]*?)\n\s+else\n([\s\S]*?)\n\s+fi/);
    assert.ok(soft, `"${name}": the only way past a failed gate is an explicit workflow_dispatch branch`);
    assert.match(soft[1], /TAG_WOULD_BE_REFUSED/, 'the dry run records what a tag would be refused for');
    assert.doesNotMatch(soft[1], /exit 1/);
    assert.match(soft[2], /exit 1/, 'every other event (a tag push) stops here');
  }
  const sum = find('summarise what a tag run would publish');
  assert.match(sum, /TAG_WOULD_BE_REFUSED/, 'the summary says what a tag would be refused for');
});

// The same shell, run: a failing gate exits 1 on a tag push and 0 on a dispatch.
test('the acceptance-record gate, run with a failing check: a tag stops, a dispatch goes on and notes why', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, readFileSync: read, chmodSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const s = find('acceptance record must name this candidate');
  const script = s.slice(s.indexOf('run: |') + 6).split('\n').map((l) => l.replace(/^ {10}/, '')).join('\n');
  const dir = mkdtempSync(join(tmpdir(), 'bc-dry-'));
  writeFileSync(join(dir, 'node'), '#!/bin/sh\necho "::error::acceptance record: row \\"W8\\": needs a result" >&2\nexit 1\n');
  chmodSync(join(dir, 'node'), 0o755);
  const run = (event) => {
    const envFile = join(dir, 'env-' + event), sumFile = join(dir, 'sum-' + event);
    writeFileSync(envFile, ''); writeFileSync(sumFile, '');
    const r = spawnSync('bash', ['-e', '-c', script], { encoding: 'utf8', env: { PATH: dir + ':' + process.env.PATH, GITHUB_EVENT_NAME: event, GITHUB_SHA: 'abc', GITHUB_ENV: envFile, GITHUB_STEP_SUMMARY: sumFile, RUNNER_TEMP: dir } });
    return { status: r.status, env: read(envFile, 'utf8'), out: r.stdout + r.stderr };
  };
  const tag = run('push');
  assert.equal(tag.status, 1, tag.out);
  const dry = run('workflow_dispatch');
  assert.equal(dry.status, 0, dry.out);
  assert.match(dry.env, /TAG_WOULD_BE_REFUSED/);
  assert.match(dry.out, /::warning::/);
});
