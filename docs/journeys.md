# First-visit journeys

Plain-language description of the four things a first-time (and a returning) learner must be able
to do in Band Coach's navigation shell, each proven by a real browser test — never through
`window.__coach`, always through the same clicks/keys a learner would actually use. Full detail
and the exact assertions: `tests/characterization/journey-first-visit.test.mjs`.

1. **Reach the first exercise with a keyboard alone.** From a fresh profile (nothing saved), a
   learner who never touches a mouse can Tab and press Enter/Space to choose an instrument and
   start playing — no `.click()` anywhere on that path.
   Proof: `node --test tests/characterization/journey-first-visit.test.mjs` (first test).

2. **Start is on-screen on a phone, before and after choosing an instrument.** At a 390×844
   viewport (a small phone), the Start button sits inside the first screen — no scrolling needed
   — both on the very first paint (instrument sheet open) and once an instrument is chosen (sheet
   shut).
   Proof: same file, the `assertInFirstScreen` checks in the first test.

3. **The app stays screen-reader-clean at every stop along the way.** axe-core finds no WCAG
   2/2.1/2.2 A/AA violations on first paint, after choosing an instrument, or once the first
   exercise is running.
   Proof: same file, the `scan()` calls in the first test.

4. **A returning learner gets there faster.** With a saved instrument, the picker sheet starts
   shut, so a returning learner needs fewer Tab presses to reach Start than a first-time visitor
   does — and the nav Instrument button still names their saved instrument.
   Proof: same file, second test.

## Fixed: Start on the fresh first paint (P7-nav)

On a fresh first paint at 390×844, with the instrument sheet open, the Start button used to render
below the first screen, so a first-time visitor on a phone had to scroll to find Start before
choosing an instrument. Two phone-only rules (`@media (max-width: 600px)` in `src/styles.css`) fix
this without touching desktop: `.side` renders as `display: contents` so Start's row can carry
`order: -1` and appear above the stage instead of below it, and the open instrument sheet
(`#picker`) is capped to `max-height: 40vh` with its own scroll, so the page below it — nav and
Start — is always within reach. `tests/characterization/journey-first-visit.test.mjs`'s first test
proves Start stays in the first screen on both the fresh paint and once an instrument is chosen.

The same phone rule also gives the level card (`#levelCard`: level, progress bar and the coach's
one-line objective) `order: -1`, so it renders straight after Start and both fit in the first
screen at 390×844 (the card used to sit about 1300px down). Only visual order moves; DOM order,
Tab order and every control are unchanged. `tests/characterization/phone-objective-beside-start.test.mjs`
covers it.

## A finished Practice session shows up in Progress

A learner routes to Practice with the keyboard alone, picks Keyboard, starts, answers enough
exercises for the session to actually be logged (at least 8 judged answers — nothing is recorded
below that), ends the session, then routes to Progress and finds that session reflected there.
axe-core confirms both stopping points — Practice while running, and Progress once a session
exists — stay WCAG-clean.

1. **A finished session actually appears in Progress.** `#historySummary`'s text and
   `db().sessions.length` both change once a session is logged, proving the session is real, not
   just that some panel opened.
   Proof: `node --test tests/characterization/journey-practice-progress.test.mjs`, test `a finished
   Practice session appears in Progress`.
2. **Practice running and Progress-with-a-session both stay screen-reader-clean.**
   Proof: same file, test `axe is clean on Practice running and on Progress with a session`.

## A song left mid-lesson carries on across a real navigation

A learner opens Hot Cross Buns from Songs, advances one step, leaves through the nav to Practice,
then comes back to Songs through the nav — proving the saved place in a lesson survives a real
navigation away and back, not just a page reload.

1. **Carry on is offered, names the lesson, and lands back on the step left off.**
   Proof: `node --test tests/characterization/journey-songs.test.mjs`, test `a song left for
   Practice offers Carry on when you come back`.
2. **Carry on is reachable and activatable by keyboard alone**, a real Tab stop, not skipped over.
   Proof: same file, test `Carry on resumes by keyboard alone`.

## Opening a song shows its lesson, not the whole library

Opening (or resuming) a song used to put its own title, current step, notation and "Play it" 
behind the whole song list, the Assignments group and a 28-card "Play it on…" instrument row —
at a 390×844 phone viewport, the lesson heading landed nearly four screens down. Opening a song
now collapses the library (and moves the instrument-picker row below the transport) so the
lesson itself is what a learner sees first, with focus moved to the song's own heading; the
library stays one click (its `<summary>`) away, with the song just opened still in it.

1. **The song's title, current step and "Play it" all sit inside the first phone screen**, and
   focus lands on the song heading.
   Proof: `node --test tests/characterization/songs-lesson-first.test.mjs`, test `opening a song
   puts its title, step and "Play it" inside a phone's first screen`.
2. **The library, Assignments and the instrument-picker row are one click away, not gone.**
   Proof: same file, test `the library, Assignments and the 28-card "Play it on…" row are
   collapsed or moved below, still reachable in one action`.
3. **Enlarging the page text still leaves the transport reachable and unobstructed.**
   Proof: same file, test `with enlarged text the transport still reaches the learner,
   unobstructed`.

## Every destination is reachable with the keyboard alone

A returning learner (saved instrument) Tabs and presses Enter/Space to reach each of the five nav
destinations — Practice, Songs, Progress, Instrument, Settings — in the order the nav bar shows
them, with no `.click()` on the learner path.

1. **Tab + Enter reaches every destination**, and each one takes over `aria-current` (or, for
   Instrument, opens its sheet while leaving the previous destination current underneath it) the
   way a learner would expect.
   Proof: `node --test tests/characterization/journey-keyboard-nav.test.mjs`, test `every
   destination is reachable with Tab and Enter`.
2. **Space activates a nav button the same as Enter.**
   Proof: same file, test `Space activates a nav button the same as Enter`.

## Escape closes an open panel

A learner who Tabs into an open panel (Songs, Progress, Ear training, Theory, History, Fingerings,
Play Along) can dismiss it with Escape from wherever focus landed inside it, without first tabbing
to a close control — the same WCAG 2.1.2/2.4.3 expectation the break card's own Escape-to-resume
already met (`src/ui/dialog-focus.js`). `src/ui/panels.js`'s `open()` attaches the Escape listener
to the panel's own container, so it only ever fires for a keydown that bubbled up from inside that
panel, and closing runs the app's own close path (`closePanel()`, passed in as `createPanels({ onEscape })`),
so the Practice screen comes back and the nav marks Practice current — focus returns to whatever
control opened it, same as closing any other way (or to the nav Instrument button when that control
was hidden with the sheet). Escape also closes the instrument sheet, and choosing an instrument or
opening Ear training / How to play it / Music theory from the sheet moves focus to the nav Instrument
button or the panel's heading instead of dropping to `<body>`.
Proof: `node --test tests/characterization/a11y-panel-escape.test.mjs tests/characterization/a11y-escape-and-focus.test.mjs`.

## axe over the Songs internal screens and Ear training

Extends the WCAG scan (`tests/characterization/a11y-axe.test.mjs`) to states the earlier scan never
reached: a song open at its first practice step, Add a song's own section, the editor and Play
Along panels (opened through `window.__coach.openPanel()` since reaching them needs an already
loaded song — Songs' own navigation is covered by the journey above), and the Ear training panel.
The device calibration sheet's subtest was also renamed from "settings sheet" to "input set-up
sheet open", since Settings is its own nav destination with its own axe scan
(`tests/characterization/settings-view.test.mjs`).
Proof: `node --test --test-concurrency=1 tests/characterization/a11y-axe.test.mjs`, subtests
`editor panel open`, `playalong panel open`, `ear panel open`, and `input set-up sheet open`.

## Keyboard pathway (contract)

Five listed steps a keyboard learner moves through, decided by
`pathwayState()` (`src/core/pathway.js`) from saved events and sessions plus
the caller's live MIDI proof and current level -- no DOM, no clock of its
own, the caller supplies `now`:

- **setup** -- connect a MIDI keyboard. Neither live proof this page load
  nor a MIDI event ever logged for `kbd`.
- **lesson** -- work the keyboard trainer. Proof exists but the level is
  still 1.
- **song** -- open a song and play it in. No song session or event on
  record yet.
- **check** -- play the whole piece to check it. A song has been tried but
  no qualifying check row exists yet.
- **return** -- a qualifying check row exists. `wait` until a day has
  passed since it, then `recheck`.

The check rule: MIDI input only, no assistance, the whole piece (not a
single phrase step), every dimension the app assessed came back ok.
Computer keys, screen keys, a microphone, and mixed input are all practice
-- none of them ever pass the check. An older song session row logged
before this pathway existed carries no input tag at all; it still counts
toward Progress and toward "a song has been tried", but it never counts as
a passing check.

Each step's outcome text (`src/instruments/kbd-pathway.js`) is labelled
**Not yet checked by a player** -- teaching content is never presented as
reviewed until a real player's review lands in
`src/instruments/review-ledger.js`'s ledger.

P2 wires the contract into a panel (`src/ui/pathway.js`), opened from a
"Your keyboard path" button in the keyboard trainer's own options (kbd
level only). The panel lists all five steps, marks the current one, and
offers ONE action for it: the trainer for setup/lesson, opening the
suggested starter song for song, and opening that same song straight into
Check mode for check/return -- the hand-off going through
`requestOpenSong`'s new, optional `mode` parameter (`src/ui/songs.js`), so a
learner following the panel lands in Check mode rather than Learn. Proven
by `node --test --test-concurrency=1
tests/characterization/kbd-pathway-panel.test.mjs`.
`src/app.js`'s `startSession` is the first caller of `pathwayState`, and shows the step's outcome
text once per visit for a returning keyboard learner (`tests/characterization/plan-song-block.test.mjs`).

**P3 -- a 'complete' step past 'return', needing two pieces of played
evidence, not just elapsed time.** The FIRST qualifying check row (the
earliest one ever logged, not the latest -- see `earliestCheckRow()`)
becomes the anchor: its songId is "the song already checked", and its `at`
fixes `dueAt` (`anchor.at + DAY_MS`) for good -- a later qualifying row,
same song or different, never moves that date. From the anchor,
`pathwayState()` looks for:

- **retained** (`earliestRetainedRow()`) -- the earliest qualifying row, ANY
  songId, at or after `dueAt`. Real evidence the check still held up a day
  later, not the day simply having passed with nothing played.
- **transfer** (`latestTransferRow()`) -- a qualifying row on a DIFFERENT
  songId than the anchor's, any time after it. One row can satisfy both at
  once (e.g. the very first check on a different song lands a day later);
  a same-song recheck, however late, only ever counts toward retained.

`pathwayState()` returns `step: 'complete'` once BOTH exist. With only one
(or neither), 'return' continues with a different action: `wait` before
`dueAt`; `recheck` once `dueAt` has passed with no retained row yet;
`transfer` once retained exists but transfer doesn't (the same-song recheck
is never re-offered at that point -- that evidence is already in).

The panel (`src/ui/pathway.js`) offers the transfer song only once action
`transfer` is reached, chosen by `transferSongFor(level, anchorSongId,
seenSongIds)` (`src/instruments/kbd-pathway.js`; `seenSongIds` is every
songId any kbd song-source event carries, so the offer is a song "the
learner has not seen" and not just one they haven't been checked on --
falling back to excluding only the anchor song once nothing else unlocked
is left unseen). It shows the retained result as soon as `pathwayState`
reports a `retainedAt` (mid-'return' or at 'complete'), and the transfer
result only at 'complete'. All of this copy --
`RETAINED_TEXT`/`TRANSFER_TEXT`/`TRANSFER_DONE_TEXT`/`COMPLETE_TEXT` --
carries kbd-pathway.js's "Not yet checked by a player" label, kept out of
the five-item `reviewItems()` list so the panel's step count stays five.
Proof: `node --test tests/unit/pathway-transfer-retention.test.mjs`.

This assumes every event's `at` is a real epoch-millisecond timestamp.
It is: `makeEvent()` (`src/core/learning-events.js`) defaults `at` to
`Date.now()`, and since #324 (`fix/song-event-epoch-clock`) the song-check
call site in `src/ui/songs.js` passes no `now` override, so song rows use
the same clock as drill rows (its inline comment says why `api.now()`, the
audio clock in seconds, must never stamp `at`). `pathway.js` adds no
workaround for a mixed clock. Rows saved on a learner's device before #324
may still carry an audio-clock `at`; nothing migrates them. Live proof that
a fresh check row carries a real epoch-ms `at`: journey 3 in "Keyboard
pathway close-out" below, whose day-boundary math only works against a
real clock.

## Keyboard pathway close-out

Four end-to-end keyboard-learner journeys, each driven start to finish through real entry points
only -- clicks, a real MIDI message over a fake port, a real `KeyboardEvent`, a real `change`
event -- never `window.__coach` to drive a step (only to read state no real entry point can be
asked for: the audio clock, the recording's own start time, a mastery item's numbers). Proof:
`node --test tests/characterization/kbd-journey-*.test.mjs` (one file per journey, so they run in parallel; the shared setup is `tests/characterization/kbd-journey-shared.mjs`).

1. **First visit with a MIDI keyboard.** setup -> lesson -> song -> check -> return, all through
   real clicks and real MIDI notes, ending in a clean Check-mode play of the whole piece.
2. **Computer keys only.** The same walkthrough, every note a real computer-key press: practice
   genuinely progresses, Check mode is genuinely reached and played, but the pathway never reaches
   return and Progress never counts an independent pass -- a computer-key attempt is practice, not
   proof, on this instrument.
3. **Returning the next day.** Day 1 ends at return, offering to wait. `Date.now()` (not the event
   data) is moved forward a real day and the page reloaded, so day 2 is the same profile, one real
   day later. The pathway now offers a recheck; playing it cleanly is read back as retained, both
   through the pathway panel's own `.pathway-retained` note and through Progress's "Retained on a
   later check" count.
4. **Hand-alone to Both at level 13.** Twelve real "Skip ahead" clicks reach level 13, where Both
   hands together starts locked; playing the right hand alone, then the left hand alone (a real
   `change` event switches the Hands selector between them), on real MIDI, unlocks Both -- also
   reached with a real `change` event.

None of these is claimed reviewed by a player: every outcome text the pathway or the song hand-off
shows still carries "Not yet checked by a player" (`Reviewed by: none yet`), same as everywhere
else this teaching content appears. This close-out proves the pathway's own plumbing works end to
end through the UI a learner actually uses; it says nothing about whether a musician has checked
the curriculum itself. The four journeys also do not exercise the "How to play this" peek (#336) or
the one-correction review (#337), both in main but landed after this branch was cut, nor the
keyboard trainer's level 17 position change (#338), which was not in main when this was written --
none of them is named or implied anywhere in these four journeys.

**Finding: "Passed on your own" and the pathway's own check disagree about what counts.** Journey 1
measured this directly rather than assuming the task brief's "exactly one independent pass": Check
mode always restarts a lesson at step 1 (see "Keyboard pathway (contract)" above), so reaching the
final whole-piece Check row means every earlier judged step (rhythm, pitches, phrase-slow, each
tempo-ladder rung) was also just played cleanly, with no assistance, on real MIDI -- and
`isIndependentOk()` says yes to every one of them. `src/core/pathway.js`'s own `qualifies()` only
looks at the final whole-piece row (`skill === 'whole:null'`), but `src/ui/history.js`'s
`#historyRetention` line has no such filter -- it counts every independent-ok row app-wide. A real
learner's first successful Check-mode walkthrough of a song will see "Passed on your own: N" for N
= every judged step of that walkthrough, not 1. Journey 1's assertion is tied to the real,
dynamically-computed count (`events.filter(isIndependentOk).length`), not a fixed number, so it can
never drift out of step with what the app actually does; no code changed to "fix" this, since
whether N should mean "this song's steps" or "this pathway's one qualifying row" is a product
decision this unit's scope does not cover.

## Backing tracks (Gap 2)

Real clicks through the built page with a synthetic band recording (a click on every beat and a
chord that changes on each bar line, `tests/helpers/backing-wav.mjs`), proof
`node --test tests/characterization/songs-backing.test.mjs tests/characterization/songs-backing-ui.test.mjs`:

- **J-B1** Hot Cross Buns (a 100 bpm chart) gets a 90 bpm recording: bar 1 is found at 1.00 s
  (±50 ms), "Play it" plays the recording, the try plays it from the phrase's downbeat (±20 ms) for
  one bar at full speed, and notes played on the recording's 90 bpm beat pass.
- **J-B2** Removing the track brings back the app's own sound; nothing from the recording plays.
- **J-B4** A guitar (microphone) cannot start a try until **Check the microphone** passes.
- **J-B5** No timing for this output yet: **Your turn** asks for **Set timing** and starts nothing.
- A file that is not audio is refused and nothing is kept.
- UI checks: the add button is in the open song's own action row; every lesson control is on the
  lesson screen with nothing to open; every label is in `tests/fixtures/wording/backing.json`; no
  backing line shows twice; axe (WCAG 2.1 AA) passes with the controls showing.

- **J-B7** Play Along: a recording opened there becomes Hot Cross Buns' backing track with
  **Use as a song's backing track**, and the lesson opens with it; a recording that does not cover
  the song is refused there and nothing is kept (`tests/characterization/playalong-backing.test.mjs`).
- **J-B8** Backups: with the box clear the file has no recordings; ticked, the recording goes in and
  restoring the file puts it back under the song (`tests/characterization/backup-backings.test.mjs`).

J-B3 (a band that speeds up and slows down) is a unit cross check through the real analysis:
`node --test tests/unit/backing-pipeline.test.mjs`.

## Mute a part (Gap 1, Windows app)

Real clicks through the built page with a mock of the Windows app's separator injected
(`tests/helpers/fake-separator.mjs`: returns the input at half level, reports progress, honours
Cancel), proof `node --test tests/characterization/songs-mute-part.test.mjs tests/characterization/songs-mute-ui.test.mjs`:

- **J-A1** Hot Cross Buns: **Add backing track**, pick the recording under **Recording to mute**
  (Drums ticked to start with), **Mute and keep as backing track**. Cancelled mid-way first: the
  status says nothing was kept, there is no backing track and no drum part. Run again: the separator
  gets 44.1 kHz stereo and `mute: ['drums']`, the drums come back on the `bandcoach:drums-muted`
  event, the lesson plays the kept track with bar 1 found on the original mix (1.00 s, ±50 ms), and a
  try played on its beat counts toward Progress (keyboard readiness goes up).
- **J-A2** The separator answers `model-missing`: the reinstall message shows, nothing is kept and
  the controls come back. The button with no file picked says to pick one.
- **J-A3** No separator (downloaded file, phone copy): one line says muting works in the Windows
  app; no Mute controls.
- **J-A4** After muting the drums alone, **Draft a drum chart from the drums** closes the lesson,
  saves a Draft song "Drums from Hot Cross Buns" (one more row in the list) and opens the review
  screen listing the hits it is unsure of ("Bar N, beat N: ..."). J-A4b: muting more than the drums
  offers no draft.
- UI checks: the button shows one click from an open song; every label is in
  `tests/fixtures/wording/mute.json`; none of the feature's lines shows twice (idle, running, done);
  tick, start and cancel by keyboard alone, with focus on **Cancel** while it runs; axe (WCAG 2.1 AA)
  passes idle, running and done.

The checks before separating and the run itself are unit tests with a fake bridge:
`node --test tests/unit/mute-part.test.mjs`.

## Drum Play view (plan Part B, drums)

Real clicks through the built page with a one-bar drum chart (kick and hi-hat together on the first
beat, `tests/helpers/drum-play.mjs`), proof
`node --test tests/characterization/songs-drum-play-view.test.mjs tests/characterization/songs-drum-play-layout.test.mjs`:

- **J-P1** Opening a drum song shows the kit picture under the step title, first beat marked next,
  no sheet music and no "How to play this".
- **J-P2** **Watch and listen**: the lesson panel comes to the top of the screen; the lit drums move
  through every beat in order, the next beat is ringed, kick and hi-hat light together, and the strip
  names the same drums at every beat.
- **J-P3** The in-order step: the first beat is lit; half of a two-drum beat does not move it; its
  second hit does, right or wrong, as the score counts it; a wrong hit is marked wrong on the beat
  and its pad. (Changed with Part C: before, a wrong drum left the picture waiting while the score
  had already counted it.)
- **J-P4** A timed try (Rehearse, after the in-order step): the same as J-P2 on the judge's clock.
- **J-P5** Check: no picture, nothing lit, no strip, during the try too.
- **J-P6** A picture forced to disagree with the cue list (test hook): its targets come off, the
  sheet music and "This screen could not be drawn reliably." show, and the warning is logged.

## Play view: guitar family, keyboard and chord songs (plan Part B)

Real clicks through the built page on the built-in songs and a typed chord chart
(`tests/helpers/strings-play.mjs`), proof
`node --test tests/characterization/songs-strings-play-view.test.mjs tests/characterization/songs-strings-play-layout.test.mjs tests/characterization/songs-strings-play-agree.test.mjs`:

- **J-S1** Opening Hot Cross Buns on a guitar shows the fretboard under the step title, the first note
  (string 1, open: a ring marked 0) as next, in one place only; no sheet music and no "How to play this".
  On a keyboard: the keyboard picture and the finger line.
- **J-S2** **Watch and listen** on a guitar: the dot moves through every note in order, the next note is
  ringed, and the tab and the strip name the same string and fret at every note.
- **J-S3** A timed guitar try and a timed keyboard try: the same, on the judge's clock.
- **J-S4** A typed chord chart: a box per chord; the boxes follow **Play it** strum by strum.
- **J-S5** Check: no fretboard, keyboard, tab, chord boxes or strip runway, during the try too.
- **J-S6** "Clap the rhythm": nothing that names a string, fret, finger or key.
- **J-S7** A fretboard forced to disagree with the cue list (test hook): its targets come off, the staff
  and tab show with "This screen could not be drawn reliably.", and the warning is logged.
- **J-S8** Left-handed, capo 2 and drop D: every view keeps the same strings and frets; the fretboard is
  flipped left to right (nut on the right, string 1 still on top), the strip and the tab are not; the
  capo is drawn and the frets behind it dimmed.
- **J-S9** Every cue of every built-in song on guitar, bass, ukulele and keyboard (test hook lights each
  in turn): the fretboard or keyboard, the tab and the strip name the cue list's targets, one mark per note.
- **J-S10** On a phone: tab numbers at least 14 px, dots at least 28 px, every lit fret on screen,
  nothing cut off; axe passes at rest, while playing and in Both, and the choice works from the keyboard.

Fix pass 2, proof `node --test tests/unit/play-view-fix2.test.mjs tests/characterization/songs-play-fix2.test.mjs`:

- **J-S11** Capo 2 and drop D: the Songs fretboard and the Practice board name the strings alike (by the
  note each sounds with the capo on: 1 F♯ ... 6 E); the strip, the tab and the chord words use the same rule.
- **J-S12** Both built-in chord charts with capo 2, drop D, and both: every chord shape gives the chord's
  notes, root lowest, playable; the words name the box's frets. Ukulele C, G, F, Am are the standard shapes.
- **J-S13** A strum try shows "next" once (on the box); the strum row lights the box's cue at every moment.
- **J-S14** A keyboard try marks the key played last ("Heard", then a wrong key "Wrong one" on that key); a
  guitar try marks its string and fret.
- **J-S15** "Play the notes, any speed" on keyboard and guitar: NOW moves on each right note, not on a wrong one.
- **J-S16** Ode to Joy, both hands: the held left-hand C stays lit, paler, with "hold", while the right
  hand moves on; it is never named as NOW.
- **J-S17** At 390 px, every built-in song, capo 0 and capo 5: no NEXT ring touches a NOW dot, at most
  eight frets at a time.
- **J-S18** Banjo: the 5th string starts at the 5th fret (the board reaches it) and is played open only.
- **J-P7** Left-handed, hidden pieces and the electronic 4-drum 3-cymbal layout: the picture is that
  kit, with the same drums lit.
- **J-P8** Phone (390 px): the picture is at least 300 px wide, every pad and every lit mark at least
  44 px; NOW and NEXT differ by ring shape, thickness and the word "next".
- **J-P9** **Picture / Sheet music / Both** switch in one tap, are saved, survive a backup restore and
  a reload; axe (WCAG 2.1 AA) passes at rest and while playing; the choice works from the keyboard.

## Wait for me and marks as you play (plan Part C)

Real clicks through the built page, proof
`node --test tests/characterization/songs-wait-mode.test.mjs tests/characterization/songs-wait-backing.test.mjs`:

- **J-W1** Check has no **Wait for me**; Learn offers it on the timed drum step, not on the in-order
  step; ticking it is saved, keeps focus, shows the "marked on the right notes in order" line, and a
  backup carries it.
- **J-W2** Wait mode on an e-kit over MIDI: after the count-in the picture and the strip stay on the
  first beat ("Waiting for: Hi-hat closed + Kick"); a wrong drum does not release it; kick and hi-hat
  together do, and it holds again on the next beat; the held beat is marked on time; **Skip this one**
  and the space bar each move on.
- **J-W3** A try without wait mode: each hit's mark appears as it lands (a wrong drum marked wrong,
  a missing one missed); the try ends by itself after the passage; the result row equals the live
  row at the end.
- **J-W4** A microphone drum step: one line says toms, crash and ride are not waited for (or, with the
  switch off, not checked); skipping to the crash, the try runs past it and ends.
- **J-W5** The in-order step ends by itself once every beat has its hits.
- **J-W6** A keyboard lesson with a backing recording and **Wait for me** on: the switch is not offered on
  "clap the rhythm"; on the timed note step the recording does not start until the first note is
  played, a wrong note does not start it, and each note plays one beat of the recording; keyboard
  marks are drawn as a neutral "Heard" ring until the end; held notes are marked on time and timing
  says "Not assessed (Wait for me was on)".
- **J-W7** Wait mode on an e-kit: a wrong drum while a beat is held is marked wrong in the row (and on
  the strip and pad); microphone hits while a MIDI kit is connected do not release the beat; a try whose
  only fault is an extra drum hit while it waited fails with the line "The extra notes you played while
  it waited are what failed this one. Play only what it is waiting for."
- **J-W8** The marks row has a key (each mark in use with its word: "On time", "Wrong one", "Heard"
  on a keyboard; "Right" instead of "On time" on an untimed step and on a beat Wait for me held,
  `tests/characterization/songs-marks-words.test.mjs`), and after a pass the next step shows no marks row from the try before
  (`tests/characterization/songs-drum-play-view.test.mjs`).
- **J-W9** Wait for me off, every beat right and on time, one extra tom hit: the step is not passed,
  the line says "The extra hits you played are what failed this one. Play only the written hits.",
  and the only Miss under the result is "Extra hits: Miss (1 more than this step allows)" ("Timing"
  and "Which drum" read Right).
- **J-W10** An acoustic kit on the microphone, Wait for me on: the kick's mark on its pad stays when a
  second kick (a sound the judge forgives) is heard.

## Fix pass 2: drums and tidy-up

Proof `node --test tests/characterization/kit-type.test.mjs tests/characterization/practice-canvas-words.test.mjs`
and the unit tests named below:

- **J-F1** A drum lesson on the kit shows no "Play it on…" row. A guitar lesson shows the Guitar card
  first with **Other instruments (27)** beside it; one click shows every card below and the same button,
  in the same place, reads **Hide other instruments** (`tests/unit/open-request.test.mjs`).
- **J-F2** Set-up: picking **4 drums, 3 cymbals (electronic)** sets **What kind of kit?** to Electronic;
  picking **Standard kit** afterwards leaves it Electronic; a backup brings both back
  (`tests/unit/kit-presets.test.mjs`).
- **J-F3** Practice, Rhythm reading on a 390 px phone: the "early" and "late" words under a judged bar
  are at least 12 CSS px.
- **J-F4** Every preset, both hands: no ring of the kit picture runs through the hi-hat's "open" or
  "pedal" word; the "next" tag is as wide as its word (`tests/unit/play-view-tags.test.mjs`).
- **J-F5** A screen refresh that lands several beats late still checks each beat it jumped over, and a
  wrong drum on one of them is caught (`tests/unit/cue-follow.test.mjs`).
- **J-F6** "Play it on…", the drum kit help, "How this one works:", "flam" and the bar lines come from
  the string table; English reads as before (`tests/unit/i18n-drum-words.test.mjs`). (Spanish, which
  this journey once checked, was removed.)

## Known gaps

- **F1 — closed.** Progress now also renders a "Tries with help / Passed on your own / Retained
  on a later check / Applied in a song" line (`src/ui/history.js`'s `#historyRetention`, built from
  `summarizeEvents()` in `src/core/learning-events.js`), with a plain "No checks recorded yet" line
  when there is nothing to count. Proof: `node --test tests/characterization/w-history-retained.test.mjs`.
- **F2 — fixed: activating a nav button moves focus to the destination's own heading.** After
  Tab/Enter (or Space) on a nav button that actually changes screen, focus lands on that screen's
  heading (Songs, Progress and Settings each have one; the Instrument sheet gets a small
  screen-reader-only heading of its own since it had none) instead of dropping to `<body>`, so a
  screen-reader user gets a spoken cue that the screen changed. Re-pressing the destination already
  showing (Practice at boot, or the Instrument sheet's own second press, which closes it) is a
  no-op, so those two leave focus on the nav button itself. `journey-keyboard-nav.test.mjs` asserts
  this directly.
- **F3 (fixed) — colour-contrast on Songs' "Play it on…" badges.** Once a song is open, axe-core
  used to find the instrument-card feasibility badges (`.panel-songs-badge`,
  `.panel-songs-diff-badge`) failing WCAG colour-contrast (serious), because their ink was a
  hard-coded `#000`/`#fff` instead of following the active theme. `src/styles.css` now gives each
  meaning colour (`--good`/`--warn`/`--bad`/`--muted`) its own `--*-ink` token tuned per theme (see
  `tests/unit/badge-contrast.test.mjs` for the WCAG AA numbers), and the `songs: song open` and
  `songs: add a song open` subtests in `a11y-axe.test.mjs` are real assertions again, not `todo`.
- **N1 — closed: a song attempt now records which route played it.** A judged song step's
  learning-event row (`src/ui/songs.js`'s `advance()`) carries `input: 'midi'` only when every
  judged note in the try was a real MIDI note-on, the one concrete non-midi route
  (`'computer-key'`, `'mic'`) when they all agree on something else, `'mixed'` when they do not, and
  the field is left off — never guessed — the moment any judged note's route is unknown. Proof:
  `tests/characterization/songs-input-route.test.mjs`. Still open: a screen click on the on-screen
  piano still plays an unrouted note (no `source` at all), so an attempt played that way still
  leaves `input` off rather than naming a route — owned by the keyboard-window unit.
- **N2 — closed: song rows stamp the same clock as drill rows.** A judged song step used to stamp
  its learning-event row's `at` (`src/ui/songs.js`'s `advance()`) with the audio clock
  (`api.now()`, seconds since the page opened, restarting at 0 on every reload) instead of epoch ms
  like every other row — mixing two time scales in one event stream that `summarizeEvents()` sorts
  by `at` and `pathwayState()` (`src/core/pathway.js`) spaces checks against with `DAY_MS`. Song
  rows now call `makeEvent()` with no `now` option, so they get the same `Date.now()` every drill
  row already used. A row already saved with the old audio-clock stamp (a finite `at` under `1e12`,
  the year 2001 — no page stays open that many seconds) is repaired on load
  (`src/app.js`'s `repairEventClocks`, called from `sanitizeDB`): it takes the `at` of the next row
  in save order that has a real epoch stamp, or the load time if none follows, so a repaired row is
  never dated earlier than the truth and a return/retention wait is never granted early. Proof:
  `tests/characterization/song-event-epoch-clock.test.mjs`.
