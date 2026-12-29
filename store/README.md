# Band Coach — Windows Store edition

A thin Electron desktop shell around the exact same one-file app the browser build ships
(`../dist/band-coach.html` or `../dist/release/band-coach.html`). Nothing here changes the app —
`src/`, `build/` and the root `package.json` are untouched. This folder has its own
`package.json` so `electron` and `electron-builder` never become dependencies of the app itself.

`electron` and `electron-builder` are pinned to exact versions (no `^`/`~`) in `package.json`, and
`tests/unit/store-shell.test.mjs` checks that `package-lock.json` resolves to those same versions.
Bump a pin by changing `package.json` and the lockfile together; the test needs no edit.

**`package.json`'s `description` here is published, not internal.** electron-builder copies it
verbatim into the appx manifest, so it is the sentence a shopper reads in the Microsoft Store
listing — write it for them, not for whoever maintains this folder. The developer explanation is
this page. `tests/unit/store-listing-description.test.mjs` fails the suite if maintainer jargon
gets back into it. The `version` next to it is likewise overwritten at packaging time from the
app's own release version (`scripts/apply-identity.mjs`); bumping it here does nothing.

The Microsoft Store re-signs whatever `.msix`/`.appx` you submit, for free. So this shell is built
**unsigned** here and signed by the Store when you upload it — no paid code-signing certificate,
no paid CI, no paid services anywhere in this path.

## What's here

- `main.js` — one `BrowserWindow` loading the bundled app via `loadFile`. Single-instance lock.
  `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Denies all navigation and
  `window.open` away from the app file. Blocks every network request (`session.webRequest`) —
  only `file:`/`blob:`/`data:` are allowed, so the app stays visibly offline. Permission handler
  grants only `media` (microphone) and MIDI (`midi`, `midiSysex`), denies everything else — see
  "Permission decision" below. Menu: Quit, Reload, Toggle Full Screen, About.
- `lib/permission-policy.js` — the pure allow/deny decision for `getUserMedia`/Web MIDI requests
  (no Electron import; see "Permission decision" below).
- `preload.js` — marks `<html>` as the Store shell (`data-shell="store"`) and exposes one bridge,
  `window.bandCoachSeparator` (three calls; see "Separation" below). Nothing else goes through
  `contextBridge`, and `ipcRenderer` itself is never exposed.
- `separator-worker.js`, `lib/separator-service.js`, `lib/separate/*.js` — the separator
  ("mute a part of any song"); see "Separation" below.
- `NOTICE` — third-party attributions (the ported STFT code, the Spleeter models, ONNX Runtime).
  Shipped in the package next to the models (`resources/NOTICE`).
- `electron-builder.json` — the `appx` packaging config. Identity fields
  (`identityName`/`publisher`/`publisherDisplayName`) are **safe placeholders**
  (`PLACEHOLDER.BandCoach` / `CN=PLACEHOLDER` / `PLACEHOLDER PUBLISHER`); real values come from
  environment variables (below), never hard-coded here. Its `files` list is an **allow-list**:
  app-builder-lib adds the default `**/*` only when `files` is empty or all-ignores
  (`node_modules/app-builder-lib/out/fileMatcher.js`, "add default patterns"), so anything
  `main.js` requires that is not on it is left out of `app.asar` and the packaged app dies at
  launch with "A JavaScript error occurred in the main process". That is how v1.3.0–v1.6.0
  shipped: `lib/permission-policy.js` came in PR #20 without a `files` entry, and the Store's
  certification run (policy 10.1.2.10, 2026-09-23) was the first launch of the packaged app.
  `tests/unit/store-shell.test.mjs` now walks `main.js`'s local `require`s and fails if any is
  not matched by `files`.
- `scripts/prepare-app.mjs` — stages the built app into `store/app/band-coach.html`, preferring
  `../dist/release/band-coach.html` and falling back to `../dist/band-coach.html`. With
  `--require-release` (what `dist:appx:submission` passes) the plain build is refused, so a
  Store package can only ever carry the release file.
- `scripts/apply-identity.mjs` — overlays `BC_IDENTITY_NAME` / `BC_PUBLISHER` /
  `BC_PUBLISHER_DISPLAY_NAME` from the environment onto the placeholder config, writing
  `electron-builder.generated.json` (gitignored). electron-builder's AppX target does **not**
  expand `${env.X}` macros in these fields itself (verified against
  `node_modules/app-builder-lib/out/targets/AppxTarget.js` — it copies `appx.*` straight out of
  the resolved config with no substitution, unlike artifact-name patterns), so this script does
  the substitution before electron-builder ever reads the config. With `--require-identity` (or
  `BC_REQUIRE_IDENTITY=1`), it refuses (non-zero exit, naming the missing env vars) to write a
  config that still has any placeholder field — see "Building a Store submission package" below.
  It also stamps the manifest's version — see "Where the appx version comes from" below.
- `scripts/generate-icons.mjs` — draws the Store logo PNGs with a hand-rolled PNG encoder
  (`node:zlib` only, no image library) into `build-resources/appx/`. The mark is a five-bar level
  meter in the app's own palette: bars on the `#1c1c1c` the tile already declares as its
  `BackgroundColor`, centre bar in the `#5be08a` the tuner uses for "in tune". Rerun it with
  `npm run generate-icons` after changing the drawing; the output is committed.

  These were solid `#2563EB` rectangles until 2026-09-20 — one distinct pixel value per file —
  and shipped that way into a real package, because a flat PNG is a valid PNG and nothing checked.
  `tests/unit/store-icons.test.mjs` now fails if any slot is a single flat colour, is effectively
  empty or solid, is the wrong size, or if the 44×44 mark smears into fewer than five bars. It
  checks the committed files and the generator separately, so hand-drawn replacements are fine —
  swap the PNGs in and the same gate still holds them to being real images. Required sizes:
  - `StoreLogo.png` — 50×50
  - `Square44x44Logo.png` — 44×44
  - `Square150x150Logo.png` — 150×150
  - `Wide310x150Logo.png` — 310×150

  electron-builder falls back to generic Electron sample art for these four if nothing is
  provided, so they're the ones that matter for a real submission. Optional slots the Store
  accepts but electron-builder does not require (add your own art to `build-resources/appx/` at
  these sizes if you want them): `Square71x71Logo.png` (71×71), `Square310x310Logo.png`
  (310×310), `SplashScreen.png` (620×300), `BadgeLogo.png` (24×24).

## Capabilities — what was checked, and what's NOT declared

`electron-builder.json`'s `appx.capabilities` is `["microphone"]` only. Verified against
`node_modules/app-builder-lib/out/targets/AppxCapabilities.js` and `AppxTarget.js`:

- `internetClient` is **not** declared, and electron-builder never adds it automatically — it
  only appears if you list it in `appx.capabilities`. Since we don't, the manifest ships with no
  network capability at all, matching "must visibly not phone home."
- `runFullTrust` is added by electron-builder **unconditionally** for every AppX target
  (`capSet.add("runFullTrust")` in `AppxTarget.js`) — this is required for any Electron-based
  desktop-bridge app and isn't something this config can remove.
- There is **no MIDI capability in electron-builder's AppX capability list at all** — its
  `CAPABILITY_MAP` (device/uap/uap6/uap7/common/mobile/rescap) has no `midi` entry of any kind.
  Chromium's Web MIDI implementation talks to the system MIDI service directly and isn't gated by
  a UWP/AppX capability declaration the way the microphone is, so there's nothing to add here —
  MIDI access should work in the packaged app without a manifest capability. The launch check asks
  for MIDI on the packaged exe on the Windows runner, which proves the grant; a real device through
  the packaged app still has not been verified (see "Not verified" below).

## Where the appx version comes from

The manifest's `Identity/@Version` is **never** `store/package.json`'s own `"version"` field —
that's the Electron shell's private version, nobody ever bumps it, and for a long time every
`store-package` run silently stamped every appx `0.1.0.0` forever. The Microsoft Store accepts one
submission per version and rejects every later one at the same version as a duplicate, so that bug
meant the *second* real release ever uploaded would have failed with no test catching it.

The version stamped on the appx is now derived from the repo-root `package.json`'s own
`"version"` — the same version that's about to be released as the browser build — via
`apply-identity.mjs`, which sets `config.extraMetadata.version` in the generated config. That field
is not decorative: electron-builder deep-merges `config.extraMetadata` onto the packaged app's
`package.json` metadata before building its internal `AppInfo`
(`node_modules/app-builder-lib/out/packager.js:277`,
`deepAssign(this._metadata, configuration.extraMetadata)`), and `AppInfo`'s `version` field is what
`AppxTarget.js`'s `"version"` macro case reads via `appInfo.getVersionInWeirdWindowsForm(...)`
(`node_modules/app-builder-lib/out/targets/AppxTarget.js:191-192`) to produce the manifest's
`Version` string.

AppX identities require **exactly four** numeric parts (`major.minor.patch.revision`); the repo's
version is three-part semver (e.g. `1.3.0`). The Store reserves the fourth part for itself and
requires it to be `0` on every upload, so `apply-identity.mjs` always pads with `.0` — `1.3.0`
becomes `1.3.0.0` — and forces the fourth part to `0` even if the source version somehow already
had one, rather than trusting it. If the root version is missing or unparseable, the script throws
instead of falling back to anything (that silent-fallback shape is exactly how the `0.1.0.0` bug
went unnoticed) — see `computeAppxVersion`/`readRootPackageVersion` in `scripts/apply-identity.mjs`
and `tests/unit/store-apply-identity.test.mjs`.

**Bumping the appx's Store version means bumping the app's own release version** (the repo-root
`package.json`) — nothing in this folder needs to change. This has only been verified at the
config level on Linux (see "What was NOT verified here"); the manifest itself is only provable by
a `store-package` CI run on Windows.

## Permission decision

`getUserMedia` (microphone) and `requestMIDIAccess` (MIDI, without SysEx) only work if Electron's
session grants them. The allow/deny decision lives in `lib/permission-policy.js` — a small pure
function with no Electron import, `isAllowed({ permission, requestingOrigin, requestingUrl,
webContentsUrl, appFileUrl })` — unit-tested standalone at
`tests/unit/store-permission-policy.test.mjs` (`node --test`, no Electron required). `main.js`
calls it from both `session.setPermissionRequestHandler` and `session.setPermissionCheckHandler`,
passing every identifying argument Electron gives those handlers.

It allows a request only when:

- `permission` is exactly `media`, `midi` or `midiSysex` (never a wildcard, never any other
  permission Electron might ask about — geolocation, notifications, clipboard, etc.), and
- at least one of `requestingUrl` (from the handler's `details` object) or `webContentsUrl`
  (`webContents.getURL()`) is present, parses as a `file:` URL, and its host+path exactly match
  the app's own `band-coach.html` file — and if BOTH are present, they must agree.

It never trusts `requestingOrigin` alone. Per Electron's docs
(https://www.electronjs.org/docs/latest/api/session#sessetpermissioncheckhandlerhandler,
`electron` pinned in `package.json`), `setPermissionCheckHandler`'s third argument is
"The origin URL of the permission check", and both handlers can additionally receive a `details`
object whose `requestingUrl` is "The last URL the requesting frame loaded." The docs do not say how
Chromium serializes an *origin* for a `file://` page specifically (it can plausibly come through as
the literal file URL, a bare `file://`/`file:///`, or the opaque string `"null"` — origins for
non-http(s) schemes are not standardized the way http(s) origins are). Rather than guess which form
applies on Windows, `requestingOrigin` is used only as a defense-in-depth veto — a request whose
origin is unambiguously remote (`http:`/`https:`/`ws:`/`wss:`/`ftp:`) is denied immediately, even if
a URL field were somehow spoofed to match — while the actual allow decision always requires a
provable full-URL match via `requestingUrl`/`webContentsUrl`. If neither URL field is present, the
request is denied (fail closed), never granted on origin comparison alone.

**Unverified:** whether Electron 44 on Windows ever reports `requestingUrl`/`webContentsUrl` as
empty/undefined for a legitimate in-app `getUserMedia()`/`requestMIDIAccess()` call from the loaded
`file://` page (which would make this handler wrongly deny a real request, i.e. fail safe but
break the feature) — this can only be confirmed by running the packaged app on Windows and watching
whether the mic/MIDI prompt behaves as the browser build does. See "What was NOT verified here".

`midiSysex` has to be allowed even though the app never uses SysEx. Electron 45 / Chromium 156
reports a plain `requestMIDIAccess()` to the request handler under that name and no other (measured
against the real binary, 2026-11-02). v1.11.0 (#567) took it off the list and the app answered every
Connect with "the answer was no", with no prompt anywhere. Electron shows no permission box, so this
handler is the only answer the page ever gets. `--smoke-test` now makes that call on the packaged
exe and exits 6 if it is refused, so `store-package` fails before upload if this breaks again.

## Separation: mute a part of any song (Gap 1)

The page hands the shell a song's samples and gets back the song without the parts the player
muted (drums, bass, vocals and/or other), plus, if asked, what was taken out. It runs fully
offline, on the CPU, in an Electron **utility process**, so the page stays on `file://`, in the
sandbox, with the network block, permission handler and fuses unchanged.

### The bridge (`preload.js`)

`window.bandCoachSeparator` has exactly three calls:

| Call | Answer |
|---|---|
| `start({ left, right, sampleRate: 44100, mute: [...], wantMuted })` | `Promise` of `{ ok: true, left, right, muted }` or `{ ok: false, code }` |
| `cancel()` | `Promise` of `{ ok: true }`; the running job then answers `cancelled` |
| `onProgress(fn)` | an unsubscribe function; `fn` gets `{ done, total }` (splits of about 11.9 s) |

`left`/`right` are `Float32Array` samples at 44100 Hz; `mute` is one to three distinct names from
`drums`, `bass`, `vocals`, `other`; `wantMuted` is a boolean. The answer's `left`/`right` are the
kept part as `Float32Array`s of the same length, and `muted` is `{ left, right }` or `null` when
`wantMuted` is false. `code` is one of `busy`, `too-long`, `bad-input`, `cancelled`,
`model-missing`, `model-hash`, `failed`. No file paths cross the bridge, and there is no other API.

### What main checks (never trusting the page)

`main.js` answers `separator:start` / `separator:cancel` only from the app's own page
(`event.senderFrame.url` must be the app file). `lib/separate/gate.js` then refuses anything but a
plain object with exactly those five keys, two equal-length `Float32Array`s of 1 to
12 × 60 × 44100 samples (`too-long` past that), all finite, `sampleRate` 44100, a valid `mute`
list and a boolean `wantMuted` (`bad-input` otherwise: strings, paths, plain arrays, other typed
arrays, extra keys). One job runs at a time (`busy`). The utility process is forked on the first
job that passes, and again if it dies (that job answers `failed`). The model directory is main's
own: `resources/models` when packaged, `store/models` in development.

### The worker and the engine

`separator-worker.js` reads each model file once, checks the bytes against its pinned SHA-256
(`lib/separate/models.js`) and only then loads them, so nothing can be swapped between the check and
the load (`model-missing`, `model-hash`). It loads the four `onnxruntime-node` sessions on the CPU
provider once and keeps them. Audio crosses `process.parentPort` as `ArrayBuffer`s (Electron
structured-clones them; `utilityProcess` transfers only message ports).

`lib/separate/` is pure (no Electron, no onnxruntime): `stft.js` is a port of the pinned
pipeline's `stft.py` (periodic Hann 4096, hop 1024, 3072 samples of padding, least-squares
overlap-add inverse; `istft(stft(x))` matches `x` to 1e-9). `pipeline.js` runs the model contract
of `separate.py`/`separate4.py` (input `x`, output `y`, float32 `[2, splits, 512, 1024]`, the
magnitude of the first 1024 of 2049 bins) one 512-frame split at a time, so a 12-minute song never
holds its whole complex spectrogram. Masks are Spleeter's ratio masks (exponent 2, EPS 1e-10),
extended above bin 1024 with each frame's mean ("average", `separate4.py`'s default). The kept
part uses `1 − sum(muted masks)`, so kept + muted is the input (the null test).

### Models and licences

- **Models:** Deezer's Spleeter 4stems, as fp16 ONNX from
  [Best-Practice/spleeter-4stems-onnx](https://huggingface.co/Best-Practice/spleeter-4stems-onnx)
  at revision `486643021f18a4d057d282fff1d11b89a30e9887`, about 20 MB each. Spleeter's code and
  pre-trained models are MIT, Copyright (c) 2019-present Deezer SA (Deezer's JOSS paper says the
  pre-trained models are MIT too; see `NOTICE`). Pinned SHA-256s are in `lib/separate/models.js`.
  `node scripts/fetch-models.mjs` downloads them into `store/models/` (gitignored) and fails on a
  mismatch; they ship as `extraResources`, outside the asar.
- **Pipeline:** the ONNX packaging and the STFT/mask pipeline are Apache-2.0, from
  [madewith-bestpractice/spleeter-4stems-onnx](https://github.com/madewith-bestpractice/spleeter-4stems-onnx)
  at `f59d8480fbf5e5bb20dece0cb1eab02adb725af2` (Copyright 2026 Brendan Fitzpatrick). `stft.js`
  is a port of its `stft.py`, attributed in `NOTICE` with the changes made.
- **Runtime:** `onnxruntime-node` 1.31.1 (MIT, Microsoft), exact-pinned in `package.json`. It is
  an N-API addon (`bin/napi-v6`), so it is not tied to Electron's Node ABI. Its binaries are
  unpacked from the asar (`asarUnpack`), and the `files` list drops its linux, darwin and win32/arm64
  binaries, so only win32/x64 ships. electron-builder also drops `.dll` files from `node_modules` when
  it builds for a non-Windows target (`getNodeModuleExcludedExts` in
  `node_modules/app-builder-lib/out/util/appFileCopier.js`), so a Linux trial build is not a guide to
  what the Windows package carries.
- **Windows DLLs (after Gap 1):** `onnxruntime.dll` and `onnxruntime_binding.node` import the Visual
  C++ runtime (`MSVCP140*.dll`, `VCRUNTIME140*.dll`), and Electron ships none (its exe imports no C++
  runtime; checked on electron-v45.5.0-win32-x64.zip). The package job copies the redistributable
  runtime (the redist `Microsoft.VC*.CRT` folder, found with vswhere) next to onnxruntime, so the separator loads on a
  PC without the VC++ Redistributable (`NOTICE`). `DirectML.dll` is delay-loaded by `onnxruntime.dll`
  (only for the DirectML provider) and `dxcompiler.dll` is not imported, so both (~36 MB) are left
  out. Import tables read with pefile from the onnxruntime-node 1.31.1 package. A step after packaging
  fails if a runtime file is missing or a left-out DLL is present.
- **A full-length job on Windows:** the launch check (`--smoke-test`) also runs a 12-minute song (the
  gate's longest) through the packaged app and samples the working set of every app process
  (`app.getAppMetrics()`); it fails (exit 8) if the job fails, comes back short, or the peak passes
  `LONG_PEAK_MB_CEILING` in `lib/smoke.js` (4,800 MB). First measurement on the GitHub Windows runner: a
  12-minute song in 28.5 s, 3,183 MB peak across all app processes.

### Utility process and the `runAsNode` fuse

`electronFuses.runAsNode` stays `false`. Electron's fuse documentation
(https://www.electronjs.org/docs/latest/tutorial/fuses, "runAsNode") says the fuse controls whether
`ELECTRON_RUN_AS_NODE` is respected, that with it disabled `child_process.fork` throws, and points to
Utility Processes as the replacement for a standalone Node.js process. The `utilityProcess` API
page (https://www.electronjs.org/docs/latest/api/utility-process) describes `utilityProcess.fork` as a
child process with Node.js and message ports enabled. Neither page mentions asar or native modules,
so those were checked by running a packaged build (below).

### CI checks

- `store-package.yml`, job `separation-known-answer` (ubuntu): fetches the pinned models, runs the
  separator tests with `onnxruntime-node` required (`BC_REQUIRE_ORT=1`), then
  `scripts/separation-known-answer.mjs`: a 3-minute mix of known parts (a port of the spike's
  synthesizer; bass and keys match it sample for sample) must give a null test below −90 dB,
  "minus drums" SDR ≥ 9 dB and drums SDR ≥ 7 dB. The JSON result goes to the run summary. The
  Windows `package` job waits for it.
- The `package` job fetches the models before packaging, and the packaged app's `--smoke-test`
  separates 5 s of synthetic stereo through `window.bandCoachSeparator` (bridge, IPC, gate, utility
  process, real models) and exits 7 unless kept + muted matches the input below −90 dB
  (`lib/smoke.js`). The workflow prints the smoke report (`BC_SMOKE_REPORT`).
- Unit tests (`tests/unit/store-separate-*.test.mjs`, `store-separator-*.test.mjs`,
  `store-shell-separator.test.mjs`, `store-smoke-separation.test.mjs`, `store-fetch-models.test.mjs`)
  run in `npm test`. The end-to-end worker test uses the real `onnxruntime-node` with a 4 KB
  hand-encoded model of the same shape, and skips where `store/node_modules` has no runtime.

### What was checked here, and what was not

Checked on Linux (2026-12-19), not Windows: a packaged `electron-builder --linux dir` build of this
config, with the fuses applied and the tiny test models swapped in for the real ones (pins patched
in a throwaway copy, not in this repo), run with `--smoke-test` under Xvfb. The page's bridge call
went through IPC, the gate, `utilityProcess.fork` of the worker inside `app.asar`, and
`onnxruntime-node` loaded from `app.asar.unpacked`: null test −154.8 dB, exit 0. A tampered model
answered `model-hash` and a missing one `model-missing` (exit 7). A 12-minute stereo job (about
254 MB in, 508 MB back) went through the same path in 24 s with the tiny models on an 8 GB machine.

Not checked: anything on Windows (the first proof is a `store-package` run); the real models in a
packaged app (CI's smoke step is the first); the real models' quality numbers in JavaScript (CI's
known-answer job is the first); the speed of a real song on Joe's PC (a real song has run on GitHub's Windows machine: row S1, `scripts/s1-song.mjs`, `scripts/s1-score.mjs`; first result 2026-12-19, run 50544374936: a 114 s track in 14.2 s, minus-drums 11.38 dB SDR against 5.23 dB untouched, drums left at -12.2 dB); and whether a separated real
song sounds right, which is row **S1** in `docs/hand-test.md`.

## Building a Store submission package

`npm run dist:appx` builds successfully with the committed placeholder identity when
`BC_IDENTITY_NAME`/`BC_PUBLISHER`/`BC_PUBLISHER_DISPLAY_NAME` aren't set. That fallback exists so a
local build works before real identity values exist — it is **not** what CI runs.

`store-package` runs on `v*` tags, on manual dispatch, and on any pull request that touches
`store/**` (or the workflow itself), so an Electron or electron-builder bump is packaged and
launched before a tag. A pull-request run uses `npm run dist:appx` (placeholder identity, no
repository variables needed), launches the packaged app, and runs the Windows App Certification
Kit; it skips the manifest check, which rejects placeholder identity, and its `.appx` is not a
release candidate. Superseded pull-request runs are cancelled; tag and manual runs never are.

`npm run dist:appx:submission` is what the tag and manual `store-package` runs execute. It is the
same build with the identity guard turned on
(`apply-identity.mjs --require-identity`): it refuses (non-zero exit, naming exactly which of the
three env vars are missing) to write a config that still has ANY placeholder identity field. Use it
for a package you actually intend to upload to Partner Center, with the three real values from
"Getting the real identity values" below set in the environment:

```
BC_IDENTITY_NAME=<Package/Identity/Name> \
BC_PUBLISHER=<Package/Identity/Publisher> \
BC_PUBLISHER_DISPLAY_NAME=<PublisherDisplayName> \
npm --prefix store run dist:appx:submission
```

Real identity values come only from Partner Center — never invent or guess one.

## Progress persistence

No extra plumbing: the app already keeps its own progress in `localStorage`. Electron gives the
loaded `file://` page's `localStorage` a real, private profile directory under Electron's
`userData` path, so progress now survives across launches on a real per-app location instead of a
browser profile — nothing in the app code needed to change for this.

## Getting the real identity values (Partner Center)

1. In [Partner Center](https://partner.microsoft.com/dashboard), open your app's listing, then
   **Product management → Product identity**.
2. Copy three values: **Package/Identity/Name**, **Package/Identity/Publisher**, and
   **PublisherDisplayName**.
3. In the GitHub repo, go to **Settings → Secrets and variables → Actions → Variables** and add
   them as repository variables named exactly `BC_IDENTITY_NAME`, `BC_PUBLISHER`,
   `BC_PUBLISHER_DISPLAY_NAME`. (These are public manifest values, not secrets — that's why they're
   repository *variables*, not secrets.)
4. Run the `store-package` workflow (**Actions → store-package → Run workflow**), or push a
   `v*` tag. Actions reads repository variables at **run time**, so only a run started *after*
   step 3 sees them — use the run you started, not an earlier one that happens to be newer than
   the tag. A run missing any of the three now fails at the packaging step rather than producing
   a placeholder package.
5. `store-package` now checks this itself: a `verify the built appx manifest` step
   (`scripts/verify-appx.mjs`) reads `AppxManifest.xml` out of the `.appx` after packaging and
   fails the run if `Identity/Version` isn't the app's release version, `Identity/Name` /
   `Identity/Publisher` / `PublisherDisplayName` are still the placeholders from
   `electron-builder.json`, or `Description` is empty or carries maintainer jargon — before the
   artifact is ever uploaded. It reads the ZIP by hand with `node:zlib` rather than shelling out to
   `unzip`, which isn't confirmed present on the `windows-latest` runner. Download the
   `band-coach-appx` artifact from the finished run and double-check by hand the same way before
   uploading:
   ```
   node store/scripts/verify-appx.mjs path/to/downloaded.appx
   ```
   or read the raw XML yourself with `unzip -p path/to/downloaded.appx AppxManifest.xml` if you
   have `unzip` on your own machine.
6. In Partner Center, upload that `.appx` under **Packages** on your submission. The Store
   re-signs it — no local signing step, no certificate to buy.

## Trying the Windows app on your own PC

Download **`band-coach-windows-test.zip`** from a `store-package` run, extract it and double-click.
Nothing has to be installed first: no clone of this repository, no Windows SDK, no PowerShell typed
by hand, no setting to change.

1. On GitHub: Actions → `store-package` → **Run workflow** on the branch to try (leave "Test zip:
   include the test-only screens" ticked to get the Run sheet, the Ready check and the test song).
   When the run is green, its summary page has the download link under "Windows test zip". A pull
   request that changes `store/` builds one too.
2. Extract the zip (right-click → Extract All) and open `README.txt` in the new folder. In short:
   - **`Install Band Coach test.cmd`** first. Windows may say "Windows protected your PC" (More
     info → Run anyway: it says that for any downloaded file it has not seen), then asks once "Do
     you want to allow this app to make changes to your device?" (Yes). The app is then in the
     Start menu as **Band Coach Test**.
   - **`Run Band Coach without installing.cmd`** if the install is refused: it starts the app
     straight from the zip's `app` folder.
   - **`Remove Band Coach test.cmd`** uninstalls it, stops the PC trusting the test certificate and,
     if the install had to allow apps from outside the Store, puts that setting back.

What the zip is, and is not:

- **A second package, not the Store one.** `npm run dist:test` packages the same shell, models and
  runtime under its own identity (`TEST_IDENTITY` in `scripts/apply-identity.mjs`: name
  `BandCoach.TestBuild`, shown as "Band Coach Test") into `store/release-test`. So it installs
  beside a Band Coach from the Store, keeps its own practice data, and its Remove can never
  uninstall the Store app. The Store submission `.appx` (`band-coach-appx`, from `store/release`)
  is built and uploaded first and is not touched.
- **Signed on the runner, once.** `scripts/build-test-zip.ps1` makes a throwaway self-signed
  certificate whose subject is the test package's Publisher (read from its manifest), signs the
  test `.appx`, puts the certificate's public `.cer` in the zip, and deletes the private key. The
  PC that installs it needs no `signtool`. The certificate lasts a year.
- **One elevation, for the machine-wide part only.** `test-install/package/install.ps1` (Windows
  PowerShell 5.1, which every Windows PC has) checks the package was signed by the `.cer` beside
  it, then asks for elevation to put that certificate in `LocalMachine\TrustedPeople` and to
  switch on "apps from outside the Store" (`AllowAllTrustedApps`) if it was off. The package itself
  is added as the person, not as the administrator. If the PC's administrator blocks such apps by
  policy, it says so and points at the no-install copy. A failed install leaves
  `install-log.txt` in the folder.
- **With or without the test-only screens.** The workflow's `test_build` input (on by default, and
  on for a pull request) packages the preview build, which carries the Run sheet and the Ready
  check; off, the zip's app is the release page. The Run sheet's test song is a folder named
  `test-song` beside the test page (`node build/build.mjs --test-app` writes both into
  `dist/test-app`); `scripts/prepare-app.mjs --test` copies it to `store/app/test-song`, and only
  the test package's file list includes it. A manual run fails if the song could not be made, and
  `scripts/check-test-song.mjs` loads and opens it in the packaged app before the zip is uploaded. The Store
  package is the release page either way: `scripts/assert-no-test-screens.mjs` fails the run before
  the Store `.appx` is uploaded if the packaged page is a preview build, on every event
  (`tests/build/store-test-screens.test.mjs`).
- **Proven on the runner, not on a PC with a consent prompt.** The workflow extracts the zip,
  cuts `PATH` down to Windows itself (so `signtool` cannot be found), runs
  `Install Band Coach test.cmd`, checks the package is registered and the certificate trusted,
  starts the installed app from its Start-menu entry (reported in the summary; not required),
  runs the no-install copy through the same `--smoke-test` as the Store package, then runs
  `Remove Band Coach test.cmd` and checks both are gone. The hosted runner is already an
  administrator with no consent prompt, so the prompt itself, SmartScreen's "Windows protected
  your PC" on a downloaded file, and a PC whose user is not an administrator are **not** checked
  there. `tests/unit/store-test-install.test.mjs` pins the scripts' contract.

## Installing the submission package on your own Windows machine

This is the developer route: it installs the Store submission package itself, under the Store
identity, and needs developer tools. To try the app, use the test zip above.


`scripts/install-local.ps1` installs the exact `.appx` the `store-package` run uploaded (the
`band-coach-appx` artifact) so you can try what a Partner Center reviewer installs: the Start-menu
tile, the packaged shell, its microphone and MIDI prompts, and progress kept under the package's own
app-data folder. Windows refuses an unsigned package and the Store only signs on ingest, so the
script does what `run-wack.ps1` does on the CI runner: it signs a **copy** with a throwaway
self-signed certificate whose subject is the Publisher read out of the package's own manifest,
trusts that certificate on this machine only, and installs the copy. The original file is never
touched — upload that one, not the signed copy.

Needs: an **elevated** PowerShell (the certificate goes into `LocalMachine\TrustedPeople`), the
Windows SDK's `signtool.exe`, and **Developer Mode** or sideloading enabled (Settings → System →
For developers).

```
pwsh -File <repo>\store\scripts\install-local.ps1 -Appx <path>\band-coach.appx
pwsh -File <repo>\store\scripts\install-local.ps1 -Appx <path>\band-coach.appx -Uninstall
```

An installed copy from an earlier run is replaced. `-Uninstall` removes the package by the name in
that manifest. `tests/unit/store-install-local.test.mjs` pins the script's contract (manifest-derived
publisher, copy-only signing, the same certificate shape as `run-wack.ps1`) — the script itself
runs only on Windows and is not exercised in CI.

## Trying the shell on Windows without packaging it

`scripts/try-shell.ps1` runs this shell **unpackaged** on a real Windows machine. It is the cheapest
way to check the things neither headless CI nor a Linux box can: a real microphone, a real MIDI
keyboard, and Electron's permission handlers against a real `file://` page. It needs no code-signing
certificate and no Windows SDK, because it never builds an `.appx` — it runs the same `main.js` and
`lib/permission-policy.js` the packaged app runs.

```
powershell -ExecutionPolicy Bypass -File <repo>\store\scripts\try-shell.ps1
```

It installs dependencies, builds the one-file app, copies it in with `prepare-app`, prints a
pass/fail checklist (microphone, MIDI, the tuner's hold-through-decay, progress surviving a restart)
and launches Electron with `--enable-logging` so the app's console output lands in the terminal —
the shell's menu deliberately has no developer tools, so that flag is the only way to see an error.
Pass `-SkipInstall` on later runs to skip the `npm ci` steps.

A failure here is a real failure: if the microphone or MIDI is denied in this mode, it is denied in
the packaged app too. It does **not** exercise the `.appx` manifest's capability declaration or the
Store's own install path — see below.

## What was NOT verified here

- **Separation** on Windows, with the real models in a packaged app, and on a real song: see
  "Separation: mute a part of any song", "What was checked here, and what was not".
- **The package has never been built.** This Linux box cannot run `electron-builder --win appx`
  (it needs `makeappx.exe`/`makepri.exe` from the Windows SDK). The first real proof this all
  works is the first `store-package` workflow run on `windows-latest`.
- **The package had never been installed or launched by us** before the Store's certification
  run on 2026-09-23, which crashed at launch on every device (see `electron-builder.json` above).
  `store-package.yml` now runs the packaged `release/win-unpacked/Band Coach.exe --smoke-test`
  on the Windows runner before uploading: it must load the page with no errors and exit 0
  (`lib/smoke.js`, `tests/unit/store-launch-smoke.test.mjs`). That proves the packaged app
  starts; it does not install the `.appx`, and it does not click through the window, menu,
  permission prompts or network block, which are still only checked by reading `main.js`'s
  source (`tests/unit/store-shell.test.mjs`). `scripts/try-shell.ps1` on a real Windows machine
  still covers the microphone and MIDI.
- The Windows App Certification Kit now runs in `store-package.yml` on every build
  (`scripts/run-wack.ps1` installs a throwaway-signed copy of the `.appx`;
  `scripts/wack-verdict.mjs` fails the job on a FAIL report; the XML report is uploaded as the
  `wack-report` artifact). First run (store-package run 35930449615, 2026-09-23): overall PASS,
  23 of 24 tests passed; the one failure is the OPTIONAL "Blocked executables" test, which flags
  `CreateProcessW` and blocked-executable name strings inside the Electron binary. Optional
  failures are warnings Partner Center accepts. What WACK does not cover: Microsoft's own
  certification also has human testers and policy review, so a WACK pass does not guarantee
  Store approval.
- MIDI with a real device in the packaged app is unverified for the reason above (no Windows
  machine available here). The launch check proves permission is granted on the runner, which has
  no MIDI device.
- The version stamping is checked on the real artifact: `scripts/verify-appx.mjs` reads
  `AppxManifest.xml` out of every `store-package` build and fails the run unless
  `Identity/@Version` is `X.Y.Z.0` for the root `package.json` version (the v1.7.0 tag build
  carried `1.7.0.0`).
