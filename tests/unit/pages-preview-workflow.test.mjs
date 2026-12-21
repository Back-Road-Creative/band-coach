// .github/workflows/pages.yml publishes the whole Pages site: the live copy at /band-coach/ and the
// preview of main at /band-coach/preview/ (README "Phone copy", "Preview of main").
//
//   - A tag push works as before: it waits for release.yml (release-gate), and the tag becomes the
//     live part.
//   - A push to main waits for ci.yml to pass for that commit, then publishes. It never changes
//     which release is live: it rebuilds the release that is live now from its tag and checks it
//     against the published band-coach.html and, file for file, against the live site.
//   - The preview is the newest commit on main whose ci.yml push run passed.
//   - One deploy at a time (a concurrency group that never cancels a running deploy).
//
// The shell steps run here against fake gh, curl and git, as tag-deploys-wait-for-release-run does
// for the release wait. No YAML parser is installed, so jobs and steps are split by indentation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const text = readFileSync(fileURLToPath(new URL('../../.github/workflows/pages.yml', import.meta.url)), 'utf8');
const SHA = '1874d63f13d5c4777aaee7e872cf126460644b7c';

function job(name) {
  const at = text.search(new RegExp('^  ' + name + ':[ \\t]*$', 'm'));
  assert.notEqual(at, -1, `no job named ${name}`);
  const rest = text.slice(at).split('\n').slice(1);
  const end = rest.findIndex((l) => /^ {2}\S/.test(l));
  return [text.slice(at).split('\n')[0], ...(end === -1 ? rest : rest.slice(0, end))].join('\n');
}
function step(jobName, name) {
  const block = job(jobName);
  const at = block.search(new RegExp('^ {6}- name: ' + name, 'm'));
  assert.notEqual(at, -1, `${jobName} has no step "${name}"`);
  const rest = block.slice(at).split('\n');
  const end = rest.findIndex((l, i) => i > 0 && /^ {6}- /.test(l));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n');
}
function script(jobName, name) {
  const lines = step(jobName, name).split('\n');
  const at = lines.findIndex((l) => /^ {8}run: \|[ \t]*$/.test(l));
  assert.notEqual(at, -1, `"${name}" has no literal block script`);
  const body = [];
  for (let i = at + 1; i < lines.length && (lines[i].trim() === '' || /^ {10}/.test(lines[i])); i++) body.push(lines[i].slice(10));
  return body.join('\n');
}

// Runs a step's script with fake commands. `fakes` maps a command name to a bash body; each call is
// logged to calls. GITHUB_OUTPUT is a file whose key=value lines are returned as `out`.
function run(sh, fakes, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bc-pages-wf-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  for (const [name, body] of Object.entries({ sleep: 'echo "$1" >> "$FAKE_DIR/sleeps"', ...fakes })) {
    writeFileSync(join(bin, name), `#!/usr/bin/env bash\necho "${name} $*" >> "$FAKE_DIR/calls"\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  }
  writeFileSync(join(dir, 'step.sh'), sh);
  const output = join(dir, 'out');
  writeFileSync(output, '');
  const r = spawnSync('bash', ['-e', join(dir, 'step.sh')], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_DIR: dir, GITHUB_OUTPUT: output, GITHUB_SHA: SHA, GITHUB_REPOSITORY: 'o/r', GH_TOKEN: 'x', ...env },
    encoding: 'utf8',
  });
  const read = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8').trim().split('\n').filter(Boolean) : []);
  const out = Object.fromEntries(read('out').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  return { rc: r.status, log: r.stdout + r.stderr, calls: read('calls'), sleeps: read('sleeps'), out };
}

test('pages.yml runs on a v* tag, on a push to main, and by hand', () => {
  const on = text.slice(text.indexOf('\non:'), text.indexOf('\npermissions:'));
  assert.match(on, /tags:\s*\n\s*- 'v\*'/);
  assert.match(on, /branches:\s*\[main\]|branches:\s*\n\s*- main/);
  assert.match(on, /workflow_dispatch:/);
});

test('deploy publishes on a tag or a push to main, never a branch run by hand, and one at a time', () => {
  const dep = job('deploy');
  assert.match(dep, /^ {4}if: github\.ref_type == 'tag' \|\| \(github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\)[ \t]*$/m);
  assert.match(dep, /^ {4}concurrency:\s*\n {6}group: pages-deploy\s*\n {6}cancel-in-progress: false/m, 'a tag deploy and a main deploy cannot run at once, and a running one is never cancelled');
  assert.match(dep, /^ {4}needs: \[?release-gate\]?/m);
  assert.match(dep, /name: github-pages/);
  assert.match(dep, /path: dist\/site/, 'the upload is the assembled site: live at the root, preview\/ beside it');
});

test('release-gate waits for ci.yml on a push to main, and for release.yml only on a tag', () => {
  assert.match(step('release-gate', 'wait for ci\\.yml'), /^ {8}if: github\.event_name == 'push' && github\.ref_type == 'branch'[ \t]*$/m);
  const sh = script('release-gate', 'wait for ci\\.yml');
  assert.match(sh, /--workflow ci\.yml/);
  assert.match(sh, /--commit "\$GITHUB_SHA"/);
  assert.match(sh, /--event push/);
  const attempts = Number(sh.match(/seq 1 (\d+)/)[1]);
  const pause = Number(sh.match(/sleep (\d+)/)[1]);
  const limit = Number(job('release-gate').match(/^ {4}timeout-minutes: (\d+)/m)[1]);
  // ci.yml: plan 5 + development/release 30 in parallel + test 5 minutes, plus queue time.
  assert.ok(attempts * pause / 60 > 40 && limit > attempts * pause / 60, `waits ${attempts * pause / 60} min within a ${limit} min job`);
});

const ghRuns = (answers) => `n=$(grep -c '^gh ' "$FAKE_DIR/calls"); node -e 'const a=${JSON.stringify(JSON.stringify(answers))}; const r=JSON.parse(a); const x=r[Math.min(Number(process.argv[1])-1,r.length-1)]; if(x===null) process.exit(1); process.stdout.write(JSON.stringify(x))' "$n"`;
const ok = { status: 'completed', conclusion: 'success' };
const bad = { status: 'completed', conclusion: 'failure' };
const going = { status: 'in_progress', conclusion: '' };

test('the ci.yml wait: a pass goes on, a failure stops at once, a run still going is waited for, none at all stops', () => {
  const sh = script('release-gate', 'wait for ci\\.yml');
  assert.equal(run(sh, { gh: ghRuns([[ok]]) }).rc, 0);
  const f = run(sh, { gh: ghRuns([[bad]]) });
  assert.notEqual(f.rc, 0);
  assert.equal(f.sleeps.length, 0);
  assert.match(f.log, /ci\.yml/);
  const w = run(sh, { gh: ghRuns([[going], null, [ok]]) });
  assert.equal(w.rc, 0, w.log);
  assert.equal(w.sleeps.length, 2);
  const none = run(sh, { gh: ghRuns([[]]) });
  assert.notEqual(none.rc, 0);
  assert.ok(none.sleeps.length >= 10);
});

const CHOOSE_LIVE = 'choose the live release';
test('on a tag the live part is the tag itself, with no look at the live site', () => {
  const r = run(script('deploy', CHOOSE_LIVE), { curl: 'exit 9', gh: 'exit 9' }, { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v1.13.0' });
  assert.equal(r.rc, 0, r.log);
  assert.equal(r.out.tag, 'v1.13.0');
  assert.ok(!r.calls.some((c) => c.startsWith('curl')));
});

// The pages.yml runs gh lists, newest first: a tag deploy that finished, and older ones.
const pagesRuns = (list) => `echo '${JSON.stringify(list)}'`;
const DONE_1124 = [{ databaseId: 2, headBranch: 'v1.12.4', status: 'completed', conclusion: 'success', event: 'push' }, { databaseId: 1, headBranch: 'v1.12.3', status: 'completed', conclusion: 'success', event: 'push' }];
const ghMain = (runs, { draft = 'false', latest = 'v1.12.4', passed = '1' } = {}) => `case "$*" in
    *"--workflow pages.yml"*) ${pagesRuns(runs)} ;;
    *"release view v1.12.4"*) echo ${draft} ;;
    *"release view --repo"*) echo ${latest} ;;
    *"run list"*"release.yml"*"--branch v1.12.4"*) echo ${passed} ;;
    *) exit 3 ;;
  esac`;
const LIVE_1124 = 'echo \'{"version":"1.12.4","released":"x"}\'';
const onMain = { GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'main', GITHUB_RUN_ID: '99' };

test('on main the live part is the release live now, if it is the last tag deploy, published, and its release run passed', () => {
  const r = run(script('deploy', CHOOSE_LIVE), { curl: LIVE_1124, gh: ghMain(DONE_1124) }, onMain);
  assert.equal(r.rc, 0, r.log);
  assert.equal(r.out.tag, 'v1.12.4');
  assert.notEqual(r.out.skip, 'true');
  assert.doesNotMatch(r.log, /::warning::/);

  const w = run(script('deploy', CHOOSE_LIVE), { curl: LIVE_1124, gh: ghMain(DONE_1124, { latest: 'v1.13.0' }) }, onMain);
  assert.equal(w.rc, 0, w.log);
  assert.equal(w.out.tag, 'v1.12.4', 'a newer release goes live only by its own tag run');
  assert.match(w.log, /::warning::.*v1\.13\.0/);

  const draft = run(script('deploy', CHOOSE_LIVE), { curl: LIVE_1124, gh: ghMain(DONE_1124, { draft: 'true' }) }, onMain);
  assert.notEqual(draft.rc, 0, 'a live site serving a withdrawn release is not republished');
  assert.match(draft.log, /not a published release/);

  assert.notEqual(run(script('deploy', CHOOSE_LIVE), { curl: LIVE_1124, gh: ghMain(DONE_1124, { passed: '0' }) }, onMain).rc, 0);
  assert.notEqual(run(script('deploy', CHOOSE_LIVE), { curl: 'exit 22', gh: ghMain(DONE_1124) }, onMain).rc, 0, 'a live site that cannot be read stops the deploy');
});

// GitHub Pages is behind a CDN: for some minutes after a tag deploy it can still serve the old
// version.json. Read alone, a push to main would then rebuild the OLD release and put it back.
test('on main a live site that disagrees with the last tag deploy (a stale CDN) stops the deploy', () => {
  const runs = [{ databaseId: 3, headBranch: 'v1.13.0', status: 'completed', conclusion: 'success', event: 'push' }, ...DONE_1124];
  const r = run(script('deploy', CHOOSE_LIVE), { curl: LIVE_1124, gh: ghMain(runs) }, onMain);
  assert.notEqual(r.rc, 0);
  assert.match(r.log, /v1\.13\.0/);
});

test('on main a failed or cancelled newer tag run does not count; the last successful one does', () => {
  const runs = [{ databaseId: 3, headBranch: 'v1.13.0', status: 'completed', conclusion: 'failure', event: 'push' }, ...DONE_1124];
  const r = run(script('deploy', CHOOSE_LIVE), { curl: LIVE_1124, gh: ghMain(runs) }, onMain);
  assert.equal(r.rc, 0, r.log);
  assert.equal(r.out.tag, 'v1.12.4');
});

test('on main, while a tag run of pages is still going, this push publishes nothing (that run publishes the preview too)', () => {
  const runs = [{ databaseId: 3, headBranch: 'v1.13.0', status: 'in_progress', conclusion: '', event: 'push' }, ...DONE_1124];
  const r = run(script('deploy', CHOOSE_LIVE), { curl: LIVE_1124, gh: ghMain(runs) }, onMain);
  assert.equal(r.rc, 0, r.log);
  assert.equal(r.out.skip, 'true');
  assert.match(r.log, /::warning::.*v1\.13\.0/);
  const dep = job('deploy');
  const after = dep.slice(dep.indexOf('- name: ' + CHOOSE_LIVE)).split(/\n(?= {6}- )/).slice(1);
  assert.ok(after.length >= 8, 'every step after choosing the live release');
  for (const st of after) assert.match(st, /^ {8}if: .*steps\.live\.outputs\.skip != 'true'/m, `this step must not run when this push publishes nothing:\n${st.split('\n')[0]}`);
});

const CHOOSE_PREVIEW = 'choose the preview commit';
const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40);
test('the preview is the newest commit on main whose ci.yml push run passed', () => {
  const git = `case "$*" in *fetch*) exit 0 ;; *rev-list*) printf '%s\\n' ${C} ${B} ${A} ;; esac`;
  const r = run(script('deploy', CHOOSE_PREVIEW), { gh: `printf '%s\\n' ${A} ${B}`, git }, { GITHUB_REF_TYPE: 'branch', GITHUB_SHA: A });
  assert.equal(r.rc, 0, r.log);
  assert.equal(r.out.sha, B, 'C has no green run yet; B is the newest that passed');
  assert.ok(r.calls.some((c) => /gh run list .*--workflow ci\.yml.*--branch main.*--event push.*--status success/.test(c)), r.calls.join('\n'));
});

test('on main with no green run found, the pushed commit (which the gate saw pass) is used; on a tag, no preview, with a warning', () => {
  const git = `case "$*" in *fetch*) exit 0 ;; *rev-list*) printf '%s\\n' ${C} ;; esac`;
  const m = run(script('deploy', CHOOSE_PREVIEW), { gh: 'exit 0', git }, { GITHUB_REF_TYPE: 'branch', GITHUB_SHA: A });
  assert.equal(m.rc, 0, m.log);
  assert.equal(m.out.sha, A);
  const t = run(script('deploy', CHOOSE_PREVIEW), { gh: 'exit 1', git }, { GITHUB_REF_TYPE: 'tag', GITHUB_SHA: A });
  assert.equal(t.rc, 0, t.log);
  assert.equal(t.out.sha ?? '', '');
  assert.match(t.log, /::warning::/);
});

test('the live part is built from its tag the way release.yml builds, and checked against the published asset', () => {
  const build = step('deploy', 'build the live part');
  assert.match(build, /working-directory: live-src/);
  assert.match(build, /SOURCE_DATE_EPOCH="\$\(git log -1 --format=%ct\)"/);
  assert.match(build, /npm run pages/);
  const check = script('deploy', 'assemble and check the site');
  assert.match(check, /gh release download "\$TAG"[^\n]*--pattern band-coach\.html/);
  assert.match(check, /node build\/live-site\.mjs check --site dist\/site --asset "[^"]+" --tag "\$TAG"/);
  assert.match(check, /node build\/live-site\.mjs same-as-live --site dist\/site --tag "\$TAG"/);
  assert.match(check, /GITHUB_REF_TYPE" != "tag"/, 'the live-site comparison is for main pushes; a tag push is meant to change the live site');
  const checkout = text.match(/uses: actions\/checkout@\S+[^\n]*\n(\s+if: [^\n]*\n)?\s+with:\s*\n\s+ref: \$\{\{ steps\.live\.outputs\.tag \}\}\s*\n\s+path: live-src/);
  assert.ok(checkout, 'the live part comes from a checkout of the chosen tag');
});

test('the preview is built with the preview flag from its own checkout', () => {
  const b = step('deploy', 'build the preview');
  assert.match(b, /working-directory: preview-src/);
  assert.match(b, /npm run preview/);
  assert.match(b, /BAND_COACH_PREVIEW_COMMIT/);
  assert.match(text, /ref: \$\{\{ steps\.preview\.outputs\.sha \}\}\s*\n\s+path: preview-src/);
});

test('the tag guard reads the live checkout of the tag', () => {
  assert.match(step('deploy', 'tag must match package\\.json version'), /working-directory: live-src/);
});
