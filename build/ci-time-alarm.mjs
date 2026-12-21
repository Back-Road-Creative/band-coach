// Fails a CI job that has used more than 80% of its timeout-minutes, while it
// still passes, so a suite that is creeping up on its limit is noticed before
// the limit cancels it (a cancelled job says nothing about why).
//
//   ALARM_JOB=development-1 ALARM_STARTED_AT=<epoch s> ALARM_LIMIT_MINUTES=20 node build/ci-time-alarm.mjs
//
// The job's first step writes ALARM_STARTED_AT; its last step (before any
// failure-only upload) runs this. ALARM_NOW (epoch s) replaces the clock in
// tests. Prints a GitHub ::error annotation and a step-summary line and exits 1
// when it fires; tests/unit/ci-time-alarm.test.mjs pins the wiring in every job.
// ALARM_WARN_ONLY=1 prints a ::warning instead and exits 0: release.yml's check
// after publishing, which must not fail a run that has already published.
// Only `node:` built-ins.
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ALARM_SHARE = 0.8;

const clock = (s) => `${Math.floor(s / 60)}m${String(Math.floor(s % 60)).padStart(2, '0')}s`;

export function checkTime({ job, startedAt, now, limitMinutes }) {
  if (!job || !Number.isFinite(startedAt) || !Number.isFinite(now) || !(limitMinutes > 0)) {
    return { ok: false, message: `The time alarm cannot measure ${job || 'this job'}: start ${startedAt}, limit ${limitMinutes} minutes.` };
  }
  const took = Math.max(0, now - startedAt);
  const limit = limitMinutes * 60;
  if (took > ALARM_SHARE * limit) {
    return { ok: false, message: `${job} took ${clock(took)}, over 80% of its ${limitMinutes}-minute limit (${clock(ALARM_SHARE * limit)}). Split it or make it faster before it times out.` };
  }
  return { ok: true, message: `${job} took ${clock(took)}, ${Math.round((100 * took) / limit)}% of its ${limitMinutes}-minute limit.` };
}

function main() {
  const num = (v) => (v === undefined || v === '' ? NaN : Number(v));
  const r = checkTime({
    job: process.env.ALARM_JOB,
    startedAt: num(process.env.ALARM_STARTED_AT),
    now: process.env.ALARM_NOW ? Number(process.env.ALARM_NOW) : Math.floor(Date.now() / 1000),
    limitMinutes: num(process.env.ALARM_LIMIT_MINUTES),
  });
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${r.ok ? '' : '**Time alarm:** '}${r.message}\n`);
  if (r.ok) {
    process.stdout.write(r.message + '\n');
  } else if (process.env.ALARM_WARN_ONLY === '1') {
    process.stdout.write(`::warning title=Time alarm::${r.message}\n`);
  } else {
    process.stdout.write(`::error title=Time alarm::${r.message}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
