// A CI job used to creep up on its timeout unnoticed: the development job went
// from 17m41s (2026-10-20) to 26.4 min (2026-12-20) against a 30-minute limit,
// and the weekly run was cancelled by its 30-minute limit six weeks running.
// Every job in ci.yml, test-lane.yml, weekly-current-browser.yml and release.yml
// now ends with a time alarm that fails the job, in plain words, once it has used more
// than 80% of its timeout-minutes, while it still passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTime } from '../../build/ci-time-alarm.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, 'build/ci-time-alarm.mjs');

test('the alarm fires past 80% of the limit and names the job, its time and its limit', () => {
  const fired = checkTime({ job: 'development-2', startedAt: 1000, now: 1000 + 16 * 60 + 1, limitMinutes: 20 });
  assert.equal(fired.ok, false);
  assert.equal(fired.message, 'development-2 took 16m01s, over 80% of its 20-minute limit (16m00s). Split it or make it faster before it times out.');
  const quiet = checkTime({ job: 'release', startedAt: 1000, now: 1000 + 6 * 60 + 2, limitMinutes: 15 });
  assert.equal(quiet.ok, true);
  assert.equal(quiet.message, 'release took 6m02s, 40% of its 15-minute limit.');
  assert.equal(checkTime({ job: 'x', startedAt: 0, now: 16 * 60, limitMinutes: 20 }).ok, true, 'exactly 80% still passes');
});

test('an alarm that cannot measure fails rather than passing quietly', () => {
  for (const bad of [{ startedAt: NaN }, { startedAt: undefined }, { limitMinutes: 0 }, { limitMinutes: NaN }, { job: '' }]) {
    const r = checkTime({ job: 'plan', startedAt: 1000, now: 1010, limitMinutes: 5, ...bad });
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.match(r.message, /time alarm cannot/);
  }
});

test('the CLI exits 1 with a GitHub error annotation and a step-summary line when it fires', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bc-alarm-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const summary = join(dir, 'summary.md');
  const run = (now) => spawnSync(process.execPath, [CLI], { encoding: 'utf8', env: {
    PATH: process.env.PATH, GITHUB_STEP_SUMMARY: summary,
    ALARM_JOB: 'development-1', ALARM_STARTED_AT: '1000', ALARM_LIMIT_MINUTES: '20', ALARM_NOW: String(now) } });
  const fired = run(1000 + 17 * 60);
  assert.equal(fired.status, 1);
  assert.match(fired.stdout, /^::error title=Time alarm::development-1 took 17m00s, over 80% of its 20-minute limit \(16m00s\)\./m);
  assert.match(readFileSync(summary, 'utf8'), /development-1 took 17m00s, over 80%/);
  const quiet = run(1000 + 60);
  assert.equal(quiet.status, 0, quiet.stdout + quiet.stderr);
  assert.match(quiet.stdout, /development-1 took 1m00s, 5% of its 20-minute limit\./);
});

test('warn-only mode annotates and passes, for a check that must not fail its run', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bc-alarm-warn-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [CLI], { encoding: 'utf8', env: {
    PATH: process.env.PATH, GITHUB_STEP_SUMMARY: join(dir, 's.md'), ALARM_WARN_ONLY: '1',
    ALARM_JOB: 'release', ALARM_STARTED_AT: '1000', ALARM_LIMIT_MINUTES: '60', ALARM_NOW: String(1000 + 50 * 60) } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^::warning title=Time alarm::release took 50m00s, over 80% of its 60-minute limit/m);
  assert.doesNotMatch(r.stdout, /::error/);
});

// Every job with a timeout starts the clock first and checks it last (before a
// failure-only upload), with the job's own limit. release.yml checks it just
// before it publishes, so a slow run fails while nothing is out yet; after
// publishing it only warns: a failed run there would hold back Pages and the
// Store package, which wait for it, and leave a release half out.
const files = ['ci.yml', 'test-lane.yml', 'weekly-current-browser.yml', 'release.yml'];
function jobs(text) {
  const body = text.slice(text.search(/^jobs:\n/m));
  return [...body.matchAll(/^ {2}([a-z][\w-]*):\n((?:(?: {4}.*)?\n)*)/gm)].map((m) => ({ name: m[1], body: m[2] }));
}
const stepsOf = (text) => { const body = text.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n'); return body.slice(body.search(/^ {4}steps:\s*$/m)).split('\n').slice(1).join('\n')
  .split(/^ {6}- /m).slice(1).map((s) => s.replace(/\s+/g, ' ').trim()); };

test('every CI job with a timeout runs the time alarm against its own limit', () => {
  let checked = 0;
  for (const file of files) {
    for (const { name, body } of jobs(readFileSync(join(ROOT, '.github/workflows', file), 'utf8'))) {
      if (/^ {4}uses: /m.test(body)) {
        assert.match(body, /uses: \.\/\.github\/workflows\/test-lane\.yml/, `${file} ${name}: a called workflow must be the lane, which has its own alarm`);
        continue;
      }
      const limit = /^ {4}timeout-minutes: (.+)$/m.exec(body);
      assert.ok(limit, `${file} ${name}: every job needs timeout-minutes`);
      const steps = stepsOf(body);
      assert.equal(steps[0], 'name: start the time alarm run: echo "ALARM_STARTED_AT=$(date +%s)" >> "$GITHUB_ENV"', `${file} ${name}: the first step starts the clock`);
      const at = steps.findIndex((s) => s.startsWith('name: time alarm '));
      assert.ok(at > 0, `${file} ${name}: needs a "time alarm" step`);
      const alarm = steps[at];
      assert.match(alarm, /\bif: always\(\)/, `${file} ${name}: the alarm runs whatever happened before it`);
      assert.ok(alarm.includes(`ALARM_LIMIT_MINUTES: ${limit[1].trim()}`), `${file} ${name}: the alarm's limit is the job's timeout-minutes (${limit[1]})`);
      assert.match(alarm, /ALARM_JOB: \S+/, `${file} ${name}: the alarm names the job`);
      assert.match(alarm, /run: node build\/ci-time-alarm\.mjs$/);
      assert.doesNotMatch(alarm, /ALARM_WARN_ONLY|continue-on-error/, `${file} ${name}: the alarm fails its job`);
      const checkout = steps.findIndex((s) => /uses: actions\/checkout@/.test(s));
      assert.ok(checkout > 0 && checkout < at, `${file} ${name}: the alarm script needs the checkout`);
      let rest = steps.slice(at + 1);
      if (file === 'release.yml') {
        const publish = steps.findIndex((s) => s.startsWith('name: publish GitHub release '));
        assert.equal(at, publish - 1, 'release.yml: the alarm runs just before the first publishing step');
        const warn = steps.findIndex((s) => s.startsWith('name: time check after publishing '));
        assert.ok(warn > publish, 'release.yml: a time check after publishing');
        const w = steps[warn];
        assert.match(w, /\bif: always\(\)/);
        assert.match(w, /\bcontinue-on-error: true\b/, 'it cannot fail the run');
        assert.match(w, /ALARM_WARN_ONLY: 1\b/, 'it only warns');
        assert.ok(w.includes(`ALARM_LIMIT_MINUTES: ${limit[1].trim()}`));
        assert.match(w, /run: node build\/ci-time-alarm\.mjs$/);
        rest = steps.slice(warn + 1);
      }
      for (const later of rest) assert.match(later, /if: failure\(\) \|\| cancelled\(\)/, `${file} ${name}: only failure evidence may follow the alarm`);
      checked++;
    }
  }
  assert.ok(checked >= 4, `only ${checked} jobs checked`);
});
