# Band Coach

One coach, many instruments, including a drum kit. Band Coach listens through a microphone, a
MIDI keyboard, or — for the drum kit — an electronic kit over MIDI, the computer keys,
clicking the drawn kit, or the microphone for kick, snare and hi-hat; it picks every next exercise from your own results, and watches your
energy so practice stays fresh. Free, no account, and your sound never leaves your computer.

Band Coach hears pitch and timing. It cannot see posture, breath, bowing or hand position — use a
teacher or video for those.

## Get it

Download this one file and double-click it:

https://github.com/Back-Road-Creative/band-coach/releases/latest/download/band-coach.html

That is the whole app — one page, nothing to install, no account, and it keeps working with the
network off. Open it in Chrome or Edge: the automated tests run in headless Chromium and a real
Chrome is checked by hand before a release; Firefox and Safari are untested, and Safari has no MIDI
(see [Browser and device support](#browser-and-device-support--what-has-actually-been-tested)).
The app is in English only. Microphone instruments ask for permission the first time;
a MIDI keyboard is optional. To put it away, delete the file.

To check your download is the file we published, compare its SHA-256 fingerprint with the
`band-coach.html.sha256` file on the same release page. On Windows, run
`Get-FileHash band-coach.html -Algorithm SHA256` in PowerShell and compare the result with the
text in that file; on macOS or Linux, put both files in one folder and run
`sha256sum -c band-coach.html.sha256`. With the GitHub CLI,
`gh attestation verify band-coach.html --repo Back-Road-Creative/band-coach` checks the file's
signed build record.

A **Practice / Songs / Progress / Instrument / Settings** bar sits at the top of the page at all
times. Practice is the instrument trainer this page opens on; Songs takes you straight to your
saved and imported tunes; Progress takes you straight to your practice history. Pressing whichever
one you're already on does nothing, so it's always safe to press. Instrument is the one place to
change what you're playing: it names your current instrument (or invites you to choose one the
first time) and opens the full instrument list as a sheet; picking one closes the sheet again.
Settings gathers everything you rarely touch — theme, note naming, backups, reset (it asks before clearing an instrument's progress), an "Erase all my data" button (it asks first, says it cannot be undone and points to "Save a backup"; it then removes your progress, the kept unreadable copy, saved songs, settings and this app's offline copy from this device, and reloads; if another Band Coach tab still has your songs open it says so, asks you to close it and does not reload — nothing was ever sent anywhere, so there is nothing to delete elsewhere), update checks
and the "How this works" explainer — in one plain screen, away from the controls you use every
practice session.

A downloaded file cannot update itself — that's a browser security boundary, not a missing
feature — so the Settings screen carries a "Check for updates" button
instead. Press it and it asks the
Band Coach website for the current version number (nothing about your playing is sent) and
answers right there: up to date, a newer version is out with a link to get it, or it couldn't
reach the server, also with a link to get the current file. It never checks on its own — only on
a press — and a development build (one you built yourself rather than downloaded) says so instead
of checking, since there is nothing meaningful to compare.
Under that button Settings also says how old your copy is ("This copy is 200 days old."), counted
from the build date stamped into the file, so it needs no network and works offline
(`src/core/copy-age.js`). A development build has no build date and shows no age line.

The app follows your system's light/dark setting automatically, or pick Light/Dark yourself from the Theme control next to "Show note names" on the Settings screen. Two more controls next to Theme let you pick how notes are named -- letters, German (H/B), or fixed-do solfege (Do, Re, Mi...) -- and whether the black keys are spelled with sharps, flats, or today's mixed spelling. A "Tuning reference (A4, Hz)" box (415 to 466, default 440) is for players whose group tunes to 442 or similar: the tuner, ear training, recording and song listening judge your playing against it, and the reference tones the app plays follow it. Analysing an audio file you load is not affected. While a session runs the page becomes a focus view: the energy card and "What the coach is leaning on" fold away until End, so the instrument, the prompt, the objective, the feedback and the live stats keep the room. A "Music stand view" checkbox under "Show note names" (off by default) also shows the prompt 1.5x while practicing, for reading it from a music stand.

If your microphone or keyboard is not being heard, the next two sections are the ones to read.
Everything from "Build it from source" down is for people working on the app itself.

## Setting up your input

Press "Set up input" to open Connect, the input list, "Check my microphone" and "MIDI details" —
they stay tucked away until you need them, so the status line (whether the app is hearing you) and
the MIDI activity dot are the only things shown up front.

Pressing Start on a microphone instrument asks the browser for the microphone first and begins once
it is allowed; if it is blocked, the coach says so and tells you to use "Set up input", then "Connect
microphone" (no exercise runs that cannot hear you). Switching to an instrument that does not listen
(Keyboard, Ear training) closes the microphone again.

If you have more than one input
(e.g. an audio interface), pick it from the input list next to Connect. Connect also listens to
your room for about a second and a half the first time and sets the listening thresholds from it,
and the practice screen shows a small level meter while a microphone instrument is listening, so
you can see whether your playing is reaching the app. "Check my microphone" listens for 3 seconds
of quiet and tunes the listening thresholds to your room and hardware instead of a
one-size-fits-all level, including the level the pitch detector itself gates on; a small meter
shows the live input level. An instrument plugged into only one channel of a 2-channel interface
is summed into the listening path rather than silenced.
While you practise, the coach line says why nothing is being judged: "not hearing anything" or "too quiet to judge" only after about 4 seconds of quiet, counted from the start or from your last clean note (you may still be getting ready, or a note may still be ringing out), and "a chord" as soon as it hears one. In a room the check measured as quiet, an unplayed mic is simply waiting for you, so those two lines are not shown until a sound loud enough to judge arrives and is still not a clean note. The moment a clean single note is heard, that warning comes down and the line it replaced comes back.

On a guitar and the other plucked instruments, each new note starts with GET READY in the corner of the picture while the time bar stays full, for 1.5 seconds; NOW shows as the bar starts to run. A note played during the get-ready still counts. A bright dot is the note being asked for. No dot means this one is from memory, the picture says so, and Show me lights it. A hollow ring is what the mic hears, only at the octave it hears, and rings show even before you press Start, when nothing is being judged. The two open E strings read Low E and High E, and on a string instrument a wrong note with the same name gives both octaves.
One pluck gets one answer. Plucking the same note again counts once the string gets clearly louder than it was ringing (about a third louder), so a repeat works at an ordinary mic level, while a softer re-pluck waits for the ring to fade. A reading that only flips octave inside one ring is not answered again, unless it settles on the note asked for, and a brief loss of pitch inside a pluck does not restart the count.

Both checks say what they are doing and what they heard in the line beside the button ("Checking the
room — stay quiet", then "Your room is quiet." or a background-noise warning). If you start playing
while Connect's check is listening, it does not mistake your playing for the room: it says it heard
sound, keeps the standard settings (nothing is saved) and points you to "Check my microphone"; the
next Connect tries again. Steady pitched sound counts as playing for Connect's check, and so do
repeated plucks, strums or drum hits. "Check my microphone" only turns you away for those repeated
hits, so a steady hum in a room is learned there, but it tells you it heard playing and asks you to
try again in silence if you were playing, and saves nothing. Both checks wait up to 3 seconds for
the microphone to start delivering sound before they listen; if none arrives (a silent or
not-yet-started input, never a real quiet room) they say they could not get a reading, keep the
standard settings and save nothing, rather than telling you the room is quiet. If something goes
wrong while "Check my microphone" is listening, it says so in its own words (not "no reading") and
saves nothing. The room level
belongs to the microphone it was measured on: picking a different input forgets it and the new input
gets its own check, and a check still running when you switch inputs or the microphone stops is
thrown away ("Check my microphone" says it was interrupted). A room level saved by an older version
of the app may have learned playing, so it is discarded the next time the app starts, and the same
goes for one inside a progress file you restore; the next Connect measures again.

Switching away from the tab (or backgrounding the app on a phone) stops the microphone and
suspends audio outright, rather than merely pausing the exercise on screen — the OS mic indicator
goes off, exactly as if you had closed the tab. Coming back does not reopen the mic on its own:
press Connect again and the status line and mic indicator catch up. If you resume a drill that
needs the mic before doing that, the coach says the mic was released and to press Connect (it does
not run the drill deaf and blame your microphone). The app's own clock does come back on its own, though — the moment the tab is visible
again (or, on a phone, the moment the OS restores it from its back/forward cache), suspended audio
resumes so a lesson already in progress keeps ticking rather than freezing solid until some other
click happens to wake it.

Press "Connect MIDI" to use a keyboard. The status line only says a device is connected once the
page has actually opened it, so "Keystation found. Press any key on it." means the keyboard is
wired up but the app has not heard a note yet, and "Keystation is working." means it has. With two keyboards each is judged on its own: "Alpha
is working. Beta found. Press any key on it." means only Alpha has been heard. If it
instead says another program may be using the keyboard, close whatever else has it open (another
tab, a DAW) and press Connect again — though it is worth pressing a key first, because the app
listens to every port whether or not it managed to open it, and a note actually arriving is taken
as better proof than opening the port was. A small dot next to Connect blinks on every MIDI byte the
page receives, even with no exercise running — useful for telling "the app cannot see my keyboard"
apart from "the app sees it but has nothing to judge right now". "MIDI details" opens a readout of
every input's name, connection state and the last few raw messages heard, each with the
milliseconds since the previous message from the same input (e.g. `99 24 64  +15 ms`; handy for
sizing a filter window when a kit sends two signals per hit), for tracking down a
silent keyboard on your own machine. A drum kit often sends one strike as several notes: the same
note again, softer, up to about 60 ms later, a soft snare note just after a hi-hat, or soft snare and
tom notes just after a kick played at full force. On a kit screen
or the drum channel those count as one hit, and MIDI details says how many it ignored ("Double hits
ignored: 3") with the raw bytes still listed. A flam still counts as two, as long as the second hit is
louder; a flam played loud then soft, or with both hits at full strength, reads as one, and so does a
soft snare played within 25 ms of a full-force kick. Held notes are tracked per device, so two keyboards (or a
disconnected one plugged back in) holding the same pitch never cancel each other, and switching
away from the tab, letting the window lose focus, or unplugging mid-note releases whatever was held.
The page keeps one MIDI connection: pressing Connect again reuses it instead of opening another, and if Chrome's question was dismissed or blocked the next press asks again.

Proof that a keyboard works is earned per device, not kept once earned: swap a proven keyboard for
one that has never sent a note and the status line goes back to "found", not "is working", until
that device actually says something. In three fallback states — this browser has no Web MIDI API,
MIDI was refused or could not start, or MIDI works but nothing is plugged in — the status line also
says screen keys and computer keys still work as practice, not as proof a real keyboard works.
Chrome 124 and later shows a small "Use your MIDI devices" box under the address bar every time the
app asks. Answering Block, or closing the box, shows "Chrome asked to use your MIDI devices and the
answer was no" and turns the button into "Try MIDI again", which asks again. If Chrome stops
asking, click the icon left of the address bar (site settings) and set MIDI devices to Allow. A
browser with no MIDI support on this computer says it "could not reach MIDI"; "No MIDI device is
plugged in" is a separate message meaning MIDI works but no keyboard is connected.

A drum kit gets its own messages. With no kit found, the status line says so, says what to check
(power, USB cable, a USB-MIDI adapter for a kit with only a round 5-pin socket) and says the
microphone is listening for now, kick, snare and hi-hat only. If the kit appears later it is picked
up and that message goes away. If MIDI is refused or unavailable, the reason is shown with the same
microphone line. The status line says "Hit any pad" and the keyboard range button is not offered.
The Windows Store app has no permission box and no address bar, so a refusal there never gives the
Chrome advice: it says the fault is in the app and points to Settings > Copy diagnostics. "MIDI
details" shows the exact error; in the Store app it also goes in the diagnostics.

A song practice
attempt's learning
record carries which route actually played it: "midi" only when every judged note was a real MIDI
note-on, "computer-key" or "mic" when every judged note came from that one route instead, "mixed"
when the judged notes disagree on route, and the field is left off entirely when any judged note's
route is unknown (as with a screen-key click) — so a later look at your history can tell a song
played on a real keyboard from one played on the computer keys as a stand-in, without ever
guessing at a route the app never actually recorded.

A small keyboard (25, 32, 37 or 49 keys) cannot play a note it does not have. Once a keyboard is
connected, "Set my keyboard's range" (under "Set up input") asks you to play your lowest key, then
your highest, and shows "Range: C3 to C5 (25 keys)". Two keys less than an octave apart are
refused with a reason and the app keeps waiting. The range is kept on this device for that
keyboard's name, in the same saved data as your settings (so it is in "Save a backup" and goes with
"Erase all my data"), and "Forget this range" removes it. While a range is stored, keyboard lessons that ask
for single notes are moved by whole octaves to sit inside it; a lesson that cannot be moved to fit
is left as it is. Songs, chords and two-hand lessons are not moved. With no range stored nothing changes.
A key press that arrives twice within 120 ms (a keyboard that doubles a hit) counts once: the repeat neither
reads as "not higher than your lowest key" nor shows up afterwards as a played note
(`tests/characterization/midi-range-doubled.test.mjs`).

"Play it for me" sends a song's notes out to a connected MIDI keyboard so it plays itself. Open
"Set up input", pick your keyboard under "Play songs on" (it only appears when the browser
reports a MIDI output), then press "Play it for me" on a song's practice step; it follows the song's
own tempo, tempo changes included, and the same button turns into "Stop playing", which silences the
keyboard within about a fifth of a second (notes go to the browser only that far ahead, because a
note already handed over can't be taken back). Leaving or hiding the tab also stops it. While the keyboard is playing, anything it
sends back is ignored, so its own playing is never judged as yours. With no output picked there is
no button, and Check mode never shows it (hearing the answer would spoil the check). The scheduling
and sending logic lives in `src/core/midi.js` (`scheduleSong`, `playOnOutput`, `stopAll`,
`describeOutputs`); the pick/stop/end-of-play rules are `createMidiOutPlayer` in
`src/core/midi-out-player.js`. The backup save/restore decisions (size gate, which message, songs
before profile) are in `src/core/backup.js`.

When a keyboard song attempt is recorded as played on the computer keys, or pieced together from
more than one route, "My progress" (below) does not count it as passed on your own: it is practice
worth having but not proof the skill transferred to a real keyboard. A keyboard drill or warm-up
answer now records its route too, and one played on the computer keys or on-screen keys is the
same story: practice, not counted as passed on your own. An on-screen click during a song is still
not labelled with its route. A keyboard song is played on a MIDI keyboard or the
computer keys; the on-screen keys are hidden while a song is open.

## Build it from source

Everything from here down is for building Band Coach yourself or working on it. If you only want
to practise, you are done above.

```
npm ci
npm run build
```

That writes the same page to `dist/band-coach.html`. `npm run build -- --release` writes the
minified one attached to each release, `dist/release/band-coach.html` (`build/build.mjs:8-9`).
`npm run stage` builds that release file and the dev page (the release files test README step 6
against it), runs `tests/release/*.test.mjs` against the release file, and only
if there are no failures and no todo rows copies it to the D: drive (`/mnt/d` under WSL, or
`BC_STAGE_DIR`) so the five-minute human check can double-click `D:\band-coach.html`. It prints
the size and sha256 and writes `band-coach.html.evidence.json` beside the copy (sha256, bytes,
commit, dirty flag, pass line, time) for the acceptance record (`build/stage.mjs`).
Everything under `src/` is only needed to build it.

Run `npm run build && npm run shots` to actually LOOK at the UI: it drives the built app in the
same headless Chromium the tests use and writes `dist/screenshot-desktop.png` (1440x900) and
`dist/screenshot-phone.png` (390x844, phone viewport emulation on) — so a UI change can be checked
visually without a human pasting an ad hoc shell command, and `tests/build/shots.test.mjs` proves
the capability itself still works. `npm run shots -- --instruments` builds, then writes
`dist/shots/<id>-<idle|how|target>-<desktop|phone>.png` for every instrument the picker lists, plus
`dist/shots/index.html` as a contact sheet. Instruments with no How-to-play chart are listed in the
sheet as "no how panel", and target shots that could not be reached are listed as skipped.

Run `npm run review-packet -- kbd` to build a standalone, offline review packet for a real player
to check the keyboard trainer's teaching content against a named method book -- see
[docs/review-workflow.md](docs/review-workflow.md) for what it contains and what its downloaded
result is for.

Working on this repo with an AI coding agent: `.codex/hooks.json` gives a Codex session started
here the same command guards a Claude Code session already gets from its user-level hooks (no direct
push to `main`, no destructive git). It calls the workspace dispatcher at
`/home/dev/workspaces/.codex/gov/dispatch.py` by absolute path and does nothing on a box without it.

## Test

```
npm test
```

Needs Node 22+. `pretest` runs the build first, so tests always see a fresh `dist/band-coach.html`,
and `posttest` runs the release gate (`npm run gate`) so a plain `npm test` also proves the release
file downloads cleanly. Tests use only Node built-ins plus `esbuild` (the one build-time dependency).

Each family of tests also has its own script, so one can be run alone. Every script builds what its
family needs first (`tests/families.json` declares it, and a unit test checks the scripts agree), so none
needs a separate `npm run build`; a test that opens a page whose file is missing fails at once, naming it:

| script | runs | drives a browser |
|---|---|---|
| `npm run test:unit` | `tests/unit/*.test.mjs`, `tests/unit/notation/*.test.mjs` | a dozen files here launch Chromium (the harness's own tests, drum-kit, preference-sanitiser, file-chooser and CI-summary tests) |
| `npm run test:build` | `tests/build/*.test.mjs` | `pages-offline.test.mjs` and `preview-isolation.test.mjs` only |
| `npm run test:char` | `tests/characterization/*.test.mjs` | every file |
| `npm run test:root` | `tests/*.test.mjs` | no |
| `npm run test:browser` | `tests/characterization/*.test.mjs` plus `tests/build/pages-offline.test.mjs` and `tests/build/preview-isolation.test.mjs`: the files whose whole job is to drive the page | yes |
| `npm run test:release` | builds the dev build, then `dist/release/band-coach.html` (one release test opens the dev build; a dev build clears `dist/`, so it goes first), then `tests/release/*.test.mjs` (`npm run gate` is an alias) | every file |
| `npm run test:all` | build, then every family above in `npm test`'s order, then `test:release` | |
| `npm run test:files -- <file> ...` | just the files named, with `npm test`'s runner flags; build first (`npm run build`). CI's development lanes run their share of the files this way | the files named |

`npm test` is unchanged: `pretest` (build), every family in one run, `posttest` (`npm run gate`).

CI narrows a pull request to the families its changed files need. `tests/families.json` lists each
family's script, globs and whether it needs a build, plus the rules that map changed paths to
families (`src/core/**` and `tests/unit/**` select `test:unit`; a test directory selects its own
family; `src/**`, `build/**` and the shared test helpers select every family). `node build/ci-select.mjs
[--base <ref>] [file ...]` prints the scripts for the changed files (default: `git diff --name-only
origin/main...HEAD`); an unknown path, an empty list or an unreadable diff prints `test:all`, so a gap
in the manifest costs time, never coverage. A push to `main` always selects every family.
CI then splits the selected development files across three parallel jobs by the seconds each file
took in CI (`tests/ci-timings.json`); release acceptance is its own job. `docs/ci.md` has the details.
`build/ci-summary.mjs` still requires the release block whenever the release family was selected, and
reports "not run (narrow selection)" when a pull request's selection left it out on purpose.

Six kinds of tests live under `tests/`:

- `tests/import.test.mjs` checks the built file stays one self-contained page.
- `tests/build/*.test.mjs` check the build itself — one output file, one inlined script.
- `tests/characterization/*.test.mjs` drive the real, built app in a headless
  Chromium over the Chrome DevTools Protocol (`tests/helpers/browser.mjs`,
  Node's built-in `WebSocket`/`fetch`, no npm dependency) and pin its
  current, as-shipped behaviour — this is what proves a future change to
  `src/` changes nothing a learner can see.
- `tests/release/gate.test.mjs` (`npm run gate`) builds the release file
  (`node build/build.mjs --release` → `dist/release/band-coach.html`) and drives *that* file the
  same way, plus a fake microphone, to prove the thing a learner actually downloads works: no
  network calls, no console errors, the debug hook is gone, the version is stamped, the file is
  under the 1 MB size budget (the one size ceiling; there is none on the development build), and a
  note played into the microphone is heard.
- `tests/release/acceptance-*.test.mjs` (also run by `npm run gate`) use the release file the way a
  person does, which the ordinary harness cannot: it allows autoplay, answers the microphone prompt
  by flag and keeps only console errors, which is how candidate `e4b6fb5` passed every test and then
  failed its first hand run on an AudioContext warning. An acceptance launch
  (`launchPage(path, { acceptance: true })`, normally through `withAcceptancePage` in
  `tests/helpers/browser.mjs`) runs a full Chrome or Chromium under normal autoplay and permission
  policy, answers permissions with `page.grant` / `page.deny`, drives real mouse, touch and keyboard
  input, backgrounds the tab for real with a second tab, and records console warnings, the browser
  log, requests with their initiators and each AudioContext's state (read through the DevTools
  WebAudio domain, so no debug hook). It refuses a page that still has `window.__coach`. Only the
  fake microphone device is simulated; each file prints its html path, sha256 and size, the browser
  version, the launch flags and what is simulated. A failing test writes a screenshot, the console
  and log entries, the requests and that identity to `dist/test-artifacts/<test file>/<test name>/`.
  It drives `dist/release/band-coach.html`, or the file in `BAND_COACH_HTML`.
  `tests/release/acceptance-live-capture.test.mjs` plays looped plucked-string WAVs (a pass quiet and loud, a wrong
  note on a guitar and on mallet bars, a repeat, silence, room noise, a clipped note, a chord) through the fake
  microphone and reads #feedback and #coach as a learner would; about 95-205 s depending on box load (the upper end is a box shared with other runs), 11 launches.
- `tests/build/pages.test.mjs` and `tests/build/pages-offline.test.mjs` check the "phone copy"
  PWA build (below): the file set, the manifest, the generated icons, the service worker's
  precache list, that it never changes the one-file release build, and — in headless Chromium
  against a throwaway loopback HTTP server — that the service worker actually activates and the
  app still renders after the server is stopped and the page reloaded.
- `tests/build/preview-build.test.mjs` and `tests/build/preview-isolation.test.mjs` check the
  preview of main (below, "Preview of main"): its files, label and worker, and, with the live and
  preview builds served from one loopback server, that each one's progress, songs and Erase all
  leave the other's data alone. `BAND_COACH_PREVIEW_SITE=<dir>` makes it drive an assembled site
  instead (live at the root, `preview/` inside, as `pages.yml` uploads it), such as the rebuilt
  released live part beside a preview.
- The preview's Run sheet (below, "Run sheet and test song"): `tests/unit/run-sheet.test.mjs` holds
  the rows and the copied text; `tests/characterization/run-sheet.test.mjs` drives the screen on a
  preview served from a loopback address (device rows, saving, Copy results, each Ready check line
  with and without a fake kit and microphone, Load test song); `tests/unit/test-song-lib.test.mjs`
  and `tests/unit/test-song-build.test.mjs` make the test song from made-up stems and measure its
  chart; `tests/release/run-sheet-excluded.test.mjs` proves the release file carries none of it.

Some npm setups run with `ignore-scripts` on (check `npm config get ignore-scripts`), which skips
`pretest`/`posttest` entirely — run `npm run build`, `npm test`, and `npm run gate` as separate
commands there. CI runs every family on every push to `main`, split across parallel jobs (above and
`docs/ci.md`); a pull request runs the families its changed files select.

`npm run coverage` measures unit-test line coverage of `src/core`, `src/song` and `src/audio`, writes
`coverage/lcov.info` (git-ignored) and fails if any of them falls below its floor in
`tests/unit/coverage-floor.mjs` (`COVERAGE_FLOORS`: core 98, song 97, audio 99) or is missing from the report. It is not part of `npm test`; the
weekly `coverage.yml` workflow runs it, keeps the report as an artifact and opens one issue when the run fails.

The helper looks for a browser in this order: the `CHROME_BIN` environment
variable, a Playwright headless-shell install under
`~/.cache/ms-playwright/chromium_headless_shell-*`, then `google-chrome`,
`google-chrome-stable`, `chromium` or `chromium-browser` on `PATH`. Set
`CHROME_BIN` to point at a specific binary if none of those are found; the
tests fail loudly (never skip) when no browser turns up. The acceptance lane looks
differently, because the headless shell is not a real browser's autoplay and permissions: `CHROME_BIN`,
then a full Playwright build (`~/.cache/ms-playwright/chromium-*`), then `google-chrome` on `PATH`; it
throws, naming what to install or set, rather than fall back to the shell.

When `retryFlaky` discards an attempt and a later one passes, the run still prints a
`retryFlaky: ... discarded attempt N` line to stderr, so a second-try pass is visible.

`npm test`, `npm run test:release` and `npm run stage` cap how many test files (and therefore how many Chromiums) run at
once: a quiet box keeps node's own default (one less than the core count), but
past that the cap backs off as the box's load average climbs, so the suite
can't launch more browsers than the machine can actually boot in time
(`computeTestConcurrency` in `tests/helpers/browser.mjs`). A quiet box is
deliberately left exactly as it was — raising concurrency even by one starves
the real-time audio tests. If a box is loaded by something the load
average doesn't capture, set `BAND_COACH_TEST_CONCURRENCY` to force a lower
number.

Each of them computes that cap with a `$(...)` command substitution, so it
needs a POSIX shell. That covers Linux, macOS and WSL, which is everything this
repo and its CI actually run on. In a bare Windows `cmd.exe` it will not expand:
run `node --test` yourself with an explicit `--test-concurrency=<n>`, or set
`BAND_COACH_TEST_CONCURRENCY` and use a shell that supports it.

A few characterization tests are named `CURRENT BEHAVIOUR (flaw ...)`. They
pin known judging bugs on purpose so a later change to the app is forced to
touch them deliberately instead of silently inheriting the bug — they are
not something to "fix" by editing the test.

`tests/characterization/a11y-axe.test.mjs` runs [axe-core](https://github.com/dequelabs/axe-core)
(an exact-pinned devDependency, the one runtime npm package the app itself never ships) over the
built `dist/band-coach.html` in its main states — first load, an instrument selected and a lesson
started, each side panel open (Songs' own internal screens and Ear training included), and the
input set-up sheet (mic/MIDI device, calibration) — and fails on any WCAG 2/2.1/2.2 A/AA violation. The
separate Settings nav destination (theme/mode toggles, `#settingsView`) has its own axe scan,
`tests/characterization/settings-view.test.mjs`. It is a real scanner check, not a hand-picked list
of rules, so it catches whatever the other a11y characterization tests above were not written to
look for.

`src/song/eval/roundtrip.js` scores transcription against *synthetic* pitch frames rendered from
the one-hand starter melodies (`starterMelodies`, `src/song/starter/index.js`) — useful for
catching a pipeline regression, but it never runs real audio through the detector; the harness is
monophonic, so the two-hand starters are left out rather than scored as if they were one line. `src/song/eval/pcm.js` does: it runs a labelled real-audio clip through the
same `framesFromPCM` → `transcribe` path Learn this uses, and scores the result (precision,
recall, F1, onset/release timing error, octave errors) against hand-made ground truth.
`tests/fixtures/audio/README.md` documents the corpus manifest format the eval reads and ships
with no clips (nothing here is downloaded — a corpus is added by hand). `docs/pilot.md` lays out
the small, formative human pilot this eval feeds into.

## Backups

Progress is saved in the browser, keyed to the exact file path Band Coach was opened from — moving
or re-downloading the file can lose it, since browsers do not share that storage across paths. Every
save is verified by reading it back; if a save cannot be written (storage full, or private browsing
blocking it), a plain-language status appears both on the main practice screen and in Settings, until
a later save succeeds — you never have to open Settings to find out progress is not being kept. Open
blocking it), Settings shows a plain-language status until a later save succeeds. After the first
session long enough to log, Band Coach asks the browser to keep its data even when the device runs
low on space (`navigator.storage.persist()`, `src/core/storage-keep.js`), and the foot of Settings says whether
it does and about how much is stored, or that it may not and a backup is the safe copy. Open
the Settings screen for "Save a backup", which downloads
`band-coach-progress.json`, and "Restore a backup", which loads one back in. The backup file now
carries your saved songs (from the Learn and Songs panels) alongside your practice progress (if this browser will not let Band Coach read the saved songs, the backup is still saved with your progress and the message says the songs are not in it), so
restoring one brings both back — a restore replaces your progress and songs together, and if the
songs in the backup cannot be stored on this device, nothing changes: your current progress and
songs are left exactly as they were. A single song Band Coach can no longer open (one saved before a
length limit, say) is left out and counted in the message; everything else restores, and that song stays in
the file. A backup too big to restore (over 64 MB) says so when you save it, and the reminder to back up stays on. Songs' backing recordings (see "Backing tracks") are left out unless **Include backing recordings (larger file)** is ticked; ticked, each goes in with its name, line-up and a hash, as many as keep the file under 64 MB (the save says how many were left out), and restoring puts each back under its song only if its bytes still match that hash (a damaged one is refused and counted in the message). A backup without recordings -- every backup made before, and every one made with the box clear -- restores exactly as it always has. An older backup made before songs were included still restores —
it just has no songs to bring back. Restoring a backup that holds a song you already have (identical notes and title) keeps the one copy instead of adding a "(2)" duplicate; picking a file again, or "Save a copy", still adds a second song. A backup file that is damaged or was written by a newer Band
Coach is refused with a message explaining why, before any "replace your progress" question is asked, and your current progress is left untouched. That question names the day the backup was made, so an old file picked by mistake is easy to spot, and once a restore is done Settings offers "Undo restore", which puts your progress back as it was just before (songs the backup added stay in your library). A quiet reminder appears at the end of a session long enough to be logged (8 answers or more) when you have not saved a
backup in the last week — never after a session too short to log, since there is nothing yet to lose. If the progress saved on this device cannot be read when Band Coach opens, it says so in the same place, starts fresh and keeps the unreadable copy (a "Save the unreadable copy" button in that notice downloads it as a text file), so restoring a backup brings your progress back. The "My progress" panel also shows a practice calendar (minutes and
level changes, one cell per day, for the last 8 weeks) and a daily minutes goal, reported as a consistency record ("practiced N of the last 7 days" and "N of the last 28 days", and the same counts for days that hit the goal) rather than a streak, so a missed day lowers a count and never resets anything to zero — the
practice log itself only keeps the most recent 60 sessions, so days older than that say "earlier
sessions not kept" rather than a false zero. "Print this week's report" turns the last 7 days into a
one-page, printer-friendly summary for a teacher or parent. The backup, restore and "Check for updates" messages
above are read from the string tables in `src/core/i18n.js` (`t(id, params)`) rather than
hardcoded. English is the only language: Spanish was removed because it was half-done (many
screens stayed English with Español picked), nobody had reviewed it, and every change had to add it.
The seam stays so a language can be added back: a new table in `src/core/i18n.js`, an entry in its
`LOCALES` list and a picker in Settings (`DB.prefs.locale` still exists, is saved with your other
preferences and travels in a backup). A profile or backup an older version saved with Español picked
loads in English. `src/index.html`'s own
static labels (headings, button text, help copy `src/app.js` never rewrites at runtime) go through
the same table: each element carries `data-i18n="<id>"` and keeps its English text in the markup as
a pre-JS/no-JS fallback, and `applyStaticLabels` in `src/app.js` overwrites it from `t(id)` at
startup.

- **When something breaks:** an error that escapes the practice loop (a rejected promise, a MIDI
  or microphone handler, the 50 ms pitch timer) is recorded in the in-memory error list and the
  learner sees one dismissible notice (at most one per 30 seconds) instead of silence. Settings >
  "Copy diagnostics" copies the app version, browser string, recent error
  messages (kept for this tab only, so they are still there after the reload the notice asks for; links and file paths blanked, 200 characters each) and whether the microphone, MIDI,
  AudioWorklet and song storage exist; the text stays hidden until you press the button, then it is shown on screen too, so with no clipboard it can be copied by hand. It is
  built from that short list in `src/core/diagnostics.js`, so audio, songs, practice records and
  device ids are not included by design. An error message is whatever the browser or app wrote, so
  it can still name something the app was handling. Nothing is sent anywhere.

## Progress

Before any session is logged, Progress shows a **Start your first session** button (it goes to Practice and presses Start, the same as doing it by hand) and hides the empty practice calendar and goal box, the "By instrument" heading and the "Items to know" picker until there is something to show. Settings sits at the same left edge as Practice. On a phone, Songs and Progress start right under the status row.

Every judged drill answer, warm-up answer and judged song step leaves one small record — which
instrument and skill it was, whether it was independent or asked for help, which parts (pitch,
timing, hold, tune) were actually checked, and how long it took — kept alongside the practice log
described above. A drill answer's, a warm-up answer's, and a song step's record also keeps which
described above. A song try that fails only because of an extra note struck alongside the right
ones (a song step's own limit on wrong notes) is folded into the pitch check as a miss — or the
timing check, on a rhythm or percussion step where pitch is never judged at all — so a try like
that is never counted as passed on your own, even though every other part checked out fine. A drill answer's, a warm-up answer's, and a song step's record also keeps which
input actually played it (MIDI, computer keys, on-screen keys, or mic), left off entirely when that
route is unknown rather than guessed at. The raw sound of your playing or singing is never
recorded; only the judged result is. The record keeps the most recent 500 attempts plus, for each
skill, the first time it was played right (from a drill, and from anywhere) and, for each song
played on that skill, the play that first counted as applied (per-skill records are kept first when
space runs short), so it never grows without limit. The "My progress" panel turns that record into
one plain line — how many tries were made with help (passed or not), passed independently, retained on a
later check (not just repeated in the same sitting), and applied in a song rather than a drill — or,
with nothing recorded yet, says so plainly instead of claiming anything is retained. A given song
only counts toward "applied" once per skill, no matter how many times it is replayed — practising
the same tune over and over is not new evidence a skill transferred to a different song, so it is
not counted as though it were. A keyboard song attempt recorded as played on the computer keys, or
from a mixed route, never counts toward passed on your own (or, in turn, retained or applied),
whatever the judged result — the same is true of a keyboard drill or warm-up answer played on the
computer keys or on-screen keys: it counts as practice, not proof the skill transferred to a real
keyboard. Attempts whose route is not recorded (on-screen clicks in a song, older records) are
still counted as before.

On the keyboard, a starter song played on your own also counts as applied for the notes it uses:
if you had already played one of those notes right in a drill, a correct song attempt counts once
toward "Applied in a song". The same song only counts once, however often you replay it, and only
attempts where the notes themselves were checked count.

On the keyboard, a starter song played on your own also counts as applied for the notes it uses:
if you had already played one of those notes right in a drill, a correct song attempt counts once
toward "Applied in a song". The same song only counts once, however often you replay it, and only
attempts where the notes themselves were checked count. When older attempts are trimmed off the
record, the song attempt that earned that credit is kept alongside the drill attempt it depends
on, so "Applied in a song" never quietly drops just because history grew past the 500-attempt
window.

## Today's plan

Starting a drill session (`src/core/curriculum.js`'s `planSession`/`describePlan`, `src/app.js`'s
`startSession`) has the coach say, in plain words, what the sitting will cover: what's due for
review, then the one active skill you're weakest on (named in plain words, e.g. "G4", never its
internal id), then a short phrase that uses it, then a check with no hints. A second sentence then
says why that skill was picked, straight from `planSession`'s own record (`describeWhy`), never
recomputed -- either it slipped before, or it is the one you've practiced least so far. The drill chooser
follows that same order — review first, then the weak skill on its own, then applying it, then
the blind check — before falling back to today's ordinary level-by-level practice once all four
are done.

On a keyboard level with a suggested starter song (`songFor` from `src/instruments/kbd-songs.js`),
the plan ends with "then play &lt;title&gt;" -- shown as done once a song session for that song is
logged today, which survives opening Songs and reloading the page. The suggestion carries the "Not
yet checked by a player" label, the same one beside the "Play a song with these notes" button.
A learner returning to keyboard practice on a later day also gets one "Welcome back" line naming
their next keyboard-path step (`src/core/pathway.js`'s `pathwayState`), shown once on the first
session of that visit. A "Your keyboard path" button in keyboard practice's own options opens a
panel listing all five keyboard-path steps, marks the current one, and offers one action that goes
there -- every step's outcome labelled "Not yet checked by a player" until a real player's review
lands.

A "Session length" selector (No limit / 5 / 10 / 15 minutes) sits in every instrument's options
(not the Tuner or Capture tools), saved to `prefs.sessionMinutes`; an invalid saved value (anything but 5, 10, 15 or no choice at all)
falls back to No limit rather than a target the coach can't explain. The choice sets the new
session's target when `src/app.js`'s `startSession` runs — a change made mid-session waits for
the next Start, so it can neither fire a surprise break nor cancel one already showing. At the
target, the coach pauses with "That is today's N minutes", naming the real minute count instead
of a fixed number. The tired-pattern cap (three sessions in a row that each ended weaker than
they started) still applies, but only when its 15 minutes is lower than the learner's own
choice — see `tests/characterization/session-length-choice.test.mjs`.

**End on a win.** At a tired break, a break to recover from an error, or when you press End right
after a miss, the break card offers "End on a win: <item>", one item you already know well
(reviewed at least three times and still at 90% or better, `mastered()` in `src/core/srs.js`).
Playing it is a warm-up that does not count, and the session ends straight after it with
"Ended on a win" ahead of the usual summary, so it never adds more than that one item. It is
optional: "End session" is on the same card, and End after a right answer ends at once. Nothing is
offered while nothing is mastered yet, or on levels that are not single notes, chords or short
runs (ear training, drum kit, rhythm bars) — see `tests/characterization/end-on-a-win.test.mjs`.

## Turning an audio file into notes

`src/audio/file-frames.js` is a pure function, `framesFromPCM`, that walks a decoded mono audio
clip (a plain `Float32Array` of samples plus its real sample rate) and produces the same
`frames`/`onsets` shape `src/song/transcribe.js` already reads from a live mic capture — so it
feeds transcribe.js exactly the way a live capture does, teaching that module nothing new. Songs'
own "Add a song" section wires this in directly (`src/ui/songs/record-door.js`'s
`transcribeAudioFile`): its file input lets a learner pick a recording instead of using the
microphone, and it goes through the same check-list step before anything can be practised or
saved — recording and file import both happen only there now; "Record a tune" (`src/ui/editor.js`)
edits an already-transcribed song and carries no record controls of its own. Like the rest of this
app's pitch tracking, it is monophonic by default: a chord or a second voice reads as whichever
single pitch the detector locks onto, not as separate notes — so this writes down one melody line
at a time, from a file the same as from the mic — unless "Recording file has more than one note at a time" is
checked, in which case a multipitch detector (`src/audio/analysis/multipitch.js`) splits the file
into a melody/bass/inner part per voice it hears, each shown as its own labelled lane once opened
for editing.
A recording (mic or file) in which no clear notes are heard is refused with a plain message, never saved as an empty Draft (`refuseNoNotes` in `src/ui/songs/record-door.js`, one rule for both doors).

An imported recording follows the tempo it was actually played at: the clip's beat track becomes the
song's `tempoMap` (`tempoMapFromBeats`, `src/audio/analysis/tempo-map.js`) and the notes are
quantized against that map, so a tune that speeds up or slows down stays on its beats instead of
drifting off one flat tempo. `estimateSwing` reads the offbeat eighths against those beats and the
ratio is saved on the song as `swing` (1 = straight, 2 = triplet swing; it survives save, load and
backup). The result shows one plain line, "swung" (ratio 1.4 or more) or "straight". A clip with no
steady pulse gets neither: it keeps the single estimated tempo and no `swing` field.

Both frame sources (`framesFromPCM` and `record.js`'s `sampleFrame`) only ever emit a frame for a
window the tracker actually heard clearly — a rest is simply the absence of a frame, never a fake
one. `eventsToNotes` (`src/song/transcribe.js`) reads that gap directly: a note ends at its own
last frame's release, and a silence wider than a brief detector dropout (80ms) always ends a note
there, even when the next note picks the same pitch back up — the next attack is evidence of a new
note, never evidence that the previous one kept sounding until then.

## Learn this

The separate "Learn this" panel has been retired — Songs' own "Add a song" button (see "Songs"
below) is now the one place to turn a recording or a music file into a song. It offers the same
record-or-open-file route the old panel did, without ever leaving Songs. The record door (the
"Record" button, four-beat count-in, live level meter and capture) lives in
`src/ui/songs/record-door.js`, and the shared result screen (title, plain-language warnings,
confidence-coloured note strip, "Play it on…" cards, and the "Practise this" gate that stays
disabled until any unresolved check items are fixed) lives in `src/ui/songs/review.js`.

## Capture a melody

The "Capture a melody" tool (`TOOLS.capture` in `src/app.js`) is the fast, no-file path from a sound
to something practisable: press Listen (one press: it asks for the microphone itself when none is connected, and says why if the browser blocks it; `tests/characterization/capture-tool-feedback.test.mjs`), and play, sing, hum or whistle a tune, or hold the
microphone up to a recording of one instrument playing one note at a time. Like the rest of this
app's pitch tracking it is monophonic and hears one note at a time — it cannot pull a separate part
out of a full band recording. Once notes are captured, two buttons turn them into practice: "Make
it a lesson" (`captureToSong`, `src/song/capture.js`) keeps the full timing of what you played,
quantized onto a tempo grid, and saves it as a draft song in the library (`src/song/library.js`) —
opening straight into the Songs panel with the phrase-by-phrase lesson a whole imported tune gets
(`buildLessonPlan`, `src/song/lesson.js`). "Drill the notes" (`capDrill`) is the older, simpler
path: it keeps only the pitch of each note heard, in order, dropping how long each note was held
and how far apart they came, and loads that note list (capped at 300 notes) as the "Practise my
captured melody" custom drill on whichever instrument you pick, four notes at a time, the same
repeat-until-clean chunking a built-in curriculum level uses. Starting that drill keeps its own coach
line (not the level plan, since a captured-melody drill is a warm-up that does not count).

Listen needs a connected microphone: without one it does not start, and says to connect first. The
"N notes" count updates while you play. Every message here ("Nothing captured yet.", a failed save)
shows in the feedback card, which the Capture tool keeps visible. Pressing "Make it a lesson" again
on the same capture re-opens the song it already saved instead of adding another copy.

## Songs

The Songs panel's own "Add a song" button, right at the top, has a short **Play a real song** line
under it: a real song comes in as its tab or sheet music file, and it names the files that import
(Guitar Pro .gp and .gp5, MusicXML .musicxml and .mxl, MIDI .mid, ABC .abc; .gp3, .gp4 and .gpx
are not read). The button opens one section: first **Choose a file** (the app's own button around
the file input, `fileButton` in `src/ui/dom.js`) for a score, a recording, a teacher's challenge or
a band pack, with one plain line naming those kinds (`ADD_ACCEPT`, `src/ui/songs/add-source.js`)
and "Recording file has more than one note at a time" (it changes only how a recording file is
written down); then "Sing, hum or play into the mic" (the
count-in, level meter, shown only while listening, and capture in `src/ui/songs/record-door.js`). A recording or a score lands on the same review screen "Learn this"
shows (`src/ui/songs/review.js`) without leaving Songs: "Practise this" opens the lesson (a
multi-part song shows its part choice first), "Edit notes" (was "Fix it up") opens "Record a tune"
with the song loaded — recording and file import happen only in Add a song; "Record a tune" only
edits — and "Play along with this recording" appears whenever a decoded audio buffer
exists. The review also lets you hear what was recorded next to what it turned into: **Play
original** plays the actual decoded recording back (only where one exists — a file, or now a mic
take too, since the mic door captures raw PCM alongside its usual pitch frames), and **Play
notes** always plays the transcription itself through the app's own instrument sound, so you can
tell a real mistake from the transcriber mishearing you. Underneath the confidence strip, a plain
list names each note the transcription itself was not sure about — "Note 4 (about 1.2 s in) — not
sure" — never colour alone; a song with no unsure notes says so in one line instead of showing
nothing. A song saved this way is a **Draft** until its check items are resolved — every song row
shows its status ("Draft — N notes to check", or "Checked") next to its title, and since Songs
cannot keep the original recording (only its notes), a Draft or Checked row from a recording also
says so plainly (a score file never had a recording, so its row does not say this, whether it is a Draft or Checked, and its open items read "things to check" with the importer's warnings, including a Guitar Pro track's merged voices, put in plain words). Stopping never leaves a half-finished song behind: a "Cancel" button shows while
a picked audio file is being decoded and transcribed ("Stopped. Nothing was saved."), and leaving
Songs outright mid-recording or mid-analysis stops the mic/meter and discards whatever was in
flight the same way, saying so plainly on the next visit ("Your last recording was stopped before
it finished. Nothing was saved.", shown once). Ear training, How to play it, Music theory and a Metronome (a steady click with a 30-240 tempo, 2, 3, 4 or 6 beats per bar and one Start/Stop button; the first beat of each bar sounds higher, and your tempo is remembered) get
their own plain home the same way: a "Tools" group inside the instrument sheet, alongside
Tuner/Capture a melody/Interval drill/Rhythm, open with no extra click once the sheet is open.

The first time you pick an instrument, before any practice is logged, the side rail asks "Can I hear
you? Play any note." The first clean note it hears from the microphone or a MIDI keyboard is named
("Heard A4"), so you know your input works before a drill judges anything. A microphone that delivers
only silence, or sound too quiet to judge, gets the same plain explanation the drills give.
**Connect my instrument** opens the mic or MIDI connection. **Just look around** is for trying the
app with no instrument: drills still run, a banner says nothing is scored, and nothing goes into your
history or progress until you press **Score my playing**. Drums, ear training and the tools never
show this card.

Before the first session on a string instrument, the side rail offers **Tune first** (about 30
seconds): it opens the Tuner on that instrument's own strings. **Skip** puts the offer away; either
answer is remembered on this device (`bandcoach.v1.tuneAsked`), and an instrument already practised
never gets it. Keyboard, voice, winds and drums have nothing to tune, so they never see it.

Strings also drift during a session. While you drill a string instrument, each note judged on the
right pitch class keeps how far it sat off its semitone; once the median of the last eight is more
than 20 cents off, the side rail says so ("Your notes sound about 25 cents flat. Tune?"). **Tune**
opens the Tuner on that instrument's strings; **Not now** puts it away for the rest of the session.
One sour note never triggers it, only a steady lean the same way.

Song practice works hands-free. With nothing focused, **Space** presses the step's **Your turn** /
**Stop and check** (or **Practice again** at the end) and **Enter** presses its **Next**; a focused
button keeps its own Space and Enter. A sustain pedal on a connected MIDI keyboard (CC64) does the
same with your foot: each press presses whichever of those buttons the step shows. While a keyboard
part is recording, the pedal is left alone, because there it is your sustain; stop that try with
Space or the button.

**My speed** (the slider under an open song's controls) plays the song at 50–100 % of its written
tempo, in 5 % steps, and is kept per song. The backing, the count-in and the judging all follow it.
A clean Check of the whole piece saves that speed as the song's best: the end screen says "Clean at
70% speed." (or "… (up from 60%)" when it beats the last best), and the song list shows "Clean at
70%" next to the song. Learn-mode tries never set it.

After a judged try, **Hear your try** plays back what the app heard, then the target phrase. No
sound is recorded: the try is rebuilt from the notes it caught, each at the moment you played it,
so a wrong or late note is heard wrong or late (a pitchless clap or tap plays as a click). Starting
another try, or moving past a Listen step, clears it.

Opening any song shows **Edit notes**, **Play along** and **Add backing track** directly above
its lesson, and **Export**, **Share**, **Save a copy**, **Print** and **Download sheet (SVG)** in a
row directly below it (one tap each, so on a phone the lesson starts near the top; the phone's fixed
Play it / Your turn / Next bar keeps its room at the very end of the page, so scrolled to the bottom
it covers none of them and leaves no blank band in the lesson,
`tests/characterization/songs-transport-fixed.test.mjs`) — a starter tune's Edit
notes saves a copy first (starter tunes are never edited in place) and opens that. Export reveals
the MIDI/MusicXML/ABC download buttons only once pressed (they no longer sit on every song row),
Share downloads a `.bandpack` of that one song alone, and Print sends just that song's notation to
plain paper, black on white, with nothing else on the page. A teacher challenge's title field,
"Export as a challenge", "Share with your band" and any read-only band-pack part assignments live
under their own **Assignments** heading, inside a closed **For teachers** disclosure below the song
list (it opens by itself when a challenge is loaded), separate from a single open song's own actions. Importing a challenge re-opens the library if a lesson had folded it and scrolls that list into view, and a failed import's message is
drawn in the error colour, not the success green.

Reopening a song, in Learn or Rehearse, carries on from the step you left off on, at the same
practice speed, with a plain "Picking up where you left off." line — a **"Carry on:
&lt;title&gt;"** button above the list offers the most recent one whenever no lesson is on screen.
A place saved before lesson modes existed still carries on, in Learn, the same way. Check always
starts at step 1 and never changes what was saved. Editing the song's notes, choosing another part
or instrument, changing capo, tuning or harmonica key, or a tempo change starts the lesson fresh at
the first step instead, with no message, since any of those makes it a different lesson to learn.
"Practise again" starts at the beginning, in the same mode, whatever was saved — for a lesson
opened from keyboard practice, it still ends with "Back to practice".

A song lesson has three modes on one control, chosen per lesson (not saved — every new open starts
in Learn). **Learn** shows everything: the notation, the fingering line, the step's own hint, and a
"Play it" button that plays the phrase first. **Rehearse** shows the same views and hint but hides
"Play it" — Learn and Rehearse share one saved place, so switching between them mid-lesson keeps
your spot. **Check** hides the notation, the fingering line, the hint and "Play it" outright — the
no-help attempt — and always starts at step 1 without touching the saved place. Tries in Learn and
Rehearse are kept as practice with help; only a Check try can count as done on your own. After a
passed Check try, and again once the whole piece is done, a line says whether that try actually
counted as a check or was practice only; on keyboard, only a real MIDI keyboard counts. One line
under the three modes says what the chosen one does.

Every step shows "Step N of M" above its title (a demo or a fix-one-thing step shows the number of
the step it belongs to), with a **Play it through** button beside it on every step but the last:
it jumps to the lesson's own last step, the whole piece with the picture, judged by the same rule
as when the steps lead you there (`tests/characterization/songs-lesson-steps.test.mjs`).

On keyboard, a song whose notes name both hands (the two "both hands" starters, which only keyboards
list since their left-hand part is a keyboard part, or an imported
score with hand marks) also shows a Hands control under the lesson modes — **Both hands**,
**Right hand** or **Left hand** — plus a line naming each hand's starting note. With Right hand or
Left hand chosen, only that hand's notes are judged; in Learn and Rehearse the app plays the other
hand along with your try, and those notes are never counted as yours. A step where your chosen
hand rests is not judged at all — press Next to move on. The practice log records which hand was
checked on each row. A one-hand lesson carries on from its own saved place, and switching hands
replaces that saved place rather than starting a second one. A melody-only song shows no Hands
control.

In Learn and Rehearse, on an instrument the Play view does not draw (bowed strings, wind, brass,
voice, harmonica, mallets), a **"How to play this"** button under the current step expands the same
"How to play it" diagram and description shown elsewhere in the app, for the lesson's instrument
and the step's first note, using the saved capo, tuning, left-handed setting and harmonica key.
The drum kit, the guitar family and the keyboard have no such button: the Play view's picture
(below) replaced it.
It shows the "Not yet checked by a player" line for an instrument no musician has reviewed yet.
The instrument cards and the "How this one works" line do not carry that label (a learner choosing an
instrument cannot act on it).
Escape, or pressing the button again, collapses it and returns focus to the button. It is hidden
in Check, the no-help attempt, same as the notation and fingering line it sits beside, and it
only appears for an instrument the "How to play it" panel can draw — so it does not appear for
the wind-and-brass picker. For the keyboard it draws the same two rows as the
practice keyboard; for mallet percussion it is not shown under the exercise (the canvas already is the bars) but
the How panel and the Songs view draw the bars.

Opening the editor screen (via a song's own **Edit notes**) shows its own row: **Edit
notes**, **Play along**, **Export**, **Share**, **Save a copy** — Edit notes opens *any* song,
starter tunes included, straight in "Record a tune": saving a starter's edits makes "My copy of
&lt;title&gt;" in your own songs, never touching the shipped starter itself. Leaving the editor —
for Settings, the instrument sheet or Songs — and coming back through **Edit notes** on the same song keeps whatever was unsaved (a different song starts fresh); a plain
status line reads "Not saved yet" until you press Save, then "Saved". Once something is saved,
**Practise this** and **Back to songs** appear, and the song's own status in Songs updates right
away (**Checked** once no check items are left). Edit notes and Play along count as Songs in the
nav bar — the Songs button stays lit the whole time either is open, pressing it returns to the
song list, and Play along has its own **Back to songs** button alongside Edit notes'.

The Songs panel (`src/ui/songs.js`) turns a whole tune — built in, or imported from a `.mid`,
`.midi`, `.abc`, `.xml`, `.musicxml`, compressed `.mxl`, Guitar Pro `.gp`, Guitar Pro 5 `.gp5`, or a
recording (`.wav`, `.mp3`, `.ogg`, `.m4a`, `.flac`, `.webm`) — into a
step-by-step practice lesson (`src/song/lesson.js`). An older Guitar Pro file (`.gp3`, `.gp4`,
`.gpx`) is refused with a message to export it as `.gp5`, `.gp` or MusicXML. In an ABC file, a note-length `L:` change partway through a tune (on its own line or as `[L:1/4]`) applies from that point on; a mid-tune `M:` or `Q:` is still ignored, with a warning. A MIDI file's tempo, time signature and key changes are kept, up to 2000 tempo changes; past that it plays at its first tempo, with a warning. The panel tracks each learner's own pass/fail record
and credits every correctly played note toward the same mastery store a built-in drill uses —
credit always lands on whichever instrument the song is actually being played on, even if a
different instrument is showing on the main screen, and a finished lesson leaves its own row in
the practice log (`source: "song"`) alongside built-in drill sessions. Opening (or resuming) a
song puts that lesson — its title, current step, notation and "Play it" — in front of the whole
song library rather than below it: the library, Assignments and the "Play it on…" instrument row
all collapse into one `<details>` the moment a song opens, so a lesson opened on a phone shows
up in the first screen instead of several screens down, with focus moving to the song's own
heading; the library stays one click (its `<summary>`) away, still showing the song just opened.
A MusicXML (`.xml`, `.musicxml`, `.mxl`) piano part written on two staves imports with each note
marked for a hand (staff 1 right, staff 2 left; see "Piano hands together"), so it counts as a
two-handed part; MIDI, ABC and Guitar Pro imports carry no hand data and stay one-handed
(`node --test tests/unit/import-musicxml-hands.test.mjs`).
With the keyboard picked, importing a single song file also says, in one line, what changes to fit
the keyboard — how many notes are too low or too high and will be skipped, or that the part moved
by an octave — using `fidelityReport` (`src/song/eval/fidelity.js`); a file that fits as written
shows no such line (`node --test tests/characterization/songs-import-fidelity.test.mjs`).
A
teacher can also hand a student a whole set of songs at once as a **challenge**: a plain `.json`
file (`src/song/challenge.js`, schema `challenge/1`) holding a title, an optional note, and a list
of songs. Picking one through the same file input adds every song to the library and shows it as
its own list — "N of M songs passed" — with each song's own pass state remembered across
sessions; a song counts as passed once its practice lesson has been played through to the end.
"Export as a challenge" turns a learner's own saved library into a downloadable `.json` a teacher
can pass along to another student, entirely by file exchange — no account, no server, no network
call involved. Between the step title and "Play it", each step also shows its own bars on a real staff
(`src/ui/songs/step-view.js`), on the instrument's own clef and in its own written pitch and key —
a keyboard reads a grand staff, a B flat clarinet reads its part a tone higher than it sounds, with
a plain-language text alternative on the canvas for a screen reader. Each phrase
step also shows a plain-word Easy/Medium/Hard difficulty (`src/song/phrase-difficulty.js`), and
after a judged try the panel states the verdict ("Missed the D4", "Nice. 7 of 7 notes.") where it is on screen: on the top line of the marks row, right above the try's marks and Your turn (under the lesson's controls on a step with no marks row, such as Check), and draws a small bar-by-bar strip (`src/song/bar-heat.js`) naming which
bars went well and which need another pass, plus a plain-word list (`src/ui/songs/assessed.js`)
saying what each dimension — notes, timing, holding notes, in tune — showed, or, for one this step
never grades (a clapped rhythm's pitch, a keyboard's fixed pitch and length, a fretted note's pitch,
which the fret sets), Not assessed and why. A drum step lists only what applies to drums: **Hits**
(whether each written hit was played, with how many the marks show missed: "Hits: Miss (1 not
played)"), Timing and Which drum (for the hits there were; "Close enough" when the step passed with
a hit on the wrong drum), never Notes, Holding notes or In tune, so two lines never answer one
question differently (`tests/unit/songs-assessed.test.mjs`). A step that passed on its average
timing while some marks read Early or Late says "Timing: Close enough", not "Right". On a step that
is not timed ("in order, any speed") and on a beat Wait for me held, a right note or drum is marked
"Right" rather than "On time", since timing is not judged there.
The strip's "Work on bar N next" line carries a "Loop bar N" button: it repeats that one bar from 60% speed and speeds up after each clean try through the Riff Repeater ladder below, and "Back to the lesson" returns (`tests/characterization/songs-loop-backing.test.mjs`).
A drum part practises the same way, on its own kit staff instead of a pitched one, "Play it"
sounding real drum hits, and hits heard from an e-kit's MIDI or a real kit through the microphone
both counted, except that once a real MIDI hit lands the microphone stops counting (it would only hear the pads
again), through retries and later steps, until the e-kit is unplugged (`tests/characterization/songs-kit-mic-after-midi.test.mjs`). Before that first hit, while a port the app knows is a drum kit is connected (its pads were learned with Hit each pad, or it has sent a note on MIDI channel 10), a sound the microphone hears but cannot name is not counted, so room noise is not an extra hit; a MIDI keyboard beside an acoustic kit is not a kit, and there the microphone stays the kit, on screen too (`tests/characterization/songs-kit-mic-unnamed.test.mjs`); a fifth "Which drum" line reads Not assessed when the mic heard a hit but could not
again), through retries and later steps, until the e-kit is unplugged (`tests/characterization/songs-kit-mic-after-midi.test.mjs`); the "Which drum" line reads Not assessed when the mic heard a hit but could not
tell which drum (a tom, crash or ride) from another. Drums struck together (bass drum and hi-hat
on one beat) are each checked against the hit that named them. Before any timing is asked for, each phrase of a drum part has its own
untimed step, "Play the drums in order, any speed" (`kind: 'drum-order'`, right after Listen and before
"Clap the rhythm"): the right drums in the right order, at any speed, with no timing score or tempo to hold (the usual four-click count-in is only a moment to get ready) and no
speed control. A wrong drum, a wrong order, a missing hit or an extra hit sends you back to try again with a plain
message, up to 3 tries in a row, then on to "Clap the rhythm" (a mic can misname a drum or hear one hit twice, and this step has no skip button); drums written at the same moment (bass drum and hi-hat together) are accepted in either order, and a
mic hit it cannot name (toms, crash, ride) is never held against you. A drum lesson saved before this step
existed resumes on the same musical step (its saves are tagged `#drum-order` on the key's tempo field;
an untagged save is upgraded by `upgradeLegacyDrumEntry` in `src/song/lesson.js`, never moved backward)
(`tests/unit/drum-order.test.mjs`, `tests/characterization/songs-drum-order.test.mjs`). On the drum kit, Songs lists eight
practice grooves in place of the starter tunes (`src/song/starter/grooves.js`: rock, half-time,
waltz, four on the floor, ride, 6/8, sixteenths, and a rock beat with a fill), each four bars or
more and taught the same way; a groove has no Edit notes (`tests/characterization/songs-drum-grooves.test.mjs`).
Six folk tunes (Soldier's Joy, The Irish Washerwoman, Red River Valley, Old Joe Clark, Yankee Doodle, Oh! Susanna) sit
beside the beginner tunes, each in the key it is usually played in (`src/song/starter/folk.js`). Songs lists the songs
that fit the chosen instrument first, and a band instrument (a trumpet, clarinet or saxophone, say) is offered concert B♭ and E♭
versions of each tune; the songs with notes that instrument cannot play come after, marked "Some notes won't fit"
(`startersFor` in `src/song/starter/index.js`, `tests/characterization/songs-starters-per-instrument.test.mjs`).
A band can also share a whole set list at once as a
**band pack**: a `.bandpack` file (`src/song/band-pack.js`, a small zip of song files plus a
manifest) holding several songs and, optionally, who in the band plays which part of each.
Picking one through the same file input adds every song to the library and shows any part
assignments read-only, one line per song ("Song title: Alex plays Melody, Sam plays Bass"). "Share
with your band" bundles a learner's own saved library into a downloadable `.bandpack` with no
assignments, the same file-exchange pattern as a challenge — no account, no server, no network
call. If the browser's song storage cannot be read, both buttons say so (with the browser's reason) instead of claiming the library is empty, and opening the song list says the same above the built-in songs it can still show. A challenge over 5 MB or a band pack over 20 MB is refused at export with a plain reason, because
no copy of the app could open it again. A band pack that unpacks past 20 MB is refused when opened, so a small crafted file can't freeze the tab. A band pack, `.mxl` or `.gp` file whose contents don't match the checksum the zip stores for them is refused as damaged, even when the changed part would still read as valid data. A MIDI file's drum track (channel 10) imports as a drum-kit part; the trainer reads it on
the percussion staff; Review's "Play notes" sounds it as drums and "Practise this" opens it on the drum kit. A part with no
playable note on the chosen instrument says so instead of passing. Bars where the part is silent are
not lesson steps: the lesson goes straight to the next bars with notes. Each phrase's tempo-ladder rungs run their own "Riff Repeater" loop
(`src/ui/songs/loop-backing.js`, wiring `src/audio/stretch/loop.js`'s difficulty ladder into the
lesson): a missed attempt steps the synthesized backing's speed down, a fully clean attempt steps
it back up, and the panel always shows the current rate in plain words ("Playing at 90% speed",
"Full speed"). Songs also subtract the stored "Calibrate timing" offset from your played notes before judging, and a timed step shows "Timing adjusted by N ms for your setup." only when one is stored (`tests/characterization/songs-latency.test.mjs`). Only the synthesized backing is slowed this way — no starter or imported song
carries an original recording to time-stretch, so `src/audio/stretch/wsola.js` stays wired only
into the Play Along panel below. On a sustaining instrument (bowed, wind, free-reed or voice —
anything without a natural decay) a practice step also checks that each note was actually held
and played in tune, not just hit; a try that misses on holding or tuning alone is told so in plain
words, and it names the actual direction — held too short says "Hold each note a little longer.",
held too long (running into the next note) says "Let each note go a little sooner — it's running
into the next one.", a mix of both says "Match each note's length — some ran short, some ran
long."; being out of tune says "A little sharp — aim for the middle of the note." (or "flat") —
instead of the generic retry prompt. Every judged step also refuses a wrong extra note struck
alongside or before the right one — a chord step's window, and a one-note step's wrong note
played ahead of the right one, both count the same way (`maxExtras` on every judged step's
passRule, `src/song/lesson.js`): hitting every expected note is not enough to pass if the learner
also struck a note that was not asked for. A same-pitch repeat of the expected note (a key bounce
or re-strike) is still absorbed, not counted as an extra. A one-note step's wrong note is only
counted this way from an exact input (MIDI) — a mic-heard blip ahead of the right note is exempt,
since mic pitch is already treated as approximate everywhere else and a pitch tracker often reads
a short wrong pitch or an octave jump right at a note's attack.
A failed try always names the first concrete thing to fix — the missed note, the late note, the
hold/tune reason above, or the extra note — instead of a generic retry prompt
(`firstCorrection()` in `src/ui/songs/practice.js`).
Each step is played back, captured and judged on one
clock that starts at the phrase's first bar line (`originTick` on every lesson step,
`phraseSec` in `src/ui/songs/practice.js`), so a pickup rest is kept; the "Clap the rhythm"
step judges only *when* you played — any pitch, or a clap, counts — and a clap or wrong pitch
never counts as evidence of the right note toward mastery. The tempo-ladder's Riff Repeater
(above) only speeds up on an attempt that actually PASSES the step's own passRule — hitting every
note while still failing on timing, hold/tune or an extra note does not read as "clean" and does
not raise the backing's speed. Every "Your turn" opens with a four-beat count-in at the step's own
tempo, played through the same clicks the Record door's own count-in uses (`src/ui/learn/count-in.js`),
so listening only starts once the count-in ends and a learner's reaction time to the click no longer
reads as a late first note. The count and the notes coming up show in the beat guide (see Beat cues). On
a MIDI keyboard, each note's length is tracked too — closed off by that note's own next press, or
by the end of the try — so the hold/tune checks above work for a MIDI player the same way they
already do for the mic. Importing a challenge, a band pack or a single song captures the id the
library actually assigned each song (never assumed from the file), so a title that collides with
one already saved is still the song a challenge's progress or a band pack's part assignment
points at, not a stale id nobody kept. A step that fails on the SAME thing twice in a row (the
same missed note, late note, or hold/tune reason `firstCorrection()`'s own check already names)
becomes a short repair on just the single worst note (`repairFor()` in `src/core/teaching.js`),
instead of a third run at the whole phrase; passing that one note returns to the original step
where it left off. A repair try is logged as guided assistance, not independent evidence — it is
a redo of a note the step already failed on, not a fresh, unaided attempt.

A song you saved can be removed again: each of your own rows in the library has a "Remove" button
that asks "Remove ... for good?" first (Yes, remove it / Keep it); removing it also clears its
Draft/Checked label. The built-in starter tunes have no Remove button. A notation file with no
notes in it (an empty or header-only `.abc`) is refused with a plain message instead of being
saved, and a notation import is never labelled "Original recording not kept", since it never had
a recording.

The lesson follows the whole teaching loop (`src/core/teaching.js`: explain, demo, guided, check,
repair, transfer), moving between its phases with `nextPhase()`. In Learn mode, pressing Next on a
passage's Listen step opens a **Watch and listen** step: the app plays the passage slowly (55% of
its tempo, through the same playback as "Play it"), with "Play it slowly" to hear it again and Next
to carry on. Nothing is judged or logged in it, and Rehearse and Check skip it. Once a passage's
last check step passes, a **Next section** step hands the same skill on to the following section
(also unjudged; Next starts that section's own Listen step). When there is no next section, the
passage is instead queued for a **delayed review** (one per song and part, the latest passage passed) (`songs-review` in the saved data, so it travels
with save, load and the progress backup) and the lesson simply tells you so; the next time you open
that song in a later session, its first step reminds you to play that passage through once. Check
mode never queues a review, and neither does a step your chosen hand rests through.
You do not have to remember to open Songs: in a later session, today's plan line names the review
first ("Today: review Hot Cross Buns, bars 3-4, then ..."), and a **Review** button beside the
instrument options opens that song and part at the review, on the instrument it was queued for.

## Strum-along

Strum-along teaches a song by its chords, on a guitar-family instrument or a keyboard. Three ways in:
Songs' "Add a song" section has a "Type a chord chart" box (`G C G D` for one chord a bar, or bar
lines such as `| G | C D | % |`, where two chords split a bar evenly and `%` repeats the bar before;
an optional `3/4` and `100 bpm` before the first chord set the metre and tempo), and "Strum along to
this chart" saves it to your songs and opens its lesson straight away; two built-in chord charts,
"Red River Valley (chords)" and "Oh! Susanna (chords)", are listed on the guitar family and the
keyboard only (`src/song/starter/chord-charts.js`); and any other song that carries chord changes
offers "Strum the chords" beside its parts. A chart that cannot be read is refused in plain words
(which bar, which chord) and nothing is saved (`src/song/chord-chart.js`).

The lesson (`src/song/chord-lesson.js`) runs per four bars: the chord shapes in order at any speed,
then changing chords on the beat (one strum a bar, 75% speed), then the strum pattern at 55% (four
downs a bar in 4/4, one strum per beat), then a tempo ladder to full speed; then the whole song. Each
step shows every strum with its chord and a down arrow, the hand shape for each chord (low string to
high on a guitar, root in the bass, with no muted string in the middle of the shape; the chord's
notes on a keyboard), and, during a try, the chord coming next one beat before it comes
(`src/ui/songs/strum-view.js`).

A strum passes when the right chord rings AND a strum lands within 150 ms of the beat
(`src/song/strum.js`). Strum direction is not judged, and the screen says so: a microphone hears a
down-strum and an up-strum the same way. Extra strums between the written ones never fail a try. The
chord is read from the microphone's spectrum with thresholds of its own (weakest chord tone above
0.10, score above 0.60), measured on synthetic strummed chords: the held-chord trainer's numbers
(0.17, 0.5) rejected genuine strums and accepted a chord with a wrong note added, so they were left
for the trainer and strums got their own (`tests/unit/strum.test.mjs` keeps the table). A very
bass-heavy strum can leave the third under the floor; that has not been checked on a real guitar.
A keyboard played over MIDI or on the on-screen keys is judged from the keys pressed instead: the
keys pressed in the last 1.2 seconds make the chord, and a press more than 80 ms after the last one
counts as a new strum.

Proof: `node --test tests/unit/chord-chart.test.mjs tests/unit/strum.test.mjs tests/unit/chord-lesson.test.mjs tests/unit/strum-view.test.mjs tests/unit/starter-chord-charts.test.mjs tests/characterization/songs-strum-along.test.mjs`.
The browser test delivers synthetic chord sound through the debug hook; no real guitar, real
microphone or real keyboard has been tried with strum-along yet.

## Play along with a recording

The "Play Along" panel (`src/ui/playalong.js`) opens an audio file of a song, works out its
tempo, key and chords, and lets you loop any section slower — pitch unchanged — to learn your
part. "Record a take" does the same starting point a different way: press it, play or sing into
the mic, press it again to stop, and that take goes straight into the same analysis and loop —
a duet with yourself, with no file to save or open first. The capture never leaves the device and
mic permission is only asked for on that press; the pure chunk-accumulation logic (one bounded,
five-minute-capped `Float32Array` out of whatever small buffers the mic hands back) lives in
`src/audio/take-recorder.js`.

## Backing tracks

A song can carry a recording of itself: the full mix, or a copy with your part taken out (Moises
and similar tools make one). Open the song, press **Add backing track** in its row of actions, and
pick the file. A recording already open in Play Along can be kept the same way without picking it
again: **Use as a song's backing track** lists the songs Songs shows for your instrument plus your
own, and picking one opens that song's lesson with the track (a take recorded in Play Along is
kept as a WAV). Every check runs before anything is kept, by the same code either way
(`src/song/backing-attach.js`): an MP3, WAV, M4A, OGG or FLAC file, up to 60 MB and 12 minutes,
that decodes, whose beat can be found and that is long enough for the chart. The recording stays
in this browser on this device (its own IndexedDB database, `bandcoach-backings`, which **Erase all
my data** removes too); it is never inside the song, so the song and older copies of the app are
unchanged by it. A backup leaves the recordings out unless you tick **Include backing recordings
(larger file)** next to **Save a backup** (see "Backups").

The chart follows the recording, not a flat offset (`src/song/backing-align.js`): the recording's
beat track (`src/audio/analysis/analyse.js`) is matched beat for beat to the chart, the chart's
tempo becomes the recording's, and every step is played, counted in and judged on it. A band that
speeds up or slows down stays in time to the last bar. A beat tracker that locked to double or half
time is read at the right rate. The lesson screen says where bar 1 starts, names any bars where the
beat was hard to follow, and has **Move bar 1** buttons (±0.01 s, ±0.1 s), **Hear bar 1 with
clicks**, and a way to pin any bar to a time.

On each timed step the lesson plays that step's stretch of the recording under your part, slower at
the same pitch on a slow step (the app's own WSOLA stretcher, phrase by phrase). The recording
starts at a low level, fades in and goes through a limiter, so it never starts at a sudden full
volume. **Track volume**, **Play the part too** (the app's own sound on top, off by default),
**Click** and **Play without the track** sit on the lesson screen. Untimed steps (play the drums in
order, find the notes) never play it.

Two checks run before a try with a backing starts, and the try does not start until both pass:

- **Timing for this output.** Speakers and Bluetooth headphones have different delays, so
  **Set timing** (tap along with eight clicks) is asked for once per output device, and again
  when the device changes. Judging with a backing uses that device's figure.
- **The microphone does not hear the track.** For a microphone instrument (and an acoustic kit),
  **Check the microphone** listens to the room, then to the track playing at your volume. If the
  mic hears the track above what it would judge, the track would be scored as your playing, so the
  try is refused until you use headphones or turn it down. A MIDI keyboard or an e-kit over MIDI
  skips this check.

Drum charts come from a MIDI file (channel 10) or a Guitar Pro file: a GP5 drum track (track flag)
or a GP7/8 drumKit track imports as a drum part, each note played as its articulation's General
MIDI sound (`src/song/import-gp5.js`, `src/song/import-gp7.js`).

A draft drum chart from a recording of the drums alone (`src/song/drum-draft.js`): in the Windows
app, after **Mute a part** with only **Drums** ticked, **Draft a drum chart from the drums** saves a
Draft song and opens it on the review screen (see "Mute a part"). It finds each hit with the mic drum
classifier, places it on the original mix's beats (sixteenths), and marks every hit it is unsure
of: one between two grid places, a doubtful call, a hit outside the beat track, or a tom, crash or
ride, which the classifier cannot name and which is left out for you to add. The review screen
lists each unsure hit in the chart once ("Note N ... not sure"), with one check line saying how
many there are and one line per drum left out; until they are checked in the editor, **Practice
this** stays off, as for any draft with things to check. It names only kick, snare and closed
hi-hat; a closed hat played together with a kick or snare is added at the same place, from the
very high sound (10-20 kHz) it adds to the hit and how fast that dies away. On synthesized drums a
rock beat with the hat on every eighth, the hat 6 to 18 dB under the kick and snare, drafted every
hat with no false ones, and a kick or snare alone never got a hat; a faint hat on a snare (about
18 dB under it or quieter) can be missed or marked not sure. Other drums struck together (a snare
with a crash) are still one note. Tested on synthesized drums only
(`tests/unit/drum-draft.test.mjs`, `tests/unit/drum-classify.test.mjs`), not on a real separated
drum track: a real snare's wires or a kick's beater click may read as a hat.

What has been tested: the alignment against synthetic recordings run through the real beat tracker
(steady, and speeding up and slowing down; every bar within 20 ms), and the whole flow in headless
Chromium with a synthetic recording (`tests/characterization/songs-backing.test.mjs`,
`songs-backing-ui.test.mjs`). Not yet tested: a real band recording, a real kit or guitar played
along, and Bluetooth headphones. Those are the W8, K3 and G2 rows a release now has to record
(`docs/required-real-use-rows.json`, see "Releasing").

## Mute a part (Windows app)

In the Windows app, pressing **Add backing track** on an open song also shows **Mute a part**: pick a recording
under **Recording to mute**, tick the parts to leave out (**Drums**, **Bass line**, **Vocals**, and
**Other (guitar, keys and the rest)**; one to three of them), and press **Mute and keep as backing
track**. The app's own separator takes those parts out on this computer, with a progress bar and
**Cancel**; the rest becomes the song's backing track through the same checks as any backing (see
"Backing tracks"), so alignment, timing and the lesson work the same way. Nothing leaves the device.

Before it starts (`src/ui/songs/mute-part.js`, `src/core/mute-gates.js`): the file passes the
backing checks and decodes, is at most 12 minutes, there is room in this browser's storage for the
result (`navigator.storage.estimate()`, when the browser gives one), and the chart lines up with the
recording. The beat is found on the original mix, since a recording without its drums is harder to
follow. The recording goes to the separator as 44.1 kHz stereo; the kept track is a mono 16-bit WAV
(at 22.05 kHz only when 44.1 kHz would pass the 60 MB backing limit, which happens past about 11.9
minutes). Cancel, a refused check or a separator error keeps nothing. Muting the drums alone also
keeps the drums in memory (`lastMutedDrums()` and the `bandcoach:drums-muted` document event, both
`{ songId, sampleRate, left, right, beats, downbeats }`) and shows **Draft a drum chart from the
drums**: it drafts a chart from them on the original mix's beats, saves it as a Draft song and opens
the review screen with the hits it is unsure of listed (`draftFromDrums` in `src/ui/songs.js`).
Muting is behind its own switch (`FEATURES.muteParts`). The separator itself (Spleeter 4-stem models
run on the CPU in a separate process of the Windows app) is described in `store/README.md`.

The downloaded file and the phone copy show one line instead, saying muting works in the Windows app
(`docs/capabilities.md`, "Editions").

What has been tested: the flow in headless Chromium with a mock separator
(`tests/characterization/songs-mute-part.test.mjs`, J-A1 to J-A4, and `songs-mute-ui.test.mjs`)
and the checks with a fake one (`tests/unit/mute-part.test.mjs`). The real separator is checked in
CI on every Store package build: a 3-minute synthetic known-parts mix through the real models
(minus-drums at least 9 dB SDR, the parts adding back to the mix), and a 5-second separation in the
packaged app on Windows. Not yet tested: the real separator in the packaged
Windows app, and whether a muted track sounds right (`docs/hand-test.md`, "Hand check: muted part").

## Notation engine

`src/notation/` is a pure layout engine for standard notation and tab: given
notes and a key/clef/time signature, it returns plain drawing primitives
(noteheads, stems, ledger lines, accidentals, clefs, key/time signatures,
tab fret numbers) rather than drawing directly, so it can be unit-tested with
`node --test` and no browser. `draw-canvas.js` is a thin Canvas 2D renderer
for those primitives; `draw-svg.js` renders the same primitive list to a
standalone SVG string (same geometry, no DOM) -- an open song's "Download sheet
(SVG)" button saves every row of it as `<song title>.svg`, with the title and
instrument as its accessible name and description -- and
`src/styles.css` has a `@media print` block that hides app chrome and prints
the notation area black-on-white. `for-instrument.js` bridges an instrument record
and a target MIDI note into what the engine needs (clef, the written pitch —
guitar and bass print an octave above their sounding pitch, per each
record's `writtenOctaveUp` — and a tab position for fretted instruments).

`layoutMeasure()` normally places each note by a single cumulative walk (each
note's x follows straight on from the last), which only ever draws one voice.
A caller that already knows each note's own onset (beats from the bar start)
can pass it explicitly as `note.onset`, alongside `barBeats` (the bar's total
length) — that is what keeps a song's practice-step "step view"
(`src/ui/songs/step-view.js`) musically honest: two notes starting together
land at the same x and are drawn as a chord, a note held under a moving line
keeps its own onset rather than drifting with the notes above it, and a note
that began in an earlier bar is carried into this one as a continuation at
onset 0 (`note.tied`, drawn as a small tie arc) instead of being silently
dropped. Neither field is required — omitting both keeps the original
cumulative walk, so every other caller of `layoutMeasure()` is unaffected.
The step view's own tab row (`tabView()`) wraps a dense bar or a long phrase
into extra rows rather than letting fret numbers run past its fixed-width
canvas.

Keyboard, guitar, bass, ukulele and voice each have a per-instrument "Show"
preference (note names, staff, or both) that draws this staff as an overlay
alongside the existing display; it defaults to "Note names (today)", so
nothing changes unless a learner switches it. If "Show note names" is turned off in Settings, that
control says so ("Note names (off in Settings)", "Staff (names off in Settings)") instead of
claiming names are shown. The hands-together prompt uses the note names picked in Settings. A
Theme change takes effect at once (accent colour), no reload. Wind and brass keeps its own
preference (note names, staff, or both) that draws this staff alongside the existing display (the staff takes a band along the top of the canvas and the instrument -- fretboard, voice lanes or keys -- shrinks to fit below it, so the two never overlap; on the keyboard the canvas grows taller in Staff mode and the band is capped so every key stays at the 24 CSS px tap floor); it defaults to "Note names (today)", so
nothing changes unless a learner switches it. Wind and brass keeps its own
hand-drawn staff (task-row layout, live tuning gauge, hold timer) rather
than being swapped onto the engine, since the two are not equivalent.
## Instruments are data

Each instrument is a plain data record under `src/instruments/`, validated by
`validateInstrument` in `src/instruments/schema.js` (id, name, family, input,
pitch range, transposition, clefs, an octave-matching policy, an optional
string tuning, and an ordered curriculum). `src/instruments/index.js` exports
`INSTRUMENTS` and `byId`. Every record also carries a `provenance` field — null
until a musician has reviewed its curriculum, see "Beginner pathway status" below.

Opened from the Wind and brass module (a transposition group, not one instrument), the "How to play it" panel starts on a chart for the group chosen under "My instrument", never on Keyboard (`windChartIdsFor()` in `src/instruments/how-kind.js`): B flat opens on the trumpet, bass clef on the trombone, and so on. A group that covers several instruments (concert pitch: flute or oboe; B flat: trumpet or clarinet) shows one line asking the learner to choose theirs from the existing instrument list; baritone sax has no chart, so the panel says so and shows no diagram until another instrument is picked.

The "How to play it" panel (`src/ui/fingerings.js`) never leaves that gap
implicit: `src/instruments/review.js`'s `isReviewed()` treats a record's
provenance as reviewed only when `reviewedBy` and `reviewedAt` are both
filled in, and the panel shows a plain-language "Not yet checked by a
player" badge whenever it isn't — including the reference name when one is
on file. Since every record currently ships `provenance: null`, that badge is
visible for all 28 instruments today, not a rare edge case. Per-item reviews
(finer-grained than the whole-record provenance above, e.g. one curriculum
entry) live in `src/instruments/review-ledger.js`, keyed by the item's id
plus a hash of its own content, so editing an item makes its review go
stale on its own; that ledger is empty today. The panel's
routing is equally strict about what it draws: an instrument kind it has no
diagram for renders a truthful "guidance isn't ready here yet" state rather
than silently reusing another instrument family's renderer (`diagramKindFor`
in `src/ui/fingerings.js` — this is the fix for a defect where every keyed-
Boehm-system woodwind, see `src/instruments/how/keyed-woodwind.js` below,
rendered the voice family's "Sing this pitch" help instead of its own chart).

To add an instrument: create `src/instruments/<id>.js` exporting a default
object matching the schema, import it in `index.js`, and add it to the
`INSTRUMENTS` array. Set `status: 'planned'` and `curriculum: []` if its
lesson content isn't written yet; use `status: 'ready'` with a non-empty
`curriculum` once it is. Run `npm test` — `tests/unit/instruments.test.mjs`
checks every record against the schema.

The trainer table is built by `buildMods()` in `src/instruments/mods.js` and
used by `src/app.js` as `MODS` (`MODS.harp` is added in `src/app.js`). Its
entries read tuning, name
and mic range for each `'ready'` fretted instrument straight off its
`src/instruments/` record (`instrumentById`, `rangeForInstrument()`) rather
than restating them; `MODS`'s built-in keyboard/voice/wind/harp/ear/rhy
trainers are not backed by an `src/instruments/` record and are unaffected.

A `MODS` entry that is really a variant of another one — the same
instrument, just a different build (5-string bass, low-G or baritone
ukulele) — groups under its parent in the picker instead of showing as its
own top-level button, by giving that entry a `parent: '<mod id>'` field
naming the parent's own `MODS` id. `variantParentsFrom()` in `src/app.js`
collects every such field automatically, so joining an existing family is
one field on the new instrument's own entry, not a second hand-edit to a
shared list; a `parent` naming a mod id that doesn't exist, or naming
itself, is ignored and the instrument stays top-level. Each variant keeps
its own progress (`DB.mods[id]`) — the grouping is purely visual.

Ready fretted instruments as of this writing: guitar (`gtr`), bass (`bass`),
ukulele (`uke`), mandolin, 5-string banjo, 5-string bass, low-G ukulele and
baritone ukulele. The pitch detector's analysis frame size (how many samples
`yin()`, `src/audio/yin.js`, gets to autocorrelate against) is derived
per-instrument from each record's own `range.low` by
`frameSizeForInstrument()` (`src/audio/range.js`), not a single fixed size —
a low string whose fundamental period would not fit inside the default
2048-sample window (bass's open E, 5-string bass's open B0) gets a bigger
window (4096) instead of going undetected or misdetected. Only instruments
that need it pay the extra ~42ms of analysis latency; everything else stays
at 2048. See `src/audio/pitch-worklet.js` for how the AudioWorklet pipeline
resizes on an instrument switch.

Ready bowed instruments as of this writing: violin, viola, cello and double
bass. They are fretless, so their trainer entries (`MODS.violin`, etc.) carry
a `fretless: true` flag and `input: 'sustain'` (a note is held and matched by
pitch, the same judging voice and wind already use, not plucked). `drawFret()`
checks that flag to draw a plain fingerboard with a nut but no fret wires,
and an `info`/`validId` override rewrites the string+fret item labels those
six fretted instruments already use (`stringLevels()`, with a `posWord`
argument of `'position'` instead of `'fret'`) so a learner is never told to
find a "fret" that is not there — the hint and the "time's up" text say the
same thing. Each record's curriculum stops at exactly first position (5
semitones above each open string): the instrument's own beginner
`range.high` is built from its highest open string plus 5, so no item ever
asks for a note outside the range the mic is tuned to listen for.

A processor that throws inside its own constructor fails silently from the app's point of view:
`addModule()` still resolves and `new AudioWorkletNode(...)` still succeeds, so `src/app.js` would
otherwise hold a worklet that looks connected but never posts a single frame — and because it looks
connected, the main-thread fallback (`listen()`, the same `setInterval` path used when
`AudioWorklet` is unavailable at all) would never take over. A liveness watchdog in `src/app.js`
guards against exactly this: if 0.5 seconds pass with no message from a worklet the app believes is
live, it is disconnected and discarded, `listen()` picks up on its next tick, and the event is
recorded through `recordError()` (visible via the debug hook's `errors()`) rather than silently
dropped.

## Beginner pathway status

One row per instrument module in `src/instruments/*.js` (every record with a `status` field),
generated from the same source the app reads: `status`, whether it has a non-empty `curriculum`,
which `src/instruments/how/*.js` chart (if any) `howKindFor()` (`src/instruments/how-kind.js`)/`computeHow()`
(`src/ui/fingerings/how.js`) picks for it, and whether that chart is a typed lookup table a
musician has not yet checked (`src/instruments/how/keyed-woodwind.js` and
`src/instruments/how/recorder-whistle.js`'s own "NEEDS A MUSICIAN'S CHECK" headers) or a formula
computed at runtime (fretboard, fingerboard, brass, harmonica, keyboard, mallet bars — no per-note table to get wrong).
"None" means the instrument has no fingering/how panel at all (voice, the generic
wind-and-brass picker): a learner still gets a curriculum and mic-matched
pitch detection, just no diagram.

| Instrument | Status | Curriculum | Fingering/how chart | Chart reviewed | Content reviewed |
| --- | --- | --- | --- | --- | --- |
| Keyboard | ready | yes | keyboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Guitar | ready | yes | fretboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Bass | ready | yes | fretboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Ukulele | ready | yes | fretboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Voice | ready | yes | none (sing the pitch) | n/a | provisional (no reviewer yet) |
| Wind and brass (choose your instrument) | ready | yes | none | n/a | provisional (no reviewer yet) |
| Harmonica | ready | yes | harmonica (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Violin | ready | yes | fingerboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Viola | ready | yes | fingerboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Cello | ready | yes | fingerboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Double bass | ready | yes | fingerboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Mandolin | ready | yes | fretboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| 5-string banjo | ready | yes | fretboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Baritone ukulele | ready | yes | fretboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Low-G ukulele | ready | yes | fretboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| 5-string bass | ready | yes | fretboard (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Trumpet (B flat) | ready | yes | brass valves (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Clarinet (B flat) | ready | yes | keyed-woodwind chart | no -- unchecked | provisional (no reviewer yet) |
| Alto sax (E flat) | ready | yes | keyed-woodwind chart | no -- unchecked | provisional (no reviewer yet) |
| Tenor sax (B flat) | ready | yes | keyed-woodwind chart | no -- unchecked | provisional (no reviewer yet) |
| Flute | ready | yes | keyed-woodwind chart | no -- unchecked | provisional (no reviewer yet) |
| French horn (F) | ready | yes | brass valves (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Trombone | ready | yes | brass slide (computed) | yes (formula, not a typed table) | provisional (no reviewer yet) |
| Descant recorder | ready | yes | recorder chart | no -- unchecked | provisional (no reviewer yet) |
| Tin whistle (D) | ready | yes | whistle chart | no -- unchecked | provisional (no reviewer yet) |
| Oboe | ready | yes | keyed-woodwind chart | no -- unchecked | provisional (no reviewer yet) |
| Mallet percussion (bells) | ready | yes | computed | n/a | provisional (no reviewer yet) |
| Drum kit | ready | yes | drum kit (drawn) | no -- unchecked (drawn layout) | provisional (no reviewer yet) |

"Content reviewed" comes straight from each record's own `provenance` field
(`src/instruments/schema.js`). A `provenance` of `null` means the curriculum was written by the
app's authors from general knowledge of the instrument, not checked against a method book or
teaching standard by a working musician -- every row above is `null` today. A reviewer records
their pass by editing that instrument's record in `src/instruments/*.js`, setting `provenance` to
`{ reference: '<method book or standard name>', reviewedBy: '<name>', reviewedAt: 'YYYY-MM-DD' }`
(all three filled in together, never just one or two).

Per-item reviews (one curriculum level, one song hand-off, one pathway step -- see
`docs/review-workflow.md`) land a different way: a result file downloaded from a review packet is
applied with `npm run review-apply`, which writes an entry keyed by the item's id and content hash
into `src/instruments/review-ledger.js`, lands through a normal PR like any other source change, and
never touches a record's `provenance`. That means applying one of these never moves the "Content
reviewed" column in the table above -- it stays provisional until someone edits `provenance` by hand.

The table above answers "can I practise/assess this, and is its chart reviewed" per instrument, but
not what any of that means for readiness to ship. `docs/capabilities.md`'s capability and maturity
matrix (`src/instruments/capability.js`) answers that: it derives a `tier` for every record
mechanically from `status`, `input` and provenance, and it exists precisely because `status:
'ready'` above means the code path is wired up and runnable, never that a musician has validated it.

Once the keyboard trainer's own level has taught all the notes a starter song uses, a "Play a song
with these notes" button appears next to the Hands selector and hands the learner straight into
that song's lesson in the Songs panel, with a "Back to practice" button at the end to return; see
`src/instruments/kbd-songs.js`. Which songs get suggested, and at which level, comes from the same
`provenance`-less curriculum this whole section is about: the suggestion map is teaching content
the app's authors assembled, not something a musician has checked against a method book, so its
button shows "Not yet checked by a player" right beside it until a player's review of that exact
entry lands in the ledger, rather than implying otherwise.
button always shows "Not yet checked by a player" right beside it rather than implying otherwise.
Two starters, "Ode to Joy (theme), both hands" and "Twinkle, Twinkle, Little Star, both hands",
carry an explicit left-hand part (`src/song/starter/index.js`) and are never suggested before the
keyboard trainer's hands-together level (13, `KBD_HANDS_TOGETHER_LEVEL`) even though every
individual pitch they use is taught earlier -- playing both hands together is its own skill. Their
left-hand arrangement is teaching content made for Band Coach, same as any other hand-off
suggestion, and shows "Not yet checked by a player" beside it too.

The keyboard pathway itself -- connect a MIDI keyboard, work the trainer, open the suggested song,
check the whole piece, return a day later -- is proven end to end by four real browser journeys
(a first MIDI visit, a computer-keys-only attempt that never passes the check, a next-day recheck
that reads back as retained, and reaching Both hands together at level 13 through real "Skip ahead"
clicks and a real Hands-selector change): `docs/journeys.md`'s "Keyboard pathway close-out" section,
proof `node --test tests/characterization/kbd-journey-*.test.mjs` (one file per journey, so they run in parallel; the shared setup is `tests/characterization/kbd-journey-shared.mjs`). That
section also records a finding worth knowing before reading Progress's own numbers: the first time
a learner passes a song's Check mode, "Passed on your own" counts every judged step of that
walkthrough, not just the one whole-piece row the pathway itself is watching for.

Every microphone instrument a starter song fits (as written or transposed) has its own "Your first
week" button and panel: six steps (connect the microphone, the first trainer level, a song, a check
of the whole piece on the microphone with no help, a recheck a day later, then a different song),
built from the instrument's record by `src/instruments/first-week.js` and judged by the same
`pathwayState` on that instrument's own rows. Every step there is labelled "practice-grade (mic, not
yet checked by a player)": the microphone judges it, and no player has checked these steps yet.
Alto sax, oboe and drum kit have no path until a starter song fits them. Proof:
`node --test tests/unit/pathway-instruments.test.mjs tests/characterization/pathway-instruments-panel.test.mjs`.

## Capo, alternate tunings and a left-handed view

The "How to play it" panel's fretted-instrument diagrams (guitar, bass, ukulele, mandolin,
banjo) can show a capo, a named alternate tuning where one is defined, and a left-handed
view; bowed fretless instruments (violin, viola, cello, double bass) get the left-handed
view only, since they have no capo or fret-based tuning to switch. The controls
appear only for instrument kinds that make sense for them. Each instrument keeps its own setup:
picking a different instrument loads that instrument's remembered capo, tuning and handedness
(standard, no capo, right-handed until you change them), never the previous instrument's.

- Capo: a number input, counting frets from the capo, not the physical nut — a capo becomes the
  new "open string" position (`src/instruments/how/fretboard.js`'s own rule). A note that falls
  behind the capo cannot be shown; the description says so in plain words instead of just
  reporting the pitch as not found.
- Alternate tuning: only guitar (`gtr`) currently has named alternates defined (drop D, DADGAD,
  open G, open D, half-step down, in `fretboard.js`'s `TUNINGS`) — the picker only appears where
  `src/ui/fingerings/how.js`'s `alternateTuningsFor(instrument)` returns a real list, never
  guessed from string count (a 4-string ukulele tuning is not interchangeable with a 4-string
  bass tuning).
- Left-handed: the usual left-handed view, the diagram flipped left to right: the nut, the open
  string and the string names on the right, higher frets to the left. String order top to bottom
  is the same as right-handed (the highest string on top), and the names still read left to
  right. On a phone the diagram opens scrolled to the nut's end. The same rule
  (`flipX` in `src/core/strings.js`) flips Practice's fretboard, the Songs fretboard and the
  chord boxes, and a test checks all four face the same way
  (`tests/characterization/left-handed-agreement.test.mjs`). The underlying pitches, strings and
  frets never change.
- Practice's fretboard names each string at the nut at least 11 CSS px tall on a phone, either
  hand, clear of the open-string dot (`tests/characterization/fret-labels-phone.test.mjs`).
- Every word on Practice's display is at least 11 CSS px tall on a phone, inside the display and
  clear of other words, for every instrument and tool in the picker: not started, running, and with
  a heard note and the answer shown (`tests/characterization/canvas-text-floor-phone.test.mjs`).
  The one exception is the two digits of the time signature on the drum bar's staff, which are
  notation sized to the staff. With Show: Staff the display is taller, so the words under the staff
  keep that size and stay apart; on a guitar, bass or ukulele the staff's tab number still sits on
  top of the staff's own signs.

The choices are remembered per instrument across reloads. Every change is saved to
`api.store('fingerings')`, which `src/app.js`'s `store(id)` keeps in `DB.panels.fingerings` (not
`DB.prefs`), shaped `{ byInstrument: { [instrumentId]: { capo, tuning, leftHanded } } }`. When
read back, `src/ui/fingerings/setup.js`'s `readFingeringSetup` re-checks each field against what
that instrument allows today and replaces any field that fails with its default (capo 0,
standard tuning, right-handed): a capo outside 0-11, a tuning the instrument does not offer, or a
corrupt entry. The same saved setup is what Songs arranges a song for and what a drill's "How to
play this" peek draws (`instrumentSetup()` in the same file). The trainer's own
fretboard canvas (the practice view drawn in `src/app.js`, separate from this reference panel)
follows the same capo, tuning and left-handed choice: its string items count frets from the capo
and name the tuned strings (see "One cue list behind every Songs view").

## Show me: asking for help

Every drill's "Show me" button reveals the current item on request. Show me is help, not a test —
it never counts for or against you: the spaced-repetition record and your level are left exactly
as they were, and only the session's help counter moves (`src/app.js` `credit()` /
`src/core/grade-outcome.js`).

Beside the active note, a **"How to play this"** toggle offers the same "How to play it" diagram
and description Learn/Rehearse shows under a song step, drawn for the drill's own instrument and
current note. Opening it counts the same as Show me — help, not a test, no credit and no penalty,
and (like Show me) it logs the attempt with assistance "shown" once you play the note. Unlike the
main "How to play it" panel, opening this toggle never ends the running session or the current
task: it expands the diagram right where you are, instead of switching screens. It is hidden under
the same conditions Show me is (ear training, rhythm reading, drum kit), and for a note the panel
has no diagram for at all (the wind picker). It is also not shown on the
keyboard or mallet percussion, because the practice drawing already is the keys or bars.

## Piano hands together

The keyboard mod's level 13 is "hands together": the right hand and left hand each play one note
at the same time, in C-major five-finger position (RH thumb-on-C, fingers 1-2-3-4-5 on C-D-E-F-G;
LH little-finger-on-C an octave down, fingers 5-4-3-2-1 on the same letter names), moving in
parallel motion up the position — the standard first two-hand material in beginner method books.
The curriculum, fingering table and grading are pure logic in `src/core/hands-together.js`
(`node --test tests/unit/hands-together.test.mjs`), wired into the keyboard mod's `onNote()` (its hands-together branch is `onHandsTogetherNote()`) in
`src/app.js`.

A real MIDI keyboard delivers independent note-on events, so both notes are checked together and
graded exactly (`gradeHandsTogetherExact`); two hands on the computer keys count the same way —
the right hand's five-finger position lives on the upper letter row (`a w s e d f t g y h u j k`,
C4 up to C5) and the left hand's octave-down mirror lives on the bottom letter row (`z x c v b n
m`, C3 up to B3, naturals only), so one hand on each row reaches every note the curriculum asks
for (`src/core/pckeys.js`, `tests/unit/pckeys.test.mjs`).
A single detected pitch — as a monophonic microphone pitch detector would report — can confirm at
most one of the two notes and never both at once, so that grading is approximate
(`gradeHandsTogetherApprox`) and the on-screen feedback says so in plain words rather than claiming
both hands were heard. It is still graded for real by the spaced-repetition scheduler, but since
only one hand was actually confirmed it does not count toward level progress the way an exact pass
does.

A "Hands" selector on the keyboard options panel picks Both / Right only / Left only. At level 13,
Both stays locked until you have played the right hand alone and the left hand alone at least once
each — a lock note beside the selector says so, and until then the drill runs Right only regardless
of what the selector shows. Both is the long-standing drill once unlocked: both hands' notes are
required, and any other held note is wrong.
Right only and Left only ask for just the named hand's note — the other hand may play along (it is
optional accompaniment, never required and never marked wrong), but only the named hand's note is
what actually passes the exercise or is recorded as evidence the learner played it; the on-screen
hint says which hand is being checked. Changing the selector clears the exercise in progress and
starts a fresh one under the new mode rather than leaving a half-graded task behind. Right-only and
left-only practice is tracked on its own id (`j1r`/`j1l` etc., alongside the both-hands `j1`), so
passing the one-handed drill never counts toward, and never uses up, both-hands mastery — the two
are scheduled by the spaced-repetition system independently. The choice is saved with the rest of
your preferences and survives a reload. Above level 17, the "Everything, faster" levels mix hands
material back in with every other kind of drill; a plain `j1`-style id that turns up there is always
the both-hands exercise, whatever the selector is currently set to — only an id with the `r`/`l`
suffix is graded one-handed, and a `j1t`/`j1h`/`j1d`-style id (level 14's timed pair, level 15's
held bass or level 16's split rhythm, all below) is still graded on a real MIDI keyboard or the
computer keys, but practice-only on screen taps, exactly as it is on its own dedicated level; a
`j1p`-style id (level 17's position change) is graded the same way on a real MIDI keyboard or the
computer keys, and — unlike the timed/held/split ids — a screen tap grades it exactly too, exactly
as it is on its own dedicated level. The approximate (microphone) pass message says plainly which hand was
checked in Right only/Left only mode, rather than the both-hands wording. One-handed passes never
move you past level 13 on their own: the level holds until the both-hands exercises are ready.

"Played" here means a judged attempt (`reps` above zero), never merely having been offered the
drill — the right-hand-alone and left-hand-alone ids each get a fresh placeholder the instant the
level 13 drill first builds an element for them, before a single note is played, so Both stays
locked through that moment; a Show me (helped) attempt does not count either, since it is not a
real test. If you already have a genuinely used both-hands record from before this lock existed
(or from any other route into a plain `j1`-`j5` id), Both is grandfathered open from the start —
`bothUnlocked()` in `src/core/hands-together.js` treats that older record as "drilled" a little
more loosely (seen or reps above zero, since it predates the one-handed ids), never just an id that
happens to exist in your saved model, so an untouched placeholder entry never falsely unlocks it.
A "before you start" line names each hand's starting finger and key (the
C five-finger position — `prepLine()`), labelled "Not yet checked by a player" since this wording
has not been reviewed by an actual piano teacher yet. Your saved Hands preference is never rewritten
by the lock: if it still reads Both while locked the drill quietly runs Right only underneath, and
returns to Both with no extra step the moment it unlocks. See `tests/unit/hands-together-gate.test.mjs`
and `tests/characterization/kbd-hand-alone-gate.test.mjs` for the exact rules and the real-MIDI
walk-through.

On level 13, Both needs the two keys pressed within 0.6 seconds of each other, on a MIDI keyboard, computer keys or screen taps alike. Pressed further apart earns no credit and, on real keys, the line says to let go and press together. Letting go is not timed until level 14.

Level 14, "Hands together: matching rhythms", reuses the same five both-hands pairs (its own
`j1t`-`j5t` ids — a distinct spaced-repetition mastery from the plain `j1`-`j5` both-hands item, so
a timed pass never credits or consumes it) but adds real timing on top of the exact both-hands
grading: LEARN first (press both notes together at your own pace, no timing required, exactly like
the untimed both-hands drill) and once that is held, CHECK (let go, then press both keys within 100
ms of each other and let go of both within 150 ms of each other). A note already held before the
element starts is never re-credited towards either phase — only a fresh note-on counts. Missing
either tolerance fails with a plain-language reason naming which hand was early or late and by how
many milliseconds, drawn from `gradeTimedPair()` in `src/core/hands-together.js`
(`PAIR_ONSET_TOL_MS`, `PAIR_RELEASE_TOL_MS`). This grading needs real, independent note-on/note-off
events, so it only runs on a real MIDI keyboard or the computer keys; a screen tap (or the on-screen
focus cursor's Enter/Space) still lets you practice the notes, but the pass it gives is marked
practice-only, is never counted as independent evidence, and never moves you up a level on its own
(it still updates that pair's review schedule) — use "Skip ahead" to move on without one. A microphone pass stays approximate, the same as at level 13. The
level is labelled "Not yet checked by a player" since this wording has not been reviewed by an
actual piano teacher yet. See `tests/unit/hands-together-timed.test.mjs` and
`tests/characterization/kbd-level14-rhythm.test.mjs` for the exact rules and the real-MIDI/computer-
key walk-throughs.

Level 15, "Hands together: held bass under the melody", reuses the same five pairs' own `j1h`-`j5h`
ids (again a distinct mastery, never credited or consumed by any other hands-together id). The left
hand holds its bass note (LEARN is the same untimed both-notes-held pass as level 14) and, once
held, CHECK asks for a fresh bass note-on followed by a short three-note melody in the right hand
(`heldBassMelody()` in `src/core/hands-together.js` — the right hand's own note, its neighbouring
pair's note, then the right hand's own note again, e.g. C-D-C; the top pair, G, has no pair above
it to borrow from, so it plays G-F-G instead) while the bass keeps sounding. A melody note played while the bass has already
been let go (whatever its pitch), or the bass being released before the last melody note-on, fails with a plain-language
reason naming the left hand and the hold; a melody note that is not the next one expected fails
naming the expected note instead. The exercise passes on the bass note-off, once it comes after the
last melody note-on (`gradeHeldBass()`). This grading needs real note-on/note-off events, so — the
same as level 14 — it only runs on a real MIDI keyboard or the computer keys; a screen tap (or the
on-screen focus cursor's Enter/Space) still lets you practice the notes, but only ever reaches the
LEARN pass, marked practice-only, never counted as independent evidence and never moving you up a
level on its own — use "Skip ahead" to move on without one. A microphone pass stays approximate, the
same as at levels 13-14. The level is labelled "Not yet checked by a player" since this wording has
not been reviewed by an actual piano teacher yet. See `tests/unit/hands-together-stages.test.mjs`
and `tests/characterization/kbd-levels-15-16.test.mjs` for the exact rules and the real-MIDI/
computer-key walk-throughs.

Level 16, "Hands together: different rhythms in each hand", reuses the same five pairs' own
`j1d`-`j5d` ids (its own mastery too). LEARN is the same untimed both-notes-held pass again; CHECK
asks the right hand to play its note twice, evenly spaced, while the left hand holds its own note as
one long note underneath the two. Unlike every earlier hands-together level, each hand gets its OWN
pass/fail verdict rather than one shared one (`gradeSplitRhythm()`): the left hand must come in
within `PAIR_ONSET_TOL_MS` of the right hand's first note, must not let go before the right hand's
second note, and must let go within `PAIR_RELEASE_TOL_MS` of the right hand's second release; the
right hand's second note must land within `PAIR_RELEASE_TOL_MS` (or, for a longer-held left-hand
note, `SPLIT_MID_TOL_RATIO` — 0.2 — times how long the left-hand note is held, whichever is larger)
of the exact midpoint of the held left-hand note. The latest verdict for each hand is kept even
across a failed attempt, so the app (and a test, through the debug hook) can always read which hand
most recently passed and which failed. As with levels 14-15, this needs real note-on/note-off
events, so it only runs on a real MIDI keyboard or the computer keys; a screen tap only ever reaches
the practice-only LEARN pass, never independent evidence and never moving the level on its own — use
"Skip ahead" instead. A microphone pass stays approximate. The level is labelled "Not yet checked by
a player" for the same reason as levels 14-15. See `tests/unit/hands-together-stages.test.mjs` and
`tests/characterization/kbd-levels-15-16.test.mjs` for the exact rules and the real-MIDI/computer-
key walk-throughs.

Level 17, "Hands together: hand position change", reuses the same five pairs' own `j1p`-`j5p` ids
(its own mastery too). Unlike levels 14-16, it is not timed against the other hand at all: the
right hand plays the ordinary five-finger position first (its `oldRh` note, thumb on the position's
letter, same finger as levels 13-16), then — without lifting the left hand, which holds its own note
throughout — moves up a fourth (`POSITION_SHIFT_SEMITONES`, 5 semitones; a fifth would push the
G-position's shifted target to MIDI 74, past the fixed 60-72 right-hand row the on-screen keyboard
always draws for these levels, so a fourth is the largest shift that stays on screen) and plays the
same finger shape there. There is no LEARN/CHECK split and no millisecond tolerance to miss — one
grader, `gradePositionChange()`, covers both the pre-shift and post-shift chord, telling them apart
by whether the shift has already happened once this attempt. Playing the old position again after
the shift is a scored fail naming it ("that is the old position"), not a silent no-op and not a
second pass. Lifting the left hand after the shift (MIDI or computer keys) is a scored fail naming the left hand, and restarts the exercise from the first position, so pressing it down again cannot pass it. A "before you start" line names the starting position and the shift before the
exercise begins, the same as level 13's own prep line. This grading runs on a real MIDI keyboard or
the computer keys, and — because there is no hold to lose and no release timing at stake — a screen
tap (or the on-screen focus cursor's Enter/Space) is graded exactly the same way as a computer key,
unlike every timed/held/split level above. A microphone pass stays approximate. The level is
labelled "Not yet checked by a player" for the same reason as levels 14-16. See
`tests/unit/hands-together.test.mjs` and `tests/characterization/kbd-level17-position.test.mjs` for
the exact rules and the real-MIDI/computer-key walk-throughs. Reviewed by: none yet.

Levels 15-17 were inserted before "Everything, faster", so a saved keyboard level of 15 or above now
opens these levels, and "Everything, faster (k)" is level 17+k (it was 14+k); saved levels are not
renumbered.

A song note itself can also say which hand plays it: an optional `hand: 'rh'` / `hand: 'lh'` field
(`src/song/model.js`). A keyboard arrangement honours that tag instead of guessing from the
middle-C split (`src/song/arrange/keys.js`), and the Hands selector above is only offered on a song
part when its notes actually name both hands — a melody-only song like Frère Jacques or Amazing
Grace stays one-handed even though some of its notes dip below middle C and would otherwise be
guessed onto the left hand. That logic lives in `src/song/hand-filter.js`
(`node --test tests/unit/song-hand-filter.test.mjs`).

## Harmonica: any of the 12 keys, plus bends

The harmonica mod is not locked to a C harmonica. A "My harmonica is in the key of" selector on
the harmonica options panel picks any of the 12 keys, matching whatever is printed on your own
instrument; changing it starts a fresh exercise. Hole numbers and blow/draw directions stay the
same for every key — a 10-hole diatonic harmonica is built the same way whatever pitch it is
tuned to — only the pitch each hole sounds moves. `src/instruments/how/harmonica.js`'s
`layoutFor(key)` computes the ten-hole blow/draw table, and every reachable bend note, for any
key 0-11 (0 = C, matching the app's usual tonic convention); `src/app.js`'s harp lookups and the
on-screen diagram (`drawHarp`) read from it instead of a fixed C table, and the microphone's
search window (`MODS.harp.fmin`/`fmax`) is computed from the chosen key's own layout so a
higher- or lower-keyed harp is not silently mis-heard.

Draw and blow bends — a reed pulled down in pitch with your breath — are new practice levels
appended after the nine open-note levels, so an existing learner's saved level numbers do not
shift. A bend is graded by its exact bent pitch, and the on-screen prompt names the bend ("Draw 3 ↓2"), so what you are told to play is what is graded. An open note is graded by its own
pitch. Bend availability (which holes bend, and how deep) does not change with key, since
transposing the whole harmonica preserves the blow/draw gap inside every hole.

## On-screen keyboard

The on-screen piano always draws two octaves from level 1, so a beginner sees both hands' zones
from the start: a labelled left-hand row (the octave below middle C, "Left hand · C3–B3") stacked
above a labelled right-hand row (middle C up, "Right hand · C4 · middle C – C5"). This is drawing
and orientation only: which notes are judged, the levels ("The octave below" is still level 8,
"Hands together" still levels 13-17) and the hand gates are unchanged, so early levels simply
highlight notes in the right-hand row. Each row is capped at 8 white keys, which is what actually fixes
the problem: 15 white keys across a phone-width canvas measured at ~21px per key, under the 24px
WCAG 2.5.8 (2.2 AA) tap-target floor and well under the 40px the keyboard rows aim for. Capping
each row at 8 white keys, drawn across 96% of the canvas width, keeps every keyboard white key at
40px or more on the 340px phone canvas and on any canvas at least ~334px wide (40×8/0.96), and at
24px or more on any canvas at least ~200px wide (24×8/0.96), by layout rather than by a separate
size check bolted on afterwards.

On a canvas narrower than that (~334px, so a 320px phone) the two rows would drop under 40px, so the
keyboard zooms instead: one row of as many white keys as fit at 44px or more (six on a 320px phone,
black keys over 30px), labelled with the notes it spans. **Lower keys** and **Higher keys** under the
canvas slide that window across C3–C5, and when the coach shows a target (Show me, or after a miss)
the window moves to bring it in, once: the buttons still slide it away afterwards, so after a miss you
can go and find the key you played. The overview strip marks the zoomed window. A 390px phone and
anything wider still get both rows.

During a "hands together" task, the right-hand and left-hand target notes are marked with a
letter ("R"/"L") drawn on the key itself, not only the usual accent colour — colour alone cannot
tell a learner which lit key belongs to which hand once both rows are on screen. The keyboard-only
focus cursor (arrow keys move it, Enter/Space plays the focused key — see "Piano hands together"
above for the fingering itself) traverses the left row low to high, then the right row low to high.

A thin strip drawn under the rows shows the full 88-key keyboard (A0–C8) at a glance, dimmed except
for a brighter, outlined span marking exactly the octave(s) the rows above are currently drawing —
so a learner can see where "the octave below" or "middle C up" sits inside the whole instrument,
not just read its name. The strip is not tappable (it adds no hit rects of its own) and depends
only on which octaves are unlocked, the same as the rows themselves.

`window.__coach.kbdKeys()` (dev build only) exposes the raw key rectangles the last frame drew,
each carrying its MIDI note, pixel rectangle, which row it belongs to, and any hand mark — the same
data a real pointerdown hit-tests against. `window.__coach.kbdOverview()` (dev build only) exposes
the overview strip's own rectangle plus the `win` rectangle marking the currently-drawn range, both
in the same canvas pixel space as `kbdKeys()`.

The note-name labels on the white keys sit below the black keys at any width, sized to fit that
band (`keyLayout()` in `src/instruments/how/keyboard.js`). The "How to play it" panel and the Songs
"How to play this" expander draw the same two rows from the same geometry, with the picked key
filled in.

## Reference tones sound like the instrument

Every reference/example tone (the note a lesson plays for you to match or tune to) goes through
`tone()` in `src/app.js`, which renders an instrument-family-shaped voice from
`src/audio/voices.js` instead of one fixed beep. The voice is picked from the active instrument's
`family` (`instrumentById[mod].family`, see "Instruments are data" above): plucked/fretted and
percussion get a fast-decay Karplus-Strong-flavoured pluck, keyboard gets a brighter struck
envelope, bowed/wind/free-reed/voice get a soft-attack sustained tone, and brass gets the same
sustain shape with more upper-partial brightness. An instrument whose family isn't one of these
falls back to the plain sustained voice rather than staying silent.

This is synthesis, not sampling — every sample is computed from exact-integer-multiple sine
partials at render time (`renderVoice()` and friends), so there is no embedded audio and no extra
network/file dependency; a fundamental always lands exactly on the requested MIDI pitch, because
learners tune to it. Render functions are pure (`(family, freq, sampleRate, seconds, volume) ->
Float32Array`), which is also what lets `tests/unit/voices.test.mjs` assert pitch accuracy with
the app's own pitch detector (`src/audio/yin.js`) directly in Node, no browser required.
`tone()` opens the mic's deaf window (`src/audio/deaf-window.js`) for exactly the rendered
buffer's own length. Crucially, a rendered buffer is never LONGER than the `dur` a caller asked
for (`voiceDurationSeconds()`'s only floor, `EPSILON_SECONDS`, is far below the shortest real note
any caller passes — 0.05s on `src/ui/editor.js`'s piano roll, 0.12s on `src/ui/songs.js`'s
bpm-driven play-along): instrument character comes from each recipe's partial mix and decay
shape, not from padding a short note out to a longer minimum ring time. A fixed floor that did
that once made a fretted play-along's short notes hold the mic deaf well past the note itself,
silently swallowing whatever the learner played next — `tests/unit/voices.test.mjs` guards
against that regression directly on the rendered buffer length.

Ready mallet percussion (`mallet-percussion`, "bells"/glockenspiel) draws a
bar row (`drawBars()`, geometry in `src/instruments/how/mallet.js`): the
natural notes as bars in front, each sharp or flat a shorter bar raised
behind and centred between its neighbours, bars getting shorter as the pitch
rises. A phone-width screen shows two rows (C4–B4 over C5–C6) so every bar stays
wide enough to read. It is not a piano keyboard and not a fretboard, it can
show the treble staff (Show: Staff), and "How to play it" draws the same bars
with the picked one filled (no sticking marks: nothing in the data backs a hand
choice). It uses MODS input `'pluck'` (3 stable
frames plus onset re-strike detection) rather than `'sustain'`, since a
struck bar does not ring long enough to hold a steady pitch. Its
`src/instruments/mallet-percussion.js` record documents the mic
detectability measurement (a synthesized inharmonic bar tone through
`yin()`) that justified shipping it `status: 'ready'` rather than `'planned'`.

The drum kit (`drum-kit`) has its own trainer. Each exercise is one bar on a
percussion staff, with the kit drawn underneath it the way it looks from the throne: the
hi-hat far left and low, the crash behind it, the snare (the biggest drum) front-left between your knees, the
bass drum's pedal at centre front, the two rack toms side by side above it, the floor tom close in on the
right, the ride far right and set back, and a small throne mark at the bottom edge. The drums the bar
uses are outlined, and the beat cues below show when to hit each one. Play the bar on an
electronic kit over MIDI, on the computer keys (F bass drum, J snare, D closed
hi-hat, E open hi-hat, C hi-hat pedal, U/I/K high/mid/floor tom, R crash, O
ride), by clicking the drawn kit, or on a real kit in front of your microphone
(`input: 'mic+midi'` in `src/instruments/drum-kit.js`; pressing Connect arms
MIDI and the mic together). All four go to one judge. A note only counts when
it is the right drum and within 150 ms of the beat (110 ms once you are past
the last level). The right time on the wrong drum is reported as "wrong drum",
with the drum it wanted. A MIDI note that isn't on the kit counts as an extra
hit, and the coach line says so.
Every drum on the drawn kit is labelled with its name (Kick, Snare, Hi-hat, Floor tom ...; one set of names, `kit.piece.*` in `src/core/i18n.js`, is used on the set-up picture, the practice drawing, How to play it and the coach lines), with its
computer key as a small yellow hint (a name too long for its piece sits beside it, above it or below it, never on another drum or another name, on a phone as on a desktop; the toms' names break onto two lines). The shapes tell the
pieces apart without reading a label: drums are heads with a rim, cymbals are discs with a bell, pedals are
footboards (the kick's has its shell beyond it); the set-up picture also carries a small own icon on every piece (the open hat's is two cymbals held apart, the pedal's a hinged footplate) and a name on or beside each, so no piece is unnamed there. The hi-hat is one cymbal, about the size of the crash and named once (Hi-hat): tap the disc for closed (D),
the square tab resting on its far edge, touching the disc and not the crash (marked "open"), for open (E), and the small footboard below it (marked "pedal") for the pedal (C); when a bar asks for
a closed hi-hat the footboard is outlined with a dashed line, since your left foot holds it shut. The kit keeps its shape
(it is centred with space either side, never stretched to the full width); before you start it fills the canvas
height, and the canvas is taller for the kit than for other instruments. Every piece, the hi-hat tab and footboard
included, is at least 24 CSS px across even on a 320x568 phone with a bar showing. Where each piece sits is one
table in `src/instruments/how/drum-kit.js`.

To match your kit, press **Set up my kit**: it sits under the kit in Practice and beside the kit
picture in a Songs lesson, and opens the same set-up as **Drum kit → Set up input → My drum kit**.
A change there redraws an open Songs lesson's kit picture at once
(`tests/characterization/songs-kit-setup-redraw.test.mjs`).
The first time you choose the drum kit, a line under the input row asks **What kind of kit?** once
(**Acoustic kit**, **Electronic kit** or **Skip**); it blocks nothing, the answer is the same
setting as below, and it is not asked again (`tests/characterization/kit-setup-reach.test.mjs`). It shows on Practice only, not above Songs, Progress or Settings (`tests/characterization/phone-header-compact.test.mjs`). First say
**What kind of kit?**: **Acoustic kit** (the default) or **Electronic kit**. The
choice only changes the words in How to play it and the Songs help: an electronic
kit is described as pads with a kick pedal and a hi-hat pedal, and the words never
ask for a rim shot or a cymbal bell. Then pick a **Layout**: **Standard kit**,
**Compact electronic kit**, or **4 drums, 3 cymbals (electronic)**, and turn on
**Left-handed (mirror)** to swap sides. Picking **Compact electronic kit** or **4 drums, 3 cymbals
(electronic)** sets **What kind of kit?** to **Electronic kit** as well; picking **Standard kit**
leaves the kit type as it is. The compact preset has closer rack toms
and a smaller kick tower. The 4-drum, 3-cymbal preset is a small e-kit (for
example the Xkorce kit): snare front left, high and mid tom side by side over a
kick pad, floor tom on the right, hi-hat on the left with its pedal, crash up and
left of the toms, ride on the right; same-size pads are drawn the same size. The
layouts are one table (`KIT_PRESETS` in `src/instruments/how/kit-presets.js`):
each row overrides the standard positions per piece, and a new layout is a new
row plus its name (`kit.<id>`) in the locale tables, no code. The kit type is
saved as `type: 'electronic'` in the kit preferences only when chosen (acoustic is
not stored, so older profiles read back unchanged).
Uncheck pieces to hide them from the idle drawing. A hidden piece reappears when
a lesson or reference diagram uses it; hiding it does not remove notes from a
beat or change scoring. The practice drawing, click targets, How to play it and
Songs diagrams share the saved layout. Choices survive reload and progress
backup/restore; MIDI note assignments and computer keys stay the same.

To place pieces where they sit on your own kit, drag them in the small kit
picture on the same sheet (or select one and use the arrow keys), and use
**Size of the selected piece** to make it bigger or smaller (80% to 160%).
**Reset to preset** puts every piece back. Hidden pieces show dimmed in the
picture so you can still place them. The custom positions are saved with your
other kit choices (`placements` in the saved kit preferences), survive
backup/restore, and drive the practice drawing, the click targets, How to play it
and the Songs diagrams. Dragging the hi-hat, its open tab or its pedal moves all three together (the tab and pedal keep their place beside the disc); a layout you saved earlier loads exactly as saved, and only the pieces you then move are changed. A position outside the kit's frame is dropped on load.
On a phone each drum's name sits against its own drum, never nearer another piece.
Preset transforms, placement validation and preference validation live in
`src/instruments/how/kit-presets.js`.

With the drum kit chosen, a MIDI device whose pads the app has not learned gets one line under the
input row, naming it, with **Hit each pad** (opens the kit set-up and starts the walk-through) and
**Not now**. It shows once per device name, whichever button is pressed, before **What kind of kit?** (one
question at a time), and never for a device with learned pads. If the first two pads you hit send the General MIDI drum notes those pads would have
(kick 35 or 36, snare 37, 38 or 40, closed hi-hat 42, and so on), the sheet offers **Your kit uses
the standard layout. Use it?**: **Use it** saves the whole standard map for that device in one tap
and ends the walk-through. Nothing is accepted without that tap, you can carry on pad by pad, and a
pad on any other note withdraws the offer (`tests/characterization/kit-standard-and-new-device.test.mjs`,
`tests/unit/kit-standard-layout.test.mjs`). No real electronic kit has been tried with either yet.

To teach the app which note each pad sends, connect your electronic kit under
**Set up input**, then press **Hit each pad** on the same sheet. It lights each
piece in turn (the prompt names it) and saves the note that arrives; one hit
teaches one pad, so any further note within 250 ms of the last one (a bouncing
pad, a double trigger) is ignored and the prompt says so, and a note already
taught to an earlier piece in the same run is refused until you hit a different
pad or press Skip. **Skip this one** leaves a piece as it was and **Stop** ends
early; **Back** returns to the previous piece to teach it again, and the list under
the walk-through shows what each piece learned, with a **Relearn** button on every
row (in the middle of a walk it jumps to that piece; otherwise it redoes just that
one). On the hi-hat steps the prompt adds the plain-words sentence for that piece,
the pedal step says "Press" rather than "Hit", and **My kit does not send this**
skips the pedal and says so. Closed and open hi-hat are the one pair that may share
a note on purpose (many e-kits send one note for both): the first piece taught keeps
it, the other has no note of its own, the line says so, and playing that note counts
as the first piece for the app's own sounds; any other repeated note is still refused.
The share is saved per device (`hatShared` in the saved kit preferences, with the
backup), the row for the other hat reads "shared with ...", and the trainer and the
Songs kit steps (timed and any-order) take that note for either hat piece, while a
kit with two separate notes still tells the two apart. A pedal's CC4 (a position, not
a note) is never counted by default, because many pedals send CC4 beside a note and
that would be two hits per press. On the pedal step of the walk-through a CC4 waits one
250 ms quiet gap for a note: if a note arrives it is learned as normal; if none does,
the device is saved as CC4-only (`cc4Only`, with the backup) and from then on, while a
kit is the instrument, CC4 rising through 64 counts as one hi-hat-pedal hit (falling or
staying above does not, and a second crossing inside the quiet gap is the same press).
Teaching the pedal a note clears the flag; the skip leaves it alone. The finish line counts the pads learned, not the notes heard. The notes are saved per
MIDI device name (`midiMaps` in the saved kit preferences, up to 8 devices), so a
second kit does not inherit the first one's pads, and they survive progress
backup/restore. A learned note overrides the General MIDI note for that device
only: a device with no learned pads, and any note you have not taught it, keep
the General MIDI reading, and a note nobody has seen is still an "extra note".
A full set-up (**Hit each pad**) replaces the device's list: on the first note of the run that device's saved notes, shared-hat entry and CC4-only flag are cleared, so stopping early leaves only the pads heard and a skipped pad reads as General MIDI; **Relearn** of one pad keeps the rest. A saved list carries a version stamp (`learnVersion` in the saved kit preferences, `LEARN_VERSION` in `src/instruments/how/kit-presets.js`); lists saved by older versions have no stamp and are discarded on load (the layout and other kit choices stay), so a list an old walk-through scrambled cannot override General MIDI -- teach the pads again. **Forget learned pads** clears every learned map, the shared-hat and CC4-only flags and the stamp. `pieceForMidi(note, map)` in
When a learned list changes a note, the heard line says so ("High tom heard (note 38, learned as High tom; General MIDI says Snare) -- ..."), and "MIDI details" appends " -> High tom (learned, GM Snare)" to that message and adds a "Learned pad list in use for <device>: <n> notes" line, so a wrong list can be told from a wrong kit.
**Forget learned pads** clears every learned map and the shared-hat and CC4-only flags. `pieceForMidi(note, map)` in
`src/instruments/drum-kit.js` takes the optional map; `src/app.js` reads a
learned note as the General MIDI note of its piece before the trainer, Songs
drum practice and reference hear it, and only while a kit is in front or Songs is practising a percussion part
(`practisingKit()` in `src/ui/songs.js`); a keyboard part in Songs reads its own notes even when the keyboard's name
matches a device with a saved map (`tests/characterization/kit-map-songs.test.mjs`).

Through the microphone, `src/app.js`'s `listenDrums()` runs an onset detector
plus `src/audio/drum-classify.js`'s band-energy classifier on every hit, and
that can only tell kick, snare and hi-hat apart -- toms, crash and ride come
back as "a hit, unknown drum" (confidence 0, `piece: null`). Rather than
pretending the mic can name a drum it cannot, a bar whose onsets need one of
those five pieces judges an unnamed mic hit leniently: it counts as a match
for timing, just not for which drum. Keys and clicks still sound a
synthesized drum for feedback; a real mic hit does not get one, since it
already made its own sound. The nine levels (in `TRAINER_LEVELS`,
`src/instruments/drum-kit.js`, which is also where the record's curriculum
comes from) are:

1. one drum at a time
2. bass drum and snare
3. the eighth-note rock beat
4. bass drum variations
5. tom fills
6. snare rudiments: singles, doubles, paradiddle and a flam (two snare hits
   within 40 ms)
7. 3/4
8. 6/8
9. a swing ride pattern

A failed bar on these levels comes round again before the trainer moves on:
the same bar replays, up to 3 tries in all (`kitRepeatStep` in
`src/instruments/drum-kit.js`), with the line "Same bar again: try 2 of 3."
beside the usual correction, and a "moving on" line after the third miss. The
tighter levels past the table do not repeat, and a bar with no hits at all
never does (the learner may have walked away, so the idle-bar break still
works). Readiness is charged once per bar: a failed repeat is not credited
as a failure, so it cannot also trip the rough-patch reset. A clean repeat
earns normal credit. A level change, instrument change or session end drops
the owed repeat.

Stickings (which hand) are never judged, since a key, click or MIDI note only
says which drum and when. The singles, doubles and paradiddle bars show R/L
under each note as guidance, and the tip still names the
pattern; the letters are not mirrored for a left-handed kit. Keys and clicks
sound a synthesized drum (no samples). MIDI hits do not, because an e-kit sounds
itself. The drawing comes from `src/instruments/how/drum-kit.js`: the canvas, the clicks on it and the "How to
play it" panel's diagram all use that one geometry, and the set-up picture and the panel are one drawing
(`drawKit()` in `src/ui/kit-draw.js`: a shape, a line-icon and a name per piece; the sheet adds drag and keys, the
panel adds the struck-piece highlight). The words come from `kitWord()` / `kitLines()` and the icon outlines from
`pieceIcon()`, both in `drum-kit.js`; the practice drawing reads them too (the icons through `Path2D`), so a piece
looks and is named the same on all three. The "How to
play it" panel still shows each piece with a plain-words sentence.

Ready beginner brass (`trumpet-bb`, `horn-f`, `trombone`) each get their own
MODS entry instead of reusing the generic `MODS.wind` trainer: `MODS.wind`'s
transposition comes from the learner's saved `prefs.wind`, which is right for
a single "choose your instrument" trainer but wrong for a dedicated
trumpet/horn/trombone mod, where the written notes must always read in that
instrument's own key. Each entry carries a fixed `windKind` (`'bb'`, `'f'`,
`'bc'`) that `info()`'s `'w'`-id branch in `src/app.js` prefers over
`prefs.wind` when present, so switching a learner's Wind-and-brass preference
never bends a dedicated brass mod's own transposition. `MODS.trombone`'s
curriculum items sit at written-pitch-plus-19 (`WIND_KINDS.bc`'s bass-clef
register shift for the shared `'w'` item-id space — a display convention, not
a pitch transposition; `trombone.js`'s own `transposition` stays `0`).
Drawing is shared, not duplicated: `drawStaff()` now dispatches off a generic
`M.staff` flag (set on `MODS.wind` and all three brass entries) instead of
`mod === 'wind'` by name, and `src/ui/songs/mastery.js` gets three matching
`itemIdForMidi()` cases — each folding into the record's own written range,
never reading `prefs.wind` — so a captured or sung melody credits the right
brass item too.

Flute, clarinet (B flat), oboe, alto sax (E flat) and tenor sax (B flat)
(`src/instruments/flute.js`/`clarinet-bb.js`/`oboe.js`/`sax-alto-eb.js`/
`sax-tenor-bb.js`) ship `status: 'ready'`, following the same pattern as the
brass trio above: each gets its own `MODS` entry with a fixed `windKind`
(`'c'`, `'bb'`, `'c'`, `'eb'`, `'bbt'`) so its written notes never bend to
the learner's generic Wind-and-brass preference, `staff: true` for the
shared hand-built staff, and a `src/ui/songs/mastery.js` `itemIdForMidi()`
case folding into the record's own written range. Fingering data lives in
`src/instruments/how/keyed-woodwind.js`: typed lookup tables (same shape as
`recorder-whistle.js`), one per instrument, since a keyed Boehm-system
woodwind's fingering does not fall out of a formula the way brass valve/
slide arithmetic does. `howKindFor()` (`src/instruments/how-kind.js`)/`computeHow()`
(`src/ui/fingerings/how.js`) wire all five into the fingerings panel under a
new `'keyed-woodwind'` kind. **Every fingering in that file is a good-faith
beginner fingering written from general knowledge, not yet checked against
a real chart or player** — see that file's top comment for exactly which
notes (every sharp/flat, and the oboe's top three half-hole notes) most need
a musician's check. Alto and tenor sax both start their written range at
Bb3 (midi 58), the horn's actual lowest written note — a saxophone has
nothing written below it, and `SAX_NOTES` has no entries for 55-57.
Oboe (`src/instruments/oboe.js`) is one of the five above and ships
`status: 'ready'`, not planned: it has the same seven-level curriculum shape
as the other four, and its fingering chart is `OBOE_NOTES` in the same
`src/instruments/how/keyed-woodwind.js` table, covering its full D4-D5
beginner range. The same not-yet-checked caveat applies, and the oboe's top
three notes (C5, C#5, D5) are the ones the file's own top comment names as
most likely to need a musician's correction, since they cross the
octave-key break and use the half-hole technique.

Descant recorder (`src/instruments/recorder-descant.js`) and tin whistle
(`src/instruments/tin-whistle.js`) ship `status: 'ready'` with their own
`MODS['recorder-descant']`/`MODS['tin-whistle']` entries (`src/instruments/mods.js`), input
`'sustain'` like `MODS.wind`/`MODS.harp` above — a blown note is held, not
struck. Both records are written an octave below what they sound (the same
octave-only notation gap `writtenOctaveUp` documents for guitar/bass, just in
the other direction): a descant recorder's lowest written note is middle C
but it actually sounds C5, and a D tin whistle's lowest written note sounds
D5, so each record's `transposition` is `+12` and its `range` is the SOUNDING
pitch the microphone actually hears, not the printed page. Their MODS entries
carry `staff: true` and `writtenOffset: -12` for the notation drawing pass to
pick up once it honours those fields; until then the fields are inert. Each
curriculum introduces notes in beginner method-book order — recorder: B, A, G
first, then the high C and D above them, then the low E, D and C below G,
then the forked-fingering F; whistle: the D-major scale, first octave, D E
F# G A B C# D — rather than chromatic or alphabetical order.

`fitToInstrument` (`src/song/lesson.js`) fits a song part's range against
each transposing instrument's *written* pitch when its `range` is written
(clarinet, trumpet, alto/tenor sax, French horn — `transposition` not a
multiple of 12), not the sounding pitch the mic actually hears, so a song's
notes land where the learner's printed part says, not just where a real
instrument could reach; `src/song/arrange/transposing.js` computes a part's
written notes and written key signature for display.

A wrong-note correction on a transposing wind (microphone sustain or MIDI) names both the note
heard and the target in that same written key (`writtenMidi` in `src/core/wrong-note.js` maps the
sounding pitch back), so it never says "the note is B♭" under a prompt that reads "Play C4".

Four wrong notes in a row from a MIDI keyboard, all the same distance off the target, read as the
keyboard's octave or transpose button rather than the player: the correction then says "Every note
is landing an octave too high: check your keyboard's octave or transpose buttons." (`midiShift` in
`src/core/wrong-note.js`). One stray note keeps the usual hint, and the computer keys never count.

`src/song/feasibility.js`'s `feasibility(song, partId, instrument)` turns
`fitToInstrument`'s own result into a plain-language badge -- "Fits as
written", "Transposed to G", "3 notes skipped" -- never a guessed score.
The songs panel (`src/ui/songs.js`) shows one "Play it on…" card per ready
instrument (the card row is `renderPlayItOnCards` in `src/ui/songs/open-request.js`, shared with the review screen in `src/ui/songs/review.js`), badge included, on a lesson's first (listen) step, before the
learner has attempted anything; picking a card starts that same song on the
chosen instrument without leaving the panel. Only the card for the instrument in
use shows, first; the rest are behind one **Other instruments (N)** button beside it, which
stays where it is when the cards open below and then reads **Hide other instruments**. It is
already open when the instrument in use cannot play the part (that lesson points
to these cards). With no instrument in use, every card shows. A drum part still
lists the drum kit only, so a drum lesson on the kit shows no "Play it on…" row at all (the
review screen, where the card starts the practice, keeps it).

`src/song/eval/fidelity.js`'s `fidelityReport(sourceNotes, song, partId, instrument)`
is a pure, non-user-facing measurement of the same divergence (worded for the learner only by
Songs' import notice -- see Songs), returning
`{dropped, merged, octaveShift, shiftSemitones, outOfRange, chordReduced, hands}`:
`dropped`/`merged` compare the part's notes against an optional pre-import note
list; `octaveShift`, `shiftSemitones`, `outOfRange` and `chordReduced` all come
from `fitToInstrument`'s own result, reused rather than re-derived; `hands`
comes from `arrangeFor`'s placements (keyboard family only, `null` otherwise).

`segment` (`src/song/lesson.js`) cuts phrases at real bar lines even when a
song changes metre partway through (`song.metreChanges`), always agreeing
with `src/song/model.js`'s `barsOf` -- the one place bar boundaries are
computed -- instead of a single fixed metre. A part with a chord (two or
more notes starting together) on a single-line instrument -- anything but
keyboard, guitar/uke/mandolin/banjo, or mallet percussion -- shows a "Has
chords" badge and plays only the top note of each chord in the lesson,
since that instrument (and the app's own pitch-listening mic path) can only
sound one note at a time.

## Beat cues

Every exercise with a beat to follow shows when to play, not just the count-in click. Exercises with
no clock (single notes, sequences, chords, held notes, ear training) show none, because nothing about
them is late or early.

- **Beat number.** A big number counts up, 1 to the end of the bar, through the count-in and on through
  the bar being played, pulsing on each beat. It is drawn on the drum kit, both rhythm exercises and
  "play in time", which also writes each note in its own beat cell and lights it in turn.
- **Line across the notes.** A line sweeps the staff (or the cells) and reaches each note the moment it
  is due, however unevenly the notes are engraved.
- **Closing rings (drum kit).** Each drum gets a ring that closes on that drum's own next hit, so a kick
  one eighth away shows a nearly closed ring while a snare three eighths away shows a wide one.
- **Songs: the beat guide** (`src/ui/songs/beat-guide.js`). During a "Your turn" a strip shows the beat
  number and a runway of the notes sliding toward a "now" line: higher notes on higher rows, one named
  row per drum on a kit, one row for a rhythm step, so it shows the shape without naming a note. Check,
  to keep its no-help promise, and steps with no clock (notes in order, drums in order) have no strip:
  the count-in is heard, and "Counting in…" shows under Your turn. The marks row under the strip
  ("How each note went") and Wait for me's line keep their place from the start, at their fullest
  size (an empty row of dashed boxes at rest, the try's marks after it), so Your turn, the marks
  coming in and the try ending move no button below them (`tests/characterization/songs-marks-space.test.mjs`).
- **Clicks through the bar.** Rhythm reading has always clicked through its bar. The metronome now also
  keeps going on the drum kit and rhythm vocabulary, up to the last level, where keeping time alone is
  the point. It stays off while a
  microphone counts hits, because the mic would hear each click as a hit. On the kit, a real MIDI hit
  proves an e-kit is being played, so the mic stops counting (it would only hear the pads) and the
  clicks come back; unplugging the kit hands the count back to the mic. In Songs, clicks run through
  for a MIDI instrument outside Check. A song's drum part follows the same rule as the kit trainer: it
  has none while the microphone counts, and they start at the first real MIDI hit (a computer-key or
  on-screen hit does not count) and stop again when the kit is unplugged. Check never has them.
  A Songs drum try that has a real MIDI hit is judged on its MIDI hits alone, so a mic sound heard
  before the first one (room noise in the count-in) cannot shift a drums-in-order try or count as an
  extra hit.

The cues run on the same clock the judge marks hits with (`cueClock` in `src/core/beat-cues.js`: audio
time minus the calibrated latency, and the learned offset in the trainer), so a line reaching a note
is what "on time" means. None of this changes how a hit is scored. With reduced motion on, the line
and the runway step by the beat instead of sliding, and the next drum simply lights in place of a ring.
Each step lands exactly on the note's own time, so a drum sits on the line for its whole turn
(`tests/unit/beat-guide-steps.test.mjs`; before, for some try start times it sat a hair past the line
and the strip showed the drum before). The strip's drum names fit in their column ("Hi-hat closed"
included); a name too long for the column is drawn smaller, never squeezed.
On the kit picture, a "next" tag never covers the name of a drum the step uses, nor the hi-hat's small
"open" and "pedal" words (`tests/unit/play-view-tags.test.mjs`).

### One cue list behind every Songs view

`src/song/cue-list.js` builds, once per step, the list of what to play: each moment's time (from the
judge's own clock), its drums, string and fret, key and hand, or chord shape, what the judge accepts
for it (either hi-hat on a kit that sends one note for both; any place giving the pitch on a
microphone), whether the current input can check it (a microphone cannot name toms, crash or ride),
and what the step may show (Check: nothing past the count-in; a rhythm step: no note, string or pad
names). The tab, the kit staff, the strum view's chord shapes and the beat guide read it, so they
cannot disagree with each other or with the judge. Smaller single tables sit under it:
`src/core/drum-table.js` (drum names, strip order, staff line, notes, what a microphone can name),
`src/core/strings.js` (string numbers: 1 is the highest string, as on a tab), `src/core/timing-windows.js`
(every timing window Songs and Practice use) and `src/core/verdicts.js` (the marks on a played note,
each with words, a colour and a shape). This changes nothing on screen yet, except that a chord shape
on a ukulele, bass, mandolin or banjo now names each string by its note (as the guitar's always did)
instead of a number counted from the lowest string, which disagreed with the tab.
Proof: `node --test tests/unit/cue-list-*.test.mjs` (tables, imports, agreement and round trip over every
starter song, groove, chord chart and imported drum file, settings, modes, timing).

### Wait for me, marks as you play, and a try that ends by itself

These run in a Songs try, on the step's one cue list (`src/ui/songs/try-run.js` wires them).

- **Wait for me** (`src/song/wait-clock.js`, `src/song/wait-gate.js`). A switch under **Your turn** on a
  timed step that judges what you play, in Learn and Rehearse. It is not offered in Check (no help
  there), on an in-order step (it waits already), on a strum step (a chord never holds) or on "clap the
  rhythm" (any sound is right). It is saved with your settings and goes into a backup. When it is on,
  the song clock runs until the next cue is due, then holds there until you play what that cue accepts.
  The picture, the strip, its clicks, the other hand's notes and the backing recording all follow the
  held clock: the recording plays from each held note to the next and starts again only once that note
  is played. A wrong drum or note does nothing. "Waiting for: ..." names what it waits for. It never
  traps you: a cue the input cannot check (toms, crash or ride on a microphone) never holds, and a
  line on a microphone drum step says so; **Skip this one**, the space bar and a foot switch always
  move on (while a try waits, Space skips instead of stopping the try; **Stop and check** is still on
  screen). Drums struck together must land within 150 ms of each other; a microphone hears them as one
  hit, so one is enough. A held note is marked on what you played and the order, not its timing (one
  line says so while the switch is on), timing shows as "Not assessed (Wait for me was on)", the try is
  logged as guided practice, and the tempo ladder keeps its rate. Passing a step this way still moves
  the lesson on. A wrong hit while it waits still counts as an extra (the pass rule is unchanged), so
  on a step that allows none it can fail the try; when that is the only reason, the result says so in
  one line ("The extra notes you played while it waited are what failed this one."). With the switch
  off, a drum try failed only by extra hits says so the same way ("The extra hits you played are what
  failed this one."). Either way the lines under the result show each dim as it was (a right drum
  still reads "Which drum: Right") and a last line names the extras ("Extra hits: Miss (1 more than
  this step allows)"); what is logged for Progress is unchanged. With a MIDI kit
  connected, or once the kit has sent a note in this try, the microphone never releases a held beat:
  it hears the room and the e-kit's own sound.
- **Marks as you play** (`src/song/live-marks.js`, drawn by `src/ui/songs/try-marks.js`). Outside Check,
  each cue gets its mark as it happens: a row of marks under the strip, the newest one in words, a mark
  on the strip's block, and on the drum picture a mark on the pad you hit last (a microphone sound the
  judge forgives has no mark and leaves that one in place). Each mark has its own
  shape and colour (on time, early, late, missed, wrong, extra), never colour alone. A mark is what the
  final judge would say if the try ended then, read through the same rule as Practice (`markFor`): a hit
  more than 150 ms off is "missed", and a wrong note at the right moment is "wrong" (before, Songs said
  "missed" plus an extra), so the same note at the same moment gets the same mark in both. On notes a
  mark can still change until the try ends, so until then it is drawn as a plain ring ("Heard"); on
  drums it is fixed once the clock is halfway to the next beat. The result shows the same row, built
  from the result itself by the same rule, so it equals the marks at the end of the try. A key under
  the row shows each mark in use with its word (on time, early, late, missed, wrong, heard). The
  result line's "N of M notes" counts the notes marked on time, early or late, from the same reading
  (`judgeTry`), so it always matches the row (before, it counted every note the judge paired, including
  a hit more than 150 ms off or on the wrong drum). While a beat is held, a wrong drum shows on the
  strip and the row as well as on the pad (the moment allowed for a partner drum runs on the wall
  clock, not the held song clock). The row goes when the lesson moves to another step; the bar strip
  stays with the verdict line.
- **A try ends by itself** (`src/song/auto-end.js`) one beat after the last note ends (in wait mode
  that moves with the held clock). Steps with no clock end 1.5 seconds after the last note is played.
  **Stop and check** stays.
- **Drums in order.** That step's judge takes your hits in order, as many per beat as the beat has drums,
  right or wrong, and its pass rule allows no wrong or extra hit. The picture now does the same: a wrong
  hit moves NOW on and its beat is marked wrong, so the picture and the score agree. (Before, the
  picture waited on the right drum while the score had already counted the wrong one.)

Proof: `node --test tests/unit/wait-clock.test.mjs tests/unit/wait-gate.test.mjs tests/unit/live-marks.test.mjs tests/unit/live-marks-practice.test.mjs tests/unit/live-marks-count.test.mjs tests/unit/try-run.test.mjs tests/unit/auto-end.test.mjs tests/unit/wait-pref.test.mjs`.
The live-marks test plays thousands of generated tries (right, early, late, missed, wrong, extra and
doubled notes) on drums over MIDI and a microphone, guitar and keyboard, and checks the live marks
against the final judge. In a real browser: `tests/characterization/songs-wait-mode.test.mjs` (holds,
wrong drum, Skip, Space, the microphone limit, Check, the saved choice and backup, marks equal the
result, the end on its own) and `tests/characterization/songs-wait-backing.test.mjs` (the recording
waits with the clock). None of this has been tried on a real kit, keyboard or guitar.
Practice (the trainer in `src/app.js`) has no cue list, because it builds its own exercises, but it reads
the same tables, and the import rule covers it too (only drum-table reads for names and keys, and input
or repeat rules from `src/instruments/drum-kit.js`, each with a written reason; no string arithmetic of
its own). A string item ("string 6, fret 1") becomes a note through the same `src/core/strings.js`
function the cue list uses, on the saved tuning and capo, and the fretboard follows the same
left-handed rule as How to play it (flipped left to right: nut on the right, string 1 still on top). Under a capo the fret counts from the capo, as on the tab: string 6
fret 1 with a capo on 2 is G2, string 1 open is the string at the capo, and the trainer board numbers
its frets from the capo (before, it asked for the note from the nut, which a capo'd string cannot play,
and lit every place with that letter). An alternate tuning names and checks the tuned string (drop D:
string 6 open is D2). The drum bar judge is `src/core/kit-judge.js`; the dot under each judged drum
note and every mark take the one rule `markFor` in `timing-windows.js` (on time under 60 ms, as in
Songs; the dot used to turn yellow past 50 ms), and the "early" and "late" words under a judged
rhythm bar come from the locale tables (`verdict.earlyMark`, `verdict.lateMark`), at least 12 CSS px
on a phone (they were about 5). The word "flam" over a flam and the lines a judged drum or rhythm bar
ends with ("2 missed", "wanted Snare, heard Kick", "Clean bar. Average 12 ms early.") come from the
tables too (`kit.flam`, `bar.*`). Practice's kit
drawing and the set-up sheet's are checked piece by piece for every layout, hand and hidden piece.
Proof: `node --test tests/unit/practice-songs-agreement.test.mjs tests/unit/kit-draw-agreement.test.mjs`
and `tests/characterization/{kit-practice-agrees,practice-canvas-words,trainer-fretboard-setup}.test.mjs`.
### Drum Play view

A drum kit lesson in Songs shows your kit as a picture right under the step title, with nothing to
open: your saved layout, kit type, hidden pieces and left-handed mirror, full width on a phone. While
the app plays the passage (**Play it**, **Watch and listen**) and while you play a timed try, the
drums to hit now are filled inside a solid ring and the next ones carry a dashed ring and the word
"next"; two drums played together (kick and hi-hat) light together. The strip under it names each
drum on its own row, marks the next block with the same dashed outline, and runs during **Watch and
listen** too. On the "in order, any speed" step the first beat is lit and moves on only when every
drum of it has been hit right; a wrong drum leaves it where it is. A ring never runs through the
hi-hat's small "open" or "pedal" word (a gap is cut round each), and the "next" tag is as wide as its
word. Check shows no picture, nothing
lit and no strip. **Show: Picture / Sheet music / Both** picks the view (Picture to start with); the
choice is kept with your settings and in the progress file. The old "How to play this" panel is gone
from drum lessons (other instruments keep it), and the timed rhythm step on a kit is called "Play the
beat in time", since it is judged on the drums too.

Every view reads the step's one cue list, built once in `src/ui/songs.js`; `src/song/cue-follow.js`
holds the one rule for what is now and next. Each view stamps what it shows (`data-cue`, `data-now`,
`data-next` on the picture and the strip), and a check compares the stamps with the list for every
beat, on the first screen refresh after it starts (`cuesToCheck`); if the tab stalls past several
beats, the check draws and compares each of them in turn, so no beat goes unchecked. If they disagree, the targets come off, the sheet music shows with the line
"This screen could not be drawn reliably.", and the mismatch is logged with the prefix
`[band-coach] play view:`, so a wrong drum is never shown. This is checked in a test browser only;
nobody has played it on a real kit yet.
Proof: `node --test tests/unit/cue-follow.test.mjs tests/unit/play-view-pref.test.mjs
tests/characterization/songs-drum-play-view.test.mjs tests/characterization/songs-drum-play-layout.test.mjs`.

### Play view: guitar family, keyboard and chord songs

A Songs lesson on a guitar, bass, ukulele (any of them), mandolin or 5-string banjo shows a fretboard
right under the step title, full width on a phone: string 1 on top as on a tab, each string named by its number and the note it sounds in your
saved tuning with the capo on (drop D names string 6 D; with capo 2 it reads E, as Practice, the strip,
the tab and the chord words also name it), the nut on the left (on the right for a left-handed player:
the picture flipped left to right, as in Practice and How to play it, the names still reading left to
right), and only the frets the step needs (at most eight at a time). Under a capo the frets behind it are dimmed and the fret numbers count from it,
as the tab does. On a 5-string banjo the short 5th string starts at the 5th fret (a dotted line runs to
it) and is only ever played open; the board always reaches that fret. Practice's fretboard and How
to play it draw it the same way (`tests/characterization/banjo-fifth-string.test.mjs`). What to play now is
one filled dot per note at the string and fret the tab chose, with the fret number inside (never every
place that gives the pitch); an open string is a ring left of the nut marked 0; in a chord, a string
left out has an X at the nut. What comes next has a dashed ring and the word "next"; one fret from the
note being played the ring shrinks so the two never overlap. A step that ranges wider than the screen
starts on the frets its first notes need and moves its window only when the next note would fall
outside it. During a try the note played last gets its mark on its dot (a neutral "Heard" ring until
the try ends, as in the row of marks; a wrong note is marked on the dot being asked for). On an untimed
"Play the notes, any speed" step the dot moves on each right note during a try (a wrong note leaves it
waiting, as the judge reads it). On a
microphone one line says that it hears the note, not the string, so the same note on another string
also counts.

A keyboard lesson shows a strip of keys around the step's notes: the keys to play now are filled inside
a solid outline (with R or L on them when the song has two hands), the next ones have a dashed outline
and the word "next" above; the "Right hand: 3 2 1" finger line stays under it. A key still held from an
earlier note (a left-hand note under a moving right hand) stays lit, paler, with the word "hold" above.
During a try the key played last carries its mark, and the untimed in-order step moves on each right note,
as on the fretboard.

The strip under the picture names every block: for the guitar family one row per string (string 1 on
top, for either hand) with the fret on each block, an open string's 0
in a ring; for the keyboard each block's letter, spelled as the staff spells it, and its hand when the
song has two. It is taller on a phone. **Show: Picture / Sheet music / Both** works as on the drums:
Sheet music is the staff and, for the guitar family, the tab, now drawn sharp with 16-pixel fret numbers,
the notes spread across the width by time, each string's letter at the left and an open string's 0 in a
ring; while the music runs the tab boxes the notes being played (solid) and the next ones (dashed). A
note the arranger found no comfortable place for is left out of the fretboard, the strip and the tab
alike, and counted in the tab's spoken label.

A chord song (strum-along) shows a chord box for each chord, in the order they come: strings low to
high from the left (from the right for a left-handed player, the base fret then on the right too),
four frets, a dot per fretted string, O above a
string played open, X above one not played, and the base fret beside a shape away from the nut. The box
of the chord being strummed has a solid frame, the next one a dashed frame and the word "next"; they
follow **Play it**, **Watch and listen** and a timed try. The shapes in words stay for screen readers. A
keyboard's chord song keeps the words only (no box). The shapes follow your capo and tuning: with capo 2
a sounding A is fingered as a G shape (frets counted from the capo), and drop D gives drop-D shapes;
every shape uses only notes of the chord, the root lowest on a guitar, no muted string above the lowest
one played, within five frets. A ukulele (and a banjo) gets the standard shapes with every string played
where it can be (C 0003, G 0232, F 2010, Am 2000). During a try the strum row lights the strum on the
same clock as the boxes; what comes next is the box's "next" tag and the screen reader's line, not a
separate "Next:" row.

All of these read the step's one cue list, so the picture, the tab, the strip and the chord boxes cannot
name a different string, fret, key or chord from each other or from the judge; each stamps what it drew
and the same guard as the drums takes the targets off if one ever disagrees. Check shows none of it. A
rhythm step ("Clap the rhythm") shows no fretboard, keyboard, tab, finger line or "How to play this", and
its strip has one plain row. This is checked in a test browser only; nobody has played it on a real
guitar, bass, ukulele or keyboard yet, and no left-handed player has checked the flipped view on an
instrument.
Proof: `node --test tests/unit/play-layout.test.mjs tests/unit/cue-list-play-view.test.mjs
tests/unit/cue-follow.test.mjs tests/characterization/songs-strings-play-view.test.mjs
tests/characterization/songs-strings-play-layout.test.mjs tests/characterization/songs-strings-play-agree.test.mjs
tests/unit/play-view-fix2.test.mjs tests/characterization/songs-play-fix2.test.mjs`.

## Rhythm vocabulary

`src/core/rhythm.js` is a pure rhythm-notation module: cells (quarter, eighth pairs, rests, ties,
dotted-eighth-plus-sixteenth, eighth/quarter triplets, plus 3/4 and 6/8 patterns) expressed as exact
integer-tick durations, so triplets and swing are exact fractions rather than rounded beat offsets.
`buildPhrase`/`onsetsOf`/`validateBar` are unit-tested in isolation under `tests/unit/rhythm.test.mjs`.
Rhythm reading (`rhy`) gains eight further levels built on it, after the original ten-cell levels:
rests, ties, dotted-eighth figures, triplets, 3/4, 6/8, swing, and two-bar phrases.

The "Calibrate timing" button, on every instrument's option row (and Rhythm reading's), plays eight clicks and takes a tap on each: the tap pad,
the space bar or any letter key on Rhythm reading (the space bar elsewhere), or a note on a connected MIDI keyboard or drum-kit pad -- the same
inputs the exercises judge (`tests/characterization/calibrate-timing-every-instrument.test.mjs`). Songs and drills use the result. Each caught tap is counted on screen; four or more store the median
offset as the latency allowance every later tap is judged against. Counting stops at eight, and a tap closer than half a beat to the last counted one is
treated as a doubled hit and ignored (`tests/characterization/calibrate-cap.test.mjs`).

## Ear training

The Ear training screen (`src/core/ear/*`, wired in `src/ui/ear.js`) has ten listen-and-answer
exercises, each leveling up or down on its own: scale degrees, melodic dictation, dictation from
real song phrases (a 1-3 bar phrase pulled straight out of a starter song's melody -- which song
it was is only revealed after grading, never before), rhythm dictation, rhythms from songs (a bar,
two at higher levels, of a starter song's own note durations and rests, pitch dropped -- the song
title is shown up front, since this is a sight-reading drill rather than a by-ear one, and it
grades with rhythm dictation's own checker unchanged), chord progressions, scales and modes,
chord inversions, in-tune-or-not intonation discrimination, and sing-it-back. Song dictation and
song rhythm both draw only from the one-hand starter melodies (`starterMelodies`,
`src/song/starter/index.js`) -- a two-hand starter is never pulled apart into a monophonic phrase
or tapped-back rhythm.

Answers are always in words: a wrong answer and "Show me the answer" name the expected notes
(with octave, e.g. `C4, B3`) and count rhythms in beats (`1, 2, 4`) -- never MIDI numbers or
ticks. The note buttons here, and the Theory tonic and root lists, follow the Settings
note-naming and sharps/flats choice like the rest of the app.

## Find your own singing range

The Voice screen offers three fixed ranges (Lower/Middle/Higher voice) plus a fourth, "Find my
range," built from a short guided test rather than a guess. Press Connect, choose Voice, then
press "Find my range": sing your lowest comfortable note and hold it, press "Got it — now the
highest," sing your highest comfortable note and hold it, then press "Got it — done." The app
listens through the real pitch detector the whole time and shows exactly what it is hearing, so
nothing is assumed from the microphone being open alone. `src/instruments/how/voice-range.js`
turns the held notes into a range (dropping brief blips, then trimming statistical outliers
within each half, so the low end comes only from the low note and the high end only from the high one;
the low note still sounding just after the switch is not counted toward the high end),
picks the nearest voice type as a plain-language hint — never a diagnosis — and pulls a small
safety margin in from both ends before placing the exercises' tonic at the low end of that
margin-trimmed range. If what was sung is under an octave, the exercises still get a usable
tonic; the app says plainly that they will ask for a little more than was actually sung, rather
than silently clamping the top note down. The result is saved and offered again next time as "My
range (found by test)," alongside the three fixed choices, until the test is run again.

## Windows Store edition

`store/` packages the same built `dist/band-coach.html` into an unsigned Windows App Package
(`.appx`) with a thin Electron shell, built on GitHub Actions' `windows-latest` runner (this repo
has no Windows machine of its own, and the Microsoft Store re-signs whatever you submit for free,
so no paid signing certificate is needed). It's a separate `package.json` under `store/` — the
app itself gains no new dependency. See `store/README.md` for how to get your app's identity from
Partner Center, run the `store-package` workflow, and submit the resulting `.appx`.

To try the Windows app on your own PC, a manual `store-package` run also makes
`band-coach-windows-test.zip`: extract it and double-click **Install Band Coach test.cmd**. It
installs beside the Store app as "Band Coach Test" and needs nothing installed first
(`store/README.md`, "Trying the Windows app on your own PC").

## Phone copy

Band Coach is also published as an installable web app ("Add to Home Screen") at
`https://back-road-creative.github.io/band-coach/` — free GitHub Pages hosting from this same
repo, never `headlessmode.com`. It is **the same app**: `npm run pages` (`node build/build.mjs
--pages` → `dist/pages/`) takes the exact same release build as the desktop download and adds
only what installing and offline use need — a web app manifest, a service worker that
cache-first's the app shell, and a few icon sizes generated at build time (no image file is
committed, no dependency added; see `build/pages.mjs` and `build/pages/png.mjs`). It never
changes `dist/release/band-coach.html` or `dist/band-coach.html` — those stay the exact
zero-network, one-file downloads they've always been (`tests/build/pages.test.mjs` proves the
release file is byte-for-byte identical whether or not the pages edition is built).

It also writes `dist/pages/version.json` (`{ version, released, download }`) — the current
version, its release date and the download URL above — deliberately excluded from the service
worker's precache list so it always answers with the live version, never a cached one. This is
what lets a downloaded `band-coach.html`, which can never auto-update itself, ask whether it's
stale.

The service worker takes over a new version as soon as it installs, but an open page keeps
running the old code until it reloads. So the page watches for that hand-over and shows a short
bar under the rail, "A new version is ready. Reload when you finish practicing.", with a Reload
button (`src/core/update-watch.js`). It never interrupts practice: a hand-over during a session
waits until the session ends. A first install is not announced, and a downloaded copy
(no service worker under `file://`) never shows it.

When the browser offers to install the hosted copy (the `beforeinstallprompt` event, Chromium
browsers only), the page holds back the browser's own banner and shows an "Install Band Coach"
button at the foot of Settings instead (`src/core/install-offer.js`). Pressing it opens the
browser's install prompt once; the button goes away after that, or when the app is installed some
other way. Browsers that never offer it (Safari, Firefox, any downloaded copy) never show the button.

**iPhone microphone behaviour is unmeasured.** This edition has only been proven in headless
Chromium against a loopback test server (`tests/build/pages-offline.test.mjs`) — that it installs,
its service worker activates, and it renders after going offline. Whether Safari on an actual
iPhone grants and sustains microphone access the way this app expects is a separate, open
question; the plan's later phase tests that on real phones. Until then, don't tell a learner it
works on their phone — only that a phone copy exists to try.

`.github/workflows/pages.yml` deploys the site on a `v*` release tag push (that release becomes
the live copy) and on every push to `main` (see "Preview of main" below), using
`actions/upload-pages-artifact` and `actions/deploy-pages`. "Run workflow" on a tag redeploys
that tag; on a branch it deploys nothing. **One manual step the repo owner has to click once, that this workflow
cannot do for you:** Settings → Pages → Source: GitHub Actions.

### Preview of main

The next version can be tried on a phone before it is released, at
`https://back-road-creative.github.io/band-coach/preview/`. Every push to `main` whose `ci.yml`
run passes publishes the newest such commit there (`npm run preview`: `node build/build.mjs
--preview` → `dist/preview/`). It is the release build of `main` with three differences:

- A "PREVIEW: test copy, not the release" strip across the top of every screen, the page title
  "Band Coach Preview", and a footer naming the commit ("preview of main at `abc1234`").
- Its own data. It shares the live copy's web address, so it stores under its own names
  (`bcpreview.v1`, `bcpreview-songs`, `bcpreview-backings`, caches `bcpreview-pages-…`;
  `src/core/app-names.js`). Released copies erase and clean up only names starting
  `bandcoach`/`band-coach-pages-v`, so the live app's Erase all never touches the preview, and the
  preview's Erase all never touches the live app. Progress made in the preview does not carry over.
- No update check and no "new version is ready" bar. Its service worker asks the network first, so
  each load while online is the newest preview; offline it opens the last one it saw.

The live copy at `/band-coach/` is unchanged by a push to `main`: the workflow rebuilds the
release that is live now from its tag, checks that its page is the published `band-coach.html`
byte for byte and that every file equals what the live site serves, and keeps the live
`version.json` as served (`build/live-site.mjs`). Only a release tag changes the live copy.

#### Run sheet and test song

The preview, and only the preview, has a **Run sheet** button in its PREVIEW strip
([docs/real-use-run-sheet.md](docs/real-use-run-sheet.md)): the release's nine real-use rows on one
screen, for whoever runs them on real hardware.

- It shows the rows for the device it is open on (PC Chrome, a phone, or the Windows app; one tap
  switches), each with its step, what counts as a pass, Pass / Fail and a one-line note. Answers are
  kept in the preview's own storage (`bcpreview.runsheet`).
- A **Ready check** on top: the commit, the MIDI device and whether its pads are learned, the
  microphone, a headphones reminder, and the test song. Each line is green or says what to do.
- **Copy results** (and **Share results** where the browser has it) copies the text shown: each
  answered row under its exact name from `docs/required-real-use-rows.json`, Pass or Fail, the note
  and the date, with the commit, the browser and device, and for K3 the saved pad list and what the
  hi-hat pedal sent. `src/core/run-sheet.js` holds the rows and that text.
- **Load test song** (then **Open test song**, which opens it as a drum lesson) adds one song with a drum chart and its recording as the backing track:
  "Extraordinary", from Extraordinary by Tom McKenzie, CC BY 4.0 (AlbumDB,
  <https://zenodo.org/records/19683001>). The recording is not in the page. `npm run preview` writes it
  beside the page as `dist/preview/test-song/extraordinary.wav` (the album's stems summed to mono,
  32 kHz, 16-bit WAV, about 7 MB, made in Node with no outside tool) with `song.json`: the chart,
  the beats, the credit and the measured distance between the chart's kicks and snares and the drum
  stems. `build/test-song.mjs` reuses the copy the preview already publishes when this version of
  the code made it, and otherwise fetches only that song's stems from Zenodo by range requests,
  checked against `build/test-song.pin.json`. A song that cannot be fetched never fails the build:
  the preview is published without it and its Ready check says so. `BAND_COACH_TEST_SONG=off` skips
  it; `BAND_COACH_TEST_SONG_STEMS=<folder>` builds it from local stem files.
- `node build/build.mjs --test-app` writes the same page for a Windows **test** build:
  `dist/test-app/band-coach.html` and `dist/test-app/test-song/`, to sit side by side in the app's
  folder. Never use it for a Store submission.

None of this is in the released file: `src/app.js` mounts the Run sheet only under the preview
build flag, and `tests/release/run-sheet-excluded.test.mjs` fails if any of its code, words or the
test song's name reaches `dist/release/band-coach.html`. The timing check passes only when the mean
distance is under 30 ms and clearly better than hits placed at random would score (30 ms at this
tempo). On the real song (fetched from Zenodo by a `store-package` run, 2026-12-28; 7,311,404 bytes)
the chart's 119 kicks are 7.9 ms and its 88 snares 9.8 ms from the drums on average, the worst 27 ms.
A hit counts only when every mic on that drum has it: one snare stem has bursts of its own, which
first made 22 snare notes nobody played. The same runs open the Run sheet in the packaged Windows
test build, load the song and open it as a lesson (`store/scripts/check-test-song.mjs`). Hi-hat notes
come from the overheads, so a ride or crash shows as a hi-hat, and toms are left out. What has NOT
been checked: how the chart feels to play, and the Run sheet on a real phone.

## Releasing

The file a learner downloads is one page, built from `src/` in release mode: minified,
version-stamped, and stripped of the `window.__coach` debug hook. It's published at

```
https://github.com/Back-Road-Creative/band-coach/releases/latest/download/band-coach.html
```

To cut a release:

1. Bump `"version"` in `package.json` (and `package-lock.json`), add that version's one-line note to
   `docs/release-notes.json` (`"X.Y.Z": "..."`), and cut CHANGELOG's "Unreleased" into that version's
   section. Merging this to `main` changes nothing a learner sees: the live site is rebuilt from the
   last release's tag, and the preview of `main` never offers an update.
2. Rehearse: **Actions → release → Run workflow** on the commit. This dry run builds, runs the whole
   suite and the time alarm and publishes nothing. If the commit's `ci.yml` run or the acceptance
   record is not ready, it says in its summary what a tag would be refused for and carries on; a
   tag still stops there.
3. Record the candidate in [docs/release-acceptance-record.md](docs/release-acceptance-record.md), in
   a commit that changes only `docs/`: the candidate's sha, its automated rows, and the real-use
   rows (`node build/record-results.mjs <the Run sheet's copied results>` writes those).
4. Tag that commit `vX.Y.Z` (matching the version exactly) and push the tag.
5. Watch the `release-consistency` run (**Actions → release-consistency**); it starts once `release.yml`
   has finished for the tag and must pass.
6. File the manual Partner Center submission through the `Store submission for vX.Y.Z` issue that
   run opens.
7. Do the [five-minute human check](#before-announcing-a-release-a-five-minute-human-check) before
   announcing the release.

Before tagging, add that version's one-line plain-text note to `docs/release-notes.json` (`"X.Y.Z": "..."`). The Pages build copies it into `version.json`, and the Settings update check shows it under "What's new" to a learner whose copy is behind. A version with no entry simply shows no note.

`.github/workflows/release.yml` does the rest: it runs the full test suite plus the release gate
(`npm run gate` — builds `dist/release/band-coach.html` and drives it in headless Chromium to prove
zero network calls, zero console errors, the debug hook is gone, the version is stamped, and a note
played into a fake microphone is actually heard), then publishes that one file as `band-coach.html`
on the GitHub release, with a `band-coach.html.sha256` checksum file beside it and a signed build-provenance attestation for the file. The job fails the tag if it doesn't match `package.json`'s version, and fails
the gate if the file exceeds a 1 MB size budget. After publishing it downloads `band-coach.html`
back from the release, byte-compares it with the gate's file, checks the published checksum file against it, and re-runs the gate and the A01
first-visit journey on the downloaded copy (`BAND_COACH_HTML` points both at it). A failure there
fails the run, so pages.yml and store-package.yml ship nothing and the site is not notified; the
release itself is already public, so withdraw it as `docs/release-recovery.md` section 1 says.

release.yml, pages.yml and store-package.yml each only prove their own artifact built -- none of
them checks that the three still agree once the tag has finished rolling out.
`.github/workflows/release-consistency.yml` runs once `release.yml` has finished for the tag
(`workflow_run`, successful release runs only) and closes that gap. It used to fire on the tag push
itself and wait out the release with a five-minute retry budget; v1.8.0 and v1.9.0 both failed it
that way, seconds before the asset landed, so it no longer races the release at all. It cannot just
check that `releases/latest/download/band-coach.html` returns 200 -- a stale "latest" pointing at
the *previous* release also returns 200, which is exactly the failure this exists to catch. Instead
it looks up the release for the tag by name (the tag is the release run's `head_branch`), confirms
that release isn't a draft and has `band-coach.html` attached, and then confirms the
`releases/latest/download/` URL above actually redirects to that same tag's asset. It also retries
against the deployed Pages `version.json` (deployment lags the tag by a few minutes) until it
reports the new version, and opens a `Store submission for vX.Y.Z` issue so the manual Partner
Center submission step is tracked instead of relied on to be remembered. To re-run it by hand for a
tag: **Actions → release-consistency → Run workflow**, choosing the tag as the ref.

If a release turns out to be bad, [docs/release-recovery.md](docs/release-recovery.md) is the
runbook for withdrawing it (GitHub release, Pages copy, Store hold), what to tell learners, and
how they keep their progress while going back to a good file.

Once the GitHub release exists, `release.yml` also tells the Headless Mode marketing site
(`Back-Road-Creative/headlessmode`) that a new `band-coach` version shipped, so its own site can
update right away instead of only through its daily poll. That needs a fine-grained personal
access token in this repo's `HEADLESSMODE_DISPATCH_TOKEN` secret, scoped to
`Back-Road-Creative/headlessmode` only with `contents: write` (the `dispatches` API needs that
scope) and no access to any other repo. If the secret isn't set, the step just logs a warning and
skips itself — the release still succeeds, and the site's own daily poll picks the release up
within 24 hours regardless.

## Before announcing a release: a five-minute human check

Automated tests run headless and cannot plug in a real MIDI keyboard, play a real guitar into a
real microphone, or open a real (non-headless) browser. Before telling anyone a release is ready,
download the actual release file (`dist/release/band-coach.html`, or the one attached to the
GitHub release) and run through this by hand. Each step names what failure looks like — do not
mark a step passed just because nothing looked obviously wrong.

Steps 1, 5 and 6 are also run by the Windows lane
([docs/windows-lane.md](docs/windows-lane.md)), which opens the release file in a real
(non-headless) Chrome on Windows with a fresh profile and extensions off. When the release record
names a passing Windows-lane run on this exact file (the same sha256), skip those three; otherwise
do them by hand. Steps 2, 3, 4, 7 and 8 need real hardware and a person every time.

Before a build reaches the person doing the hand check, an agent has already run the automated
release tests and the Windows lane on the exact staged file (its sha256 is recorded beside it in
`band-coach.html.evidence.json`), so the hand check covers only the steps that need real hardware:
2, 3, 4, 7 and 8.

1. **Open the file (30s).** Double-click it. **Fail** if the page does not load, or the browser
   console (F12) shows red errors. *Skip when the record has a passing Windows-lane run for
   this file.*
2. **MIDI keyboard, if you have one (3 min).** Pick "Keyboard", plug the keyboard in, press "Set up
   input", then "Connect MIDI". The status line should change to "*device name* found. Press any
   key on it." — this only means the app opened the port, not that it has heard anything yet. Press
   a key on the keyboard. **Pass** only once the status line changes to "*device name* is working."
   and the small dot beside the status line blinks on every key press. **Fail** if the status line
   stays on "found. Press any key on it." after you have pressed several keys (the app opened the
   device but the keyboard's notes are not reaching it), or if it says "Another program may be
   using this keyboard" and pressing keys still produces no blink (close other apps and press
   Connect again). Open "MIDI details" and confirm your keyboard is listed, with either "opened."
   or "open failed … but it is sending messages anyway." — "open failed" with nothing arriving is a
   fail. Then press "Start" and play the note the exercise asks for. **Fail** unless it is marked
   right. Wait for the next exercise to appear, then play a wrong note. **Fail** unless it gets a
   "That was …, the note is …" line naming the key you pressed. Next, note the level you are on and
   press "Skip ahead" (or "Make it easier", if you are already past it) until the line names "Hands
   together: matching rhythms". Press the two keys it asks for together and hold them: the app
   answers "Good. Now in time: let go, then press both keys at the same moment and let go
   together." That first press is practice and is not marked. Let go, then press both keys at the
   same moment and let go of both together. **Fail** unless that press is marked right. On the next
   pair, do the same practice press, then in the timed press let one hand go half a second early.
   **Fail** unless it is marked wrong with a reason ending "Let go together." Press "Make it
   easier" or "Skip ahead" until you are back at the level number you noted (a jump does not bring
   back the progress you had on that level). Last, unplug the
   keyboard: the status line should say "No MIDI device is plugged in." (if it says something else,
   write that in the record). Plug it back in and, without reloading or pressing Connect, press a
   few keys. **Fail** unless the dot blinks on every key press and the status line reads "*device
   name* is working." No physical keyboard on hand? Note that as untested for this release rather
   than skipping it silently.
3. **Microphone instrument, e.g. guitar (2 min).** Pick guitar (or your instrument), press "Set up
   input", then "Connect microphone", and allow access. Press "Check my microphone", count to two
   in silence, then pluck a string once. **Fail** unless the line beside the button then says "I
   heard playing during the check, so nothing was changed. Try again in silence." Press "Check my
   microphone" again and stay quiet while the line beside the button says "Listening for 3 seconds
   — stay quiet…". **Fail** if it then says "Could not get a reading from the microphone". Then
   press Start and, with the exercise running, play the note it asks for softly, play a wrong note, pluck the right
   note several times quickly, let a note ring out, and stay silent for ten seconds. **Pass** if
   every pluck gets exactly one response on screen, the wrong note gets a "That was …, the note is
   …" line naming what you played, and nothing responds while you are silent (the exercise moving
   on after its time limit is fine). **Fail** if the small input-level meter never moves while you
   play, a clearly played, in-tune note gets no response, a single pluck gets two responses as it
   rings out, or something responds while you are silent. Write every false response and every
   missed note in the release record.
4. **Tuner — the exact bug this checklist exists for (1 min).** Switch to Tuner (the microphone
   stays connected from step 3; if the status line does not say "Listening through your
   microphone.", press "Set up input", then "Connect microphone"), pick your instrument, and pluck
   one open string once (do not keep replaying it). Watch the reading after the string starts to
   decay. **Pass** only if the needle/reading stays on screen through the decay and the string
   turns green ("in tune") if it was in tune, without you having to pluck it again to keep the
   reading alive. **Fail** if the reading disappears or resets to "play a note" while the string is
   still ringing out.
5. **Progress survives a reload (1 min).** Play a couple of exercises so something is recorded,
   reload the page (F5), and open the same instrument again. **Pass** if your recent result is
   still there. **Fail** if progress is back to zero. (Reminder: this only works from the exact
   same file path/location each time — see "Backups" above.) *Skip when the record has a
   passing Windows-lane run for this file.*
6. **Check for updates (30s).** Open the Settings screen and press "Check for updates". It is the
   one feature that goes online, and it goes online only when you press its button; the release
   file loads nothing else on its own. It is made from a
   `file://` page, so nothing in the automated suite can stand in for it — the unit tests inject a
   fake fetch and the browser tests run a dev build, which the button deliberately refuses to
   check. **Pass** if it answers "You're running the latest version (*x.y.z*)." with the version
   you just released. **Fail** if it says "Couldn't reach the update server." (the deployed
   `version.json` is missing or blocked — the release-consistency workflow should have caught that,
   so check it), if it names a version other than the one you released, or if it still says
   "Checking…" after a few seconds. If it reports "This is a development build", you are testing
   the wrong file: use the one attached to the GitHub release, not `dist/band-coach.html`.
   The Windows lane, which runs outside that suite, presses it in the release file itself. *Skip
   when the record has a passing Windows-lane run for this file.*
7. **Drum kit, if you have one (1 min).** Pick "Drum kit" and connect the kit the way you really
   play it: an electronic kit over MIDI (press "Set up input", then "Connect MIDI"), or acoustic
   drums through the microphone (unplug every MIDI device first, the step-2 keyboard included, then
   press "Set up input", then "Connect MIDI": with no MIDI device plugged in, it listens through
   the microphone). Press "Start" and play the pieces the exercise asks for. **Pass** if every
   drawn piece carries its name ("Kick", "Snare", "Hi-hat" and so on) and hits on the piece asked
   for are marked right. **Fail** if a piece has no name or a correct hit is not marked. The
   microphone can tell only kick, snare and hi-hat apart, so write which route you used in the
   record: a pass on the computer keys or the microphone is not an electronic-kit pass.
   With an electronic kit, also fill in the per-pad table in [docs/hand-test.md](docs/hand-test.md),
   which the lane's kit check does as you hit each pad: a snare that reads "High tom" fails this step.
8. **Phone, if you have one (1 min).** Once this release's tag has deployed the phone copy (see
   "Phone copy" above), open it on the phone, pick an instrument, press "Start" and play a few notes
   on the screen. **Pass** if you can tap each key or pad the exercise asks for without hitting its
   neighbour, read the labels without zooming, and stop with "Pause" or "End session" without
   hunting for it. **Fail** if any of that needs zooming, scrolling sideways or a second try. Write
   the phone model in the record.

[docs/hand-test.md](docs/hand-test.md) is the sheet to fill in: one row per person-only step, a
per-pad drum kit table, and what to send back (the filled tables, the copy tested, the file's
sha256). Paste it into the record's Manual row.

Total, adding up the estimates above (none has been timed yet): about 10 minutes with
every step by hand, about 8 minutes when a passing Windows-lane run on this file covers
steps 1, 5 and 6, less for any hardware you don't have. Write the time you actually took in the
record. The check keeps its original name; its steps have grown since.

The result of that check, together with the commit and artifact hashes, the scope, the automated
pass line and the open items, goes in [docs/release-acceptance-record.md](docs/release-acceptance-record.md):
one section per candidate, signed by whoever ran it. Its D2/E9 ledger lists, per device and
accessibility dimension, which tests cover it in headless Chromium and which still need a person
on a real device. A PR merge is an engineering hand-off; an unsigned record is a draft, not a
release.

Every candidate also carries the rows listed in `docs/required-real-use-rows.json` (backing track
in real Chrome, a real kit along a backing track, real guitar strum-along, and the hand check), each
with a result from a real run (`docs/hand-test.md` section 2b). `build/check-acceptance-record.mjs`
refuses the release when one is missing, open, or marked device-only.

## Browser and device support — what has actually been tested

- **Headless Chromium, via this repo's automated test suite** (`tests/characterization/`,
  `tests/release/gate.test.mjs`): tested continuously, every commit. This is what CI proves.
- **A real, windowed Chrome or Edge browser:** untested by CI. The Windows lane
  ([docs/windows-lane.md](docs/windows-lane.md)), started by hand, outside CI, opens the release
  file in a real (non-headless) Chrome on Windows for steps 1, 5 and 6 of the human check above;
  Edge is still exercised only when someone runs the whole check in it. Chrome and Edge do provide
  Web MIDI (`navigator.requestMIDIAccess`), but a browser providing the API is not the same as a
  given keyboard working — a real keyboard silently delivering no notes in Chrome is precisely the
  failure that prompted this checklist, and no lane can press its keys. Run step 2.
- **Firefox (desktop):** untested here. Firefox has supported Web MIDI since version 108
  (December 2022), but unlike Chrome it does not use an inline permission dialog: the first
  `requestMIDIAccess()` call asks you to install a generated Site Permission Add-On. If you decline
  it, the app shows a MIDI-refused message (which one depends on the error Firefox returns; unverified; see `connectMidi()` in `src/app.js`). Nobody has confirmed that flow, or
  the microphone path, end-to-end in Firefox.
- **Safari (desktop and iOS):** untested, and Web MIDI is not available — the app detects the
  missing API and says so, falling back to on-screen keys, computer-keyboard keys and the
  microphone rather than failing silently (`src/app.js`, the `navigator.requestMIDIAccess` check). That fallback has not been confirmed
  by hand in Safari.
- **Phone-sized windows, emulated only** (`tests/release/acceptance-phone-practice.test.mjs` for
  sizes and fit, `tests/release/acceptance-phone-practice-taps.test.mjs` for the taps: headless
  Chromium set to a phone's width, pixel density and touch input, not a phone): the drawn keyboard
  and drum kit are tapped at 320x568, 390x844, 844x390 and 640x400 and measured. Every key and kit
  piece is held to 24 CSS pixels (axe-core's own target-size rule, which lets a smaller target pass
  if its centre is 12 px from every other target and 24 px from other small ones); 44 px is a goal,
  measured and not required. While a session runs, the playing surface, the feedback line and End
  session (with the objective, on a narrow window) are on one screen at: 320x568: keyboard one
  scroll position, drum kit one scroll position; 390x844: keyboard no scrolling after Start, drum
  kit no scrolling after Start (the feedback shows over the level card, so no slot is held under it); 844x390: keyboard no scrolling after Start, drum kit no scrolling after Start;
  640x400: keyboard one scroll position, drum kit one scroll position. (On a screen 600 px tall or less the
  tagline is hidden and the menu is one row; on a phone (600 px wide or less) the title is small, the tagline goes once an instrument is chosen, the menu is one row from 381 px wide, and the menu buttons and Set up input are 44 px tall, so an open song's lesson title sits in the top third of a 390x844 screen (`tests/characterization/phone-header-compact.test.mjs`; desktop is unchanged); and on a
  wide short screen the playing surface sits beside Start/End and the feedback. All of it returns at End.) A fretted or microphone
  instrument (guitar) is held to the same screen at 390x844 only, in
  `tests/release/acceptance-phone-fit-mic-fretted.test.mjs`: after Start, the prompt and the whole
  drawing are on the first screen with no scrolling, with "Set up input" open or shut ("How to play
  this" and the input level move below the drawing; the other sizes are not measured for it). Misses the layout cannot fix
  are recorded in the sizes file as `todo` rows and need a change to the drawing code: at 320x568 the
  black keys are 20 px tall. Real phones
  are untested: do not tell a learner it works on theirs.
- **iPhone/iPad (the "Phone copy" edition):** unmeasured — see "Phone copy" above. Do not tell a
  learner it works on their phone.
- **Real MIDI keyboards, real electronic drum kits, real instruments through a real microphone:**
  untested beyond whichever specific hardware someone last ran the checklist above on — never
  claim broader hardware coverage than that.

Contributing to the code: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Apache-2.0 — see `LICENSE`.
