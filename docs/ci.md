# CI scheduling

The public repository's `ci.yml` plans the run, runs its test lanes in parallel
GitHub-hosted jobs, then gives one verdict in a final job named `test` (the
required check). Every lane is `.github/workflows/test-lane.yml`:

- `development-1`, `development-2`, `development-3`: each runs its share of the
  selected development files (root, build, characterization and unit families);
- `release`: release acceptance, once.

Each lane has its own checkout and build directory and first runs the cheap
release size/smoke gate (`tests/release/gate.test.mjs`, which holds the one size
ceiling: the release file, 1 MB). The final `test` job requires every planned
lane to succeed and every unplanned one to be skipped, and checks that each
report names the current commit and the exact planned families, and that each
development lane ran exactly its planned files (a fingerprint of its file list).
Missing reports, failures, cancellations and unexpected skips fail it.

## The split

`build/ci-plan.mjs` uses the existing `build/ci-select.mjs` family selection. A
pull request keeps its selected coverage. A push to `main`, an unknown path or
an unreadable/empty diff selects every family.

The development files are split by the seconds each took in CI, recorded in
`tests/ci-timings.json`: longest file first, each to the lightest lane, and each
lane starts its longest files first. A file with no measurement is counted at the
mean. A narrow selection never makes more lanes than it has files. A lane runs
`npm run test:files -- <its files>`, the same runner and flags as `npm test`; the
lane refuses an empty list (`node --test` with no file would run everything) and
a shard count that does not match the tree.

Measured on run 50665091205 (commit 3f9a0b1, 2026-12-20), when the development
suite still ran as one job: 26.4 minutes against a 30-minute limit (17m41s on
2026-10-20, 26 minutes on 2026-12-19). The release job took 6m02s. The per-file
seconds sum to 4,510 at three files at a time on the 4-core runner; the
characterization family is 4,007 of them. The slowest files:

| seconds | file |
|---:|---|
| 338 | `tests/characterization/kbd-journey-3-next-day-recheck.test.mjs` |
| 202 | `tests/characterization/songs-my-speed.test.mjs` |
| 173 | `tests/characterization/kbd-journey-2-computer-keys.test.mjs` |
| 170 | `tests/characterization/kbd-journey-1-midi-return.test.mjs` |
| 134 | `tests/unit/drum-kit-trainer.test.mjs` |
| 113 | `tests/characterization/songs-wait-mode.test.mjs` |
| 102 | `tests/characterization/kbd-midi-negative-controls.test.mjs` |
| 99 | `tests/characterization/beat-cues-trainer.test.mjs` |
| 93 | `tests/characterization/kit-double-hits.test.mjs` |
| 89 | `tests/characterization/mic-room-check.test.mjs` |

No one file dominates: the top four are a fifth of the total, and the longest
fits well inside one lane. Three lanes come to about 1,505 seconds each, about
10 minutes a lane with setup. `tests/unit/ci-shards.test.mjs` fails when the
measured split no longer keeps every lane under 15 minutes and inside its time
alarm; then raise `DEVELOPMENT_SHARDS` in `build/ci-plan.mjs` (and add the
matching `development-N` job and its two `DEVELOPMENT_N_*` lines in `ci.yml`'s
`test` job), or refresh the timings:

```sh
gh run view <run id> --log > ci.log
node build/ci-timings.mjs ci.log > tests/ci-timings.json
```

`build/ci-timings.mjs` reads every lane's TAP in the log, credits each test's
`duration_ms` to its file (output is grouped per file) and writes the file in this
format.

## Budgets and the time alarm

Lane budgets live in `build/ci-plan.mjs` (`LANE_TIMEOUT`): 20 minutes for a
development lane, 15 for release; `ci.yml` passes the same numbers. Every job in
`ci.yml`, `test-lane.yml`, `weekly-current-browser.yml` and `release.yml` starts a clock in its
first step and ends with `build/ci-time-alarm.mjs`, which fails the job with a
plain message (the job, its time and its limit) once it has used more than 80% of
its `timeout-minutes`, while it still passes. A job that runs out of time is
cancelled by GitHub and says nothing about why; the alarm fires first.

`release.yml` still runs the whole suite and the release lane one after the other
in one 60-minute job; its budget test reads the same measurements. Its alarm runs
just before the first publishing step, on the time so far, so a tag run past 48
minutes fails before anything is published. A dry run on 2026-12-28 (52398550096)
took 36 minutes from start to end. After publishing it only adds a
warning (`ALARM_WARN_ONLY=1`, `continue-on-error`): failing there would hold back
`pages.yml` and `store-package.yml`, which wait for this run, with the release
already out.

## The weekly run

`weekly-current-browser.yml` runs the same plan and the same lanes, through the
same `test-lane.yml`, on stable Chrome and on Chrome beta, each lane uploading its
own run summary. It used to run everything in one 30-minute job and was cancelled
by that limit six weeks running (2026-11-09 to 2026-12-15); its alert opened an
issue only on `failure`, so a time-out, which GitHub reports as cancelled, opened
nothing. Now anything but success on either leg (failed, cancelled or out of time)
opens or updates the one "weekly browser run failing" issue, and only two green
legs close it.

## Retried tests

`retryFlaky` (`tests/helpers/browser.mjs`) runs a browser measurement up to three times, each in a
fresh page, and prints a line for every attempt it throws away. It is for a measurement a starved
runner can spoil, never for a wrong answer: a thrown error is not retried, and (since 2026-12-28) nor
is a **page exception**. An attempt whose result carries a non-empty `exceptions` list fails the
test at once, accepted or not; before that, a page that threw on the first attempt and ran clean on
the second went green with the exception gone. `tests/unit/retry-flaky.test.mjs` pins both rules and
refuses a call site that returns a page exception as a retryable failure (six did).

A retry can hide a real fault, so every use is listed here
with what it waits out and what removing it would take. Eleven files use it, 22 call sites. Add a
row when you add one; remove the retry, and the row, when the cause is fixed.

| File | Retried | What the retry waits out | What removing it needs |
|---|---|---|---|
| `characterization/bowed-instruments-playable` | 1: the double bass's open E (41.2 Hz) heard | A real `AudioContext` fed a tone for 1.2 s, then one reading of the detected pitch. Late audio frames on a busy runner read as no pitch. | A detection result the test can wait for instead of a fixed 1.2 s sleep. |
| `characterization/kbd-levels-15-16` | 5: level 16's split rhythm (pass, each hand's fail, early tap, re-pressed left hand) | The notes are sent from the page with real `setTimeout` gaps of 20 to 1000 ms, and the app stamps each with its own clock when it arrives. A late timer moves a gap across a pass/fail edge. | The app grading hands-together timing from the MIDI message's own timestamp (the fake port can already send one). An app change, not a test change. |
| `characterization/kbd-midi-check-path` | 2: C3 (a computer key mid-phrase), C7 (a clean MIDI pass) | A real key or MIDI event sent when the audio clock reaches the note's time; the app stamps it on arrival, so a late delivery lands outside the step's window. | As above: an input the test can stamp. The debug hook's stamped note (`songsNoteAt`) cannot stand in, because these two prove the real input route. |
| `characterization/kbd-midi-negative-controls` | 2: T1 (early, late and on time on a rhythm step), T5 (the whole piece end to end) | The same: real events timed against the count-in by wall clock, with a tolerance of the step's own pass rule. | As above. |
| `characterization/mic-channel-mono` | 3: a stable pitch from a WAV on each channel layout; a mono capture; a re-patched cable | Chrome's fake-microphone file through the real capture and detection path; starved audio reads as silence (frequency 0). | Nothing cheap: a zero is also what a broken capture path gives, so the test cannot wait longer or accept less. |
| `characterization/songs-drums` | 1: a mic hit on a tom beat is "not assessed" | A synthesized drum hit through the analyser, then a fixed 900 ms before Stop and check. | Waiting for the hit to be counted instead of sleeping 900 ms. Likely cheap; not done here. |
| `characterization/songs-hand-selection` | 2: only the chosen hand is judged; a rest step logs nothing | A real fake-MIDI send on a timed "Clap the rhythm" step, stamped on arrival. | An input the test can stamp (see `kbd-levels-15-16`). |
| `characterization/songs-hold-tune` | 2: "Hold each note a little longer", at the normal tick and a late 50 ms tick | Microphone frames and the app's timers; the file's own simulation found no miss with the stimulus it uses now (0 of 60, at each delay tried). | A month of weekly runs with no discarded attempt (the log line) would justify removing it. |
| `characterization/songs-input-route` | 1: a mic-detected pitch is logged as `input: "mic"` | The fake microphone through detection inside a timed step. | As `mic-channel-mono`. |
| `characterization/tuner-holds` | 1: a steady 440 Hz tone reaches "holding" | Chrome's fake-microphone file through the tuner; the measured source of most red runs in September (the note in `tests/helpers/browser.mjs`). | As `mic-channel-mono`. |
| `unit/drum-kit-mic` | 2: a synthesized kick and a hi-hat heard through the microphone | The real analyser chain; late audio frames move or drop a hit. | As `mic-channel-mono`. |

Removed on 2026-12-28, each with its cause:

- `unit/drum-kit-mic`, the unnamed hit that is not from a mic. It once read "passed" where a miss was
  expected. The test waited for the bar to be judged in one round trip and read the verdict in the
  next, and the app puts up a fresh bar, not failed, about 400 ms after a judged one. The same read
  could make a bar that wrongly failed look passed, in five other files too. All now read in the page
  the moment the bar is judged (`tests/helpers/bar-judged.mjs`).
- `characterization/songs-tempo-change`, both. Notes went out on page timers; each is now stamped on
  its beat. The retries could never run anyway: a missed wait throws, and a throw is not retried.
- `characterization/kbd-level17-position`, the computer-key pass. Nothing in it is timed. The retry
  could only discard a page exception (a failure) or an exercise with no computer key, and every
  exercise has one (the test now asserts it).

## Other rules

Release acceptance builds both development and release HTML in its own
checkout: the update-check tests deliberately inspect both variants. Shell
regressions run the lane's actual suite script with a fake npm: a failed build
stops acceptance and reports failure, and each development shard runs exactly
its planned files.

All jobs use standard `ubuntu-latest` and refuse to start when repository
visibility is private. This workflow adds no paid runner, cache service or
billing setting. Lanes send compact reports through job outputs; only the final
job uploads the `run-summary-<run>-<attempt>` artifact, with every lane's
result under `jobs`. Detailed TAP output and failure reasons stay in job logs and
step summaries. Failure screenshots/logs carry the lane's name and expire after
one day (a week in the weekly run).

The four keyboard journeys are already one file each
(`tests/characterization/kbd-journey-*.test.mjs`), so the split can put them in
different lanes. Do not replace journeys with skips, shorter timeouts, or a
one-session concurrency override.

Validate planning, failure handling, coverage and workflow contracts offline:

```sh
node --test tests/unit/ci-parallel.test.mjs tests/unit/ci-shards.test.mjs \
  tests/unit/ci-time-alarm.test.mjs tests/unit/ci-timings.test.mjs \
  tests/unit/ci-workflow-no-duplicate-run.test.mjs \
  tests/unit/ci-workflow-artifacts-weekly.test.mjs \
  tests/build/ci-select.test.mjs tests/unit/ci-run-summary.test.mjs \
  tests/unit/workflow-actions-pinned.test.mjs
```

Repository changes still require the full affected families and successful CI.
