// release.yml is the tag run: it gates the file it publishes. Pins here keep
// four things from drifting, none of which a PR run can exercise (no PR run
// executes release.yml; the first run of any edit is the next `v*` tag):
//   - its time budget is at least ci.yml's, because it runs the same work;
//   - the release lane runs once (npm test's posttest) and the published file
//     is byte-for-byte the file it tested;
//   - the browser version is recorded;
//   - a failed or cancelled run keeps dist/test-artifacts/.
// No YAML parser is installed, so the steps are split by indentation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function workflow(name) {
  const path = fileURLToPath(new URL('../../.github/workflows/' + name, import.meta.url));
  return readFileSync(path, 'utf8').split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
}

function scalar(step, key) {
  const lines = step.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(new RegExp('^(?: {6}- | {8})' + key + ':[ \\t]*(.*)$'));
    if (!m) continue;
    let value = m[1].trim();
    if (/^[|>][+-]?$/.test(value)) {
      const block = [];
      for (let j = i + 1; j < lines.length && (lines[j].trim() === '' || /^ {9,}\S/.test(lines[j])); j++) block.push(lines[j].trim());
      return block.join('\n').trim();
    }
    return value.replace(/^'(.*)'$/s, '$1');
  }
  return '';
}

function steps(text) {
  const at = text.search(/^ {4}steps:[ \t]*$/m);
  assert.notEqual(at, -1, 'no `    steps:` line found');
  const body = text.slice(at).split('\n').slice(1).join('\n');
  return body.split(/\n(?= {6}- )/).filter((s) => /^ {6}- /.test(s)).map((text) => ({
    text, name: scalar(text, 'name'), run: scalar(text, 'run'), uses: scalar(text, 'uses'),
  }));
}

const release = workflow('release.yml');
const all = steps(release);
const at = (pred) => all.findIndex(pred);
const named = (n) => at((s) => s.name === n);
const timeouts = (text) => [...text.matchAll(/^\s+timeout-minutes:\s*(\d+)\s*$/gm)].map((m) => Number(m[1]));

test('T0 the parser sees the release workflow', () => {
  const names = all.map((s) => s.name).filter(Boolean);
  for (const n of ['locate Chrome', 'tag must match package.json version', 'publish GitHub release', 'check for HEADLESSMODE_DISPATCH_TOKEN', 'Notify the Headless Mode site']) {
    assert.ok(names.includes(n), `step "${n}" not found among: ${names.join(' | ')}`);
  }
  assert.ok(all.length >= 9, `expected at least 9 steps, parsed ${all.length}`);
});

// ci.yml now splits the development suite across parallel lanes, but release.yml
// still runs all of it and then the release lane in one job, one after the
// other. Its budget must hold both, estimated from the measurements the lanes
// are split by (tests/ci-timings.json: every development file's seconds at the
// runner's file concurrency, plus setup, and the release lane), with the same
// 20% headroom the CI time alarm keeps.
test('T1 the tag run budget covers the whole measured suite, which it runs in one job', async () => {
  const { SETUP_SECONDS } = await import('../../build/ci-plan.mjs');
  const rel = timeouts(release);
  assert.equal(rel.length, 1, `release.yml should have exactly one timeout-minutes, found ${rel.length}`);
  const { measured, seconds } = JSON.parse(readFileSync(new URL('../ci-timings.json', import.meta.url), 'utf8'));
  const development = (Object.values(seconds).reduce((a, b) => a + b, 0) / measured.testConcurrency + SETUP_SECONDS) / 60;
  const need = development + measured.releaseJobMinutes;
  assert.ok(need > 30, `the estimate is the whole development suite plus the release lane (${need.toFixed(1)} min)`);
  assert.ok(rel[0] * 0.8 >= need, `release.yml allows ${rel[0]} min but runs the development suite (about ${development.toFixed(1)} min) and the release lane (${measured.releaseJobMinutes} min) back to back; v1.12.0 was cancelled at 30 min with no test failed`);
});

test('T2 the workflow keeps its name and tag trigger; its manual trigger is a dry run (release-dry-run.test.mjs pins the guards)', () => {
  assert.match(release, /^name: release$/m, 'release-consistency.yml fires on workflow_run of "release"');
  assert.match(release, /tags:\s*\n\s*- 'v\*'/, 'release.yml should run on v* tags');
  assert.match(release, /^  workflow_dispatch:/m, 'a dispatch run exercises the release path without a tag');
});

test('T3 the release lane runs once, as npm test\'s posttest, and the file it tested is the file published', () => {
  const tests = all.map((s, i) => [s, i]).filter(([s]) => /\bnpm test\b/.test(s.run));
  assert.equal(tests.length, 1, `expected one npm test step, found ${tests.length}`);
  const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8'));
  assert.equal(pkg.scripts.posttest, 'npm run gate', 'npm test must run the release lane as posttest, or release.yml would not run it at all');
  assert.equal(pkg.scripts.gate, 'npm run test:release');
  assert.match(pkg.scripts['test:release'], /^node build\/build\.mjs && node build\/build\.mjs --release && node --test --test-concurrency=\$\(node tests\/helpers\/browser\.mjs\) "tests\/release\/\*\.test\.mjs"$/, 'the lane builds the dev file (acceptance-update-check reads it) with a direct node call, because a nested npm run prints a banner that renames the release block, then dist/release/band-coach.html, and then tests that file');
  const lane = all.filter((s) => /\bnpm run (gate|test:release|test:all)\b|tests\/release\/\*|build\.mjs --release/.test(s.run) && s.name !== 'prove the downloaded release file');
  assert.equal(lane.length, 0, `only npm test's posttest may run the release lane; also found: ${lane.map((s) => s.run).join(' | ')}`);
  assert.match(tests[0][0].text, /\n\s+env:\s*\n\s+CI: true\b/, '"npm test" must run with CI: true');
  const rec = tests[0][1] + 1;
  assert.match(all[rec].run, /sha256sum dist\/release\/band-coach\.html > "\$RUNNER_TEMP\/tested\.sha256"/, 'the step right after npm test records the hash of the file the lane tested');
  const pubAt = named('publish GitHub release');
  // Only the time alarm may run between them: it reads the clock and writes nothing
  // (tests/unit/ci-time-alarm.test.mjs), and publish re-checks the hash anyway.
  assert.equal(pubAt, rec + 2, `publish is step ${pubAt}, the record is step ${rec}: only the time alarm may run between them`);
  assert.equal(all[rec + 1].name, 'time alarm');
  assert.equal(all[rec + 1].run, 'node build/ci-time-alarm.mjs', 'the alarm runs nothing else');
  const pub = all[pubAt].run;
  const check = pub.indexOf('sha256sum -c "$RUNNER_TEMP/tested.sha256"');
  assert.ok(check >= 0 && check < pub.indexOf('gh release create'), 'publish verifies the recorded hash before gh release create');
});

test('T4 publish uploads the gate file and nothing else creates a release', () => {
  const pub = all[named('publish GitHub release')];
  assert.ok(pub, 'no publish step');
  assert.match(pub.run, /gh release create\s+"\$GITHUB_REF_NAME"\s+dist\/release\/band-coach\.html(\s|\\)/);
  const others = all.filter((s) => s !== pub && /gh release create/.test(s.run));
  assert.equal(others.length, 0, 'only the publish step may create a release');
});

test('T5 the Chrome version is recorded after the guard and before the install', () => {
  const rec = all.filter((s) => s.name === 'record Chrome version');
  assert.equal(rec.length, 1, `expected one "record Chrome version" step, found ${rec.length}`);
  assert.ok(rec[0].run.includes('"$CHROME_BIN" --version'), 'it must run the located browser with --version');
  assert.ok(rec[0].run.includes('>> "$GITHUB_STEP_SUMMARY"'), 'it must write to the step summary');
  const order = [named('locate Chrome'), named('tag must match package.json version'), named('record Chrome version'), at((s) => s.run === 'npm ci')];
  assert.ok(order.every((i) => i >= 0), `a step is missing: ${order.join(',')}`);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), `order must be locate Chrome < guard < record Chrome version < npm ci, got indexes ${order.join(',')}`);
});

test('T6 a failed or cancelled run uploads its test artifacts as the last step', () => {
  const ups = all.filter((s) => /^actions\/upload-artifact@/.test(s.uses));
  assert.equal(ups.length, 1, `expected one upload-artifact step, found ${ups.length}`);
  const up = ups[0];
  assert.equal(up, all[all.length - 1], 'the upload must be the last step so it sees every earlier failure');
  assert.match(up.uses, /^actions\/upload-artifact@[0-9a-f]{40}\b/);
  assert.equal(scalar(up.text, 'if'), 'failure() || cancelled()');
  assert.match(up.text, /^ {10}path: dist\/test-artifacts\/$/m);
  assert.match(up.text, /^ {10}if-no-files-found: ignore$/m);
  assert.match(up.text, /^ {10}name: test-artifacts-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}$/m);
  const days = up.text.match(/^ {10}retention-days: (\d+)$/m);
  assert.ok(days && Number(days[1]) >= 1 && Number(days[1]) <= 14, 'retention-days must be an integer from 1 to 14');
});

// BC-E3: the gate tested dist/release/band-coach.html on the runner; this proves
// the file a learner actually downloads from the release is that same file and
// still passes. A failure here fails the run, so pages.yml and
// store-package.yml (which wait for this run's success) never ship it, and the
// Headless Mode site is not notified.
test('T7 the published file is downloaded back, byte-checked and re-tested before anyone is told', () => {
  const pub = named('publish GitHub release');
  const proofIdx = named('prove the downloaded release file');
  assert.equal(proofIdx, pub + 1, `the download proof is step ${proofIdx}, publish is step ${pub}: it must follow publish directly`);
  const proof = all[proofIdx];
  assert.match(proof.run, /gh release download "\$GITHUB_REF_NAME" -p band-coach\.html -D "\$RUNNER_TEMP\/published"/, 'it must download the published asset by tag');
  assert.match(proof.run, /\bcmp "\$RUNNER_TEMP\/published\/band-coach\.html" dist\/release\/band-coach\.html\b/, 'it must byte-compare the download with the gate file');
  const node = proof.run.split('\n').find((l) => /\bnode --test\b/.test(l)) || '';
  assert.match(node, /tests\/release\/gate\.test\.mjs/, 'it must re-run the release gate');
  assert.match(node, /tests\/release\/acceptance-first-visit\.test\.mjs/, 'it must re-run one acceptance journey');
  assert.match(proof.text, /\n\s+GH_TOKEN: \$\{\{ github\.token \}\}/, 'gh needs the job token');
  assert.match(proof.text, /\n\s+CI: true\b/, 'the re-run must fail closed like the gate (CI: true)');
  assert.match(proof.text, /\n\s+BAND_COACH_HTML: \$\{\{ runner\.temp \}\}\/published\/band-coach\.html\b/, 'the tests must drive the downloaded file');
  const notify = [named('check for HEADLESSMODE_DISPATCH_TOKEN'), named('Notify the Headless Mode site')];
  assert.ok(notify.every((i) => i > proofIdx), 'the site is notified only after the proof');
});

test('T8 the release gate drives the file BAND_COACH_HTML names, like the acceptance lane', () => {
  const gate = readFileSync(fileURLToPath(new URL('../release/gate.test.mjs', import.meta.url)), 'utf8');
  assert.match(gate, /\bacceptanceHtmlPath\(\)/, 'gate.test.mjs must take its file from acceptanceHtmlPath() so BAND_COACH_HTML can point it at the download');
  assert.doesNotMatch(gate, /new URL\('\.\.\/\.\.\/dist\/release\/band-coach\.html'/, 'gate.test.mjs must not hard-code the build path');
});
