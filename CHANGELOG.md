# Changelog

Built from the published GitHub releases, newest first. Each section is a short
summary of that release's notes; the full list is on the release page.

## Unreleased

## 1.13.0 - not yet tagged

Songs can now be learned along with a real recording, and every Songs lesson shows what to play now
and next on a picture of your own instrument. The full list of changes is on the release page.

### Play along with the real recording

- New: **Add backing track** on an open song keeps a recording of it (MP3, WAV, M4A, OGG or FLAC, up
  to 60 MB and 12 minutes) under its lessons. The chart follows the recording's own beat, so a band
  that speeds up or slows down stays in time; each timed step plays its stretch of the recording
  under your part, slower at the same pitch on a slow step. The recording stays in this browser on
  this device.
- New: the lesson says where bar 1 starts and has **Move bar 1**, **Hear bar 1 with clicks**, **Track
  volume**, **Play the part too**, **Click** and **Play without the track**.
- New: two checks before a try with a recording. **Set timing** (tap along with eight clicks) once per
  speaker or headphone, and **Check the microphone**, which refuses the try while the microphone can
  hear the track (use headphones or turn it down). A MIDI keyboard or kit skips the microphone check.
- New: a recording open in Play Along can be kept with **Use as a song's backing track**.
- New: **Include backing recordings (larger file)** beside **Save a backup**. Left clear, a backup is
  as small as before.
- New: **Strum-along**. Type a chord chart (`G C G D`, or with bar lines) and **Strum along to this
  chart**, open one of two built-in charts ("Red River Valley (chords)", "Oh! Susanna (chords)"), or
  press **Strum the chords** on any song with chord changes. A strum passes when the right chord
  rings within 150 ms of the beat; strum direction is not judged, and the screen says so.
- New: a short **Play a real song** line under Add a song: a real song comes in as its tab or sheet
  music file (Guitar Pro, MusicXML, MIDI or ABC). A Guitar Pro drum track now imports as a drum part.

### Clearer screens on a phone, and quicker set-up

- Fix: every word on Practice's display is at least 11 px tall on a phone, on every instrument and
  tool (keyboard hand labels were 6, harmonica hole notes 5 to 6, voice note names 7 to 8). The
  harmonica's rows, the voice ladder's half-step names and the tuner's string rows are laid out to
  fit at that size.
- Fix: on a phone the drum kit's names sit inside their drums ("High" over "tom"), and the
  computer-key letters (R, U, I...) show only where a keyboard is likely: not on a touch-only
  device, and always once a key has been pressed.
- Change: on a phone the title is small, the tagline goes once an instrument is chosen, the menu is
  one row and its buttons and Set up input are 44 px tall. With a song open, the note about adding
  a real song steps aside. The lesson's title now sits in the top third of the first screen. Desktop
  is unchanged.
- Fix: Practice names the level once before Start (the heading), not again in the line under it.
- Fix: "What kind of kit?" shows on Practice only, not above Songs.
- Change: Capture a melody starts with one press. Listen asks for the microphone itself.
- Change: an empty Progress says "Nothing has been practiced a second time on a later day yet, so
  nothing is counted as remembered."
- New: with drums chosen, a MIDI device whose pads are not learned gets one line with Hit each pad,
  once per device. In Hit each pad, a kit whose first two pads send the standard drum notes is
  offered the whole standard layout in one tap.
- Fix: the tuner no longer flashes "undefined" between connecting the microphone and the first
  reading; pressing the hidden Start in Tuner or Capture a melody does nothing instead of throwing.
- Change: on a desktop, Tuner and Capture a melody show how to use them in the right half of the
  page, which was empty.

### Mute a part (Windows app)

- New: in the Windows app, **Add backing track** also shows **Mute a part**. Pick a recording, tick
  **Drums**, **Bass line**, **Vocals** or **Other** (one to three of them) and press **Mute and keep as
  backing track**: the app takes those parts out on this computer, offline, and the rest becomes the
  song's backing track. The downloaded file and the phone copy say that muting works in the Windows
  app.
- New: after muting the drums alone, **Draft a drum chart from the drums** saves a draft chart with
  kick, snare and closed hi-hat, and lists every hit it is unsure of for you to check. Toms, crash and
  ride are left out for you to add.

### Songs: see what to play, now and next

- New: drum lessons show your kit as a picture. The drums to hit now are filled inside a solid ring,
  the next ones have a dashed ring and the word "next". It follows **Play it**, **Watch and listen** and
  a timed try; the in-order step moves on with each hit.
- New: guitar, bass, ukulele, mandolin and banjo lessons show a fretboard: one dot per note at the
  string and fret the tab chose, an open string as a ring marked 0, the next note in a dashed ring. It
  honours left-handed, capo and tuning, and shows only the frets the step needs (eight at most).
- New: keyboard lessons show a strip of keys with the keys to play now and next (R or L when the song
  has two hands); a note still held from an earlier one stays lit, paler, with the word "hold".
- New: chord songs show a chord box per chord (O open, X not played), with the one being strummed and
  the next one marked.
- New: the strip under the picture names every block: one row per string with the fret for the guitar
  family, the note letter (and hand) for the keyboard.
- New: **Show: Picture / Sheet music / Both** is a saved choice. Check shows no picture.
- Change: the tab is redrawn sharp, with bigger fret numbers spread across the width by time, string
  letters at the left and an open string's 0 in a ring.
- Change: drum, guitar-family and keyboard lessons no longer have "How to play this" (the picture
  replaces it). Bowed, wind, brass, voice, harmonica and mallet lessons keep it. The timed rhythm step
  on a kit is called "Play the beat in time", and a rhythm step no longer shows the tab or finger line.
- Fix: on a wide screen the kit picture uses the panel's width (up to 860 px); High tom, Mid tom and
  Floor tom are written on two lines inside their rims; the "next" ring and tag no longer cover the
  NOW dot, the hi-hat's "open" or "pedal" word or a drum's name.
- Fix: with reduced motion the strip could show the previous drum for a whole beat.

### Songs: Wait for me, and marks as you play

- New: **Wait for me** (Learn and Rehearse, timed steps). The music, the picture, the strip, the
  clicks, the other hand and the backing recording stop at each note until you play it. A wrong note
  does not move it on; **Skip this one**, the space bar or a foot switch always does. A drum the
  microphone cannot name (toms, crash, ride) is never waited for, and one line says so. Saved with
  your settings.
- New: marks as you play. Each note gets its mark (on time, early, late, missed, wrong, extra) as it
  happens: under the strip, on the strip, on the pad you hit, and on the fretboard or keyboard. Notes
  on a keyboard or guitar show a neutral "Heard" until the try ends. A key under the row says what
  each mark in use means. The result shows the same marks; Check shows none of it.
- Change: a note or drum judged on order, not timing (an untimed step, or a beat Wait for me held), is
  marked "Right", not "On time".
- Change: the marks read a hit the way Practice does: more than 150 ms off is "missed", and a wrong
  note at the right moment is "wrong". The result's "N of M notes" counts the notes marked on time,
  early or late, so it always matches the row. Pass and fail are unchanged.
- Change: a try ends by itself one beat after the passage (1.5 seconds after the last note on a step
  with no clock). **Stop and check** stays.
- Change: on the drums-in-order step a wrong hit moves the picture on and is marked wrong, as the
  score already counted it.
- Fix: a try failed only by extra hits says so ("Extra hits: Miss (N more than this step allows)"),
  and keeps a right drum or timing as "Right".

### Songs: the lesson screen

- New: every step shows "Step N of M", and one line under Learn / Rehearse / Check says what the
  chosen mode does.
- New: **Play it through** on every song lesson: one tap to the whole piece with the picture.
- Change: an open song keeps Edit notes, Play along and Add backing track above the lesson; Export,
  Share, Save a copy, Print and Download sheet (SVG) moved below it, still one tap each.
- Change: "Play it on…" shows only the instrument in use, with the others behind one **Other
  instruments** button; a drum lesson on the kit shows no such row.
- Change: Check draws no strip during a try; the count-in is heard and "Counting in…" shows under
  Your turn.
- Fix: the screen no longer jumps. The strip, the row of marks and Wait for me's line keep their place
  from the start, so pressing Play it or Your turn, the marks coming in and the try ending no longer
  push the buttons down. A step that is not timed no longer shows an empty black strip.
- Fix: a try's result shows once, in the lesson, and the last try's marks no longer stay under the
  next step after a pass.
- Fix: result words that did not fit. A drum step lists **Hits** ("Hits: Miss (1 not played)"), Timing
  and Which drum, and drops Notes, Holding notes and In tune; a clapped step's extra sound is "an extra
  clap"; a guitar is no longer told "keyboards are always in tune"; a passing timing with Early or
  Late marks reads "Timing: Close enough".
- Fix: on a phone the fixed Play it / Your turn / Next bar no longer covers Export, Share, Save a
  copy, Print, Download sheet or the song library at the bottom of the page.

### Drum kit

- New: **Set up my kit** under the kit in Practice and beside the kit picture in a Songs lesson opens
  the kit set-up in one tap; changing the kit there redraws an open lesson's picture at once.
- New: the kit set-up asks what kind of kit, acoustic or electronic (once, and it can be skipped). An
  electronic kit gets help words for pads and pedals, never a rim shot or bell.
- New: a "4 drums, 3 cymbals (electronic)" layout for small e-kits. Picking it or "Compact electronic
  kit" sets the kit type to Electronic.
- Fix: with a MIDI drum kit connected, a sound the microphone hears but cannot name (room noise, the
  kit's own speaker) no longer counts before your first MIDI hit, releases a beat Wait for me holds,
  or takes the last hit's mark off the picture. A MIDI keyboard beside an acoustic kit leaves the
  microphone as the kit, and the screen says so (#638).
- Fix: with Wait for me, the picture no longer stays on the previous beat while the try waits on this
  one (about one try in fifteen).

### Guitar, bass, ukulele, mandolin and banjo

- Change: a left-handed player sees the usual left-handed view, flipped left to right (nut and first
  fret on the right, string 1 still on top), for the fretted and bowed strings.
- Fix: chord boxes and chord shapes follow your capo and alternate tuning (a capo used to leave the
  box showing a shape that gave the wrong chord), and under a capo the Songs fretboard names each
  string by the note it sounds, as Practice does.
- Fix: ukulele chord shapes are the standard ones (C 0003, G 0232, F 2010, Am 2000).
- Fix: the banjo's short 5th string is drawn from the 5th fret everywhere and is only played open.
- Change: fretted instruments no longer show "Written for Guitar: an octave higher than it sounds." on
  every lesson. A capo or tuning still has its line.

### Practice on a phone

- Fix: fret numbers, the note name inside a dot, string names and the "early" and "late" words under a
  rhythm bar are large enough to read (at least 10 to 12 px; some were about 6.5).
- Fix: Practice on drums no longer has an empty dark band above the kit.

### Words and settings

- Change: Band Coach is in English only. Spanish is removed because it was half-done and never
  reviewed; a saved Spanish choice or backup loads in English.
- Change: the instrument cards no longer show "Chart not yet checked" or "Not yet checked by a
  player", and Settings > How this works says in one sentence what note detection was measured on.
- Change: Add a song says its name once and starts with one **Choose a file** button, then the
  recorder ("Sing, hum or play into the mic"). Its box reads "Recording file has more than one note at
  a time".
- Change: the two "both hands" starter pieces are listed on keyboards only.
- Fix: text that used a typed double hyphen uses a real dash.

### Trying the next version

- New: a preview of `main` at `/band-coach/preview/`, published on every push to `main` that passes
  CI. It says PREVIEW on every screen, keeps its own progress and songs apart from the released app,
  and never offers an update. A push to `main` leaves the live copy exactly as released.
- New: a **Run sheet** button in the preview's and the Windows test build's PREVIEW strip: the
  release's real-use rows for the device it is open on, with Pass / Fail and a note each, a Ready
  check, **Load test song** (a drum chart with its recording: "Extraordinary", from Extraordinary by
  Tom McKenzie, CC BY 4.0) and **Copy results**. None of it is in the released file.
- New: a Windows test build in one download. A `store-package` run makes
  `band-coach-windows-test.zip`: extract it and double-click **Install Band Coach test.cmd** (or **Run
  Band Coach without installing.cmd**). It installs beside the Store app as "Band Coach Test" and
  needs no developer tools (`store/README.md`).

### Under the hood

- The one size limit is on the file you download: 1 MB.
- Windows app: Electron 45.8.2. The app's separator is checked in CI with the real models and in the
  packaged app, on a 12-minute song; a manual run can also put a real recording through it.
- CI: the development tests run in three parallel jobs; the weekly run covers stable Chrome and
  Chrome beta and opens its issue when cancelled or out of time; every job fails with a plain message
  at 80% of its time limit.
- Tests: a retried test now fails at once on a page exception instead of trying again
  (`docs/ci.md`, "Retried tests"); a test that read a mark before the audio clock reached its note is
  fixed (the weekly Chrome beta failure of 2026-12-28), and
  so are the drum tests that could read the next bar's verdict instead of the judged one's.
- A release dry run (`release.yml`, Run workflow) now runs the whole suite even when the acceptance
  record is not finished, and says what a tag would be refused for.

## 1.12.4 - 2026-11-08

- Restoring a big backup is much faster, and deleting a song can no longer leave half of it behind.
- When saved songs cannot be read, the song list and export buttons say so instead of looking empty.
- In ABC files, a note-length change partway through a tune now applies.
- A band pack, .mxl or .gp file damaged in transit is refused instead of opening with wrong notes.
- On a MIDI drum kit, a mic sound before the first hit no longer shifts the try.

## 1.12.3 - 2026-11-06

- A repeat of the same note on a guitar now counts at an ordinary volume.
- Plucked instruments show GET READY before a note's timer starts, say when a note is from memory
  with no dot, and mark what the mic hears with hollow rings at the octave it hears.
- The two open E strings read Low E and High E.
- On keyboard level 13, a MIDI keyboard now needs both keys pressed together.

## 1.12.2 - 2026-11-05

- A song ID from a restored backup can no longer run as page code.
- Stop playing now really stops a MIDI keyboard.
- MIDI files keep their tempo, time signature and key changes.
- Restoring a backup carries on past a bad song and tells you. Lessons skip bars with no notes.
- A challenge or band pack too big to reopen is refused when you make it, and a band pack that
  unpacks past 20 MB is refused when you open it.

## 1.12.1 - 2026-11-04

The first published 1.12 release (v1.12.0 was tagged on 2026-11-02 and never published).

- Timed exercises now show when to play: a beat number, a line that crosses each note on time, and a
  ring that closes on each drum.
- One drum hit now counts once, a hard kick no longer also reads as a snare or tom, and kit set-up
  can go back and relearn a pad.
- The Store app can use a MIDI kit again and says why a kit did not connect.
- A new drum step grades the right drums in order with no clock, and a failed drum bar gets up to 3
  tries.

## 1.11.0 - 2026-10-26

- New: one screenshot per instrument and state (#544)
- New: add kit presets and left-handed setup (#546)
- New: drag each kit piece to where it sits on your kit (#549)
- New: learn my kit's pads over MIDI (#558)
- New: drum kit names and descriptions go through t() (#559)
- New: show R/L sticking as guidance, never judged (#561)
- Fix: draw the kit the way it looks from the throne (#545)
- Fix: first-run stage prompt, translated labels, tidier diagnostics (#551)
- Fix: 24 px floor for every pointer, 44 px labels on touch (#556)
- Fix: translate Settings, Progress and option rows; hide empty sections (#557)
- 66 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.10.0 - 2026-10-22

- New: drum kit record, kit layout and drawn-kit diagram (#206)
- New: percussion clef and drum-kit noteheads (#207)
- New: classify kick, snare and hi-hat hits at an onset (#208)
- New: channel-10 MIDI parts import, export and plan as drum-kit lessons (#209)
- New: drum-kit trainer — kit reading, MIDI/keys/click input, drum sounds (#210)
- New: drum kit hears kick, snare and hi-hat through the microphone (#213)
- Fix: restore refuses a backup with no profile, a newer profile version, or a broken song entry (#214)
- Fix: restore writes the songs first and leaves progress untouched when they fail (#215)
- Fix: the launcher kills its browsers when the test process exits or is signalled (#246)
- Fix: feasibility and difficulty badges meet colour contrast in both themes (#261)
- 321 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.9.0 - 2026-09-24

- New: real-audio evaluation runner reads a labelled corpus manifest; pilot protocol documented (#187)
- New: the progress file now carries the song library too, and restores it (#188)
- New: a captured tune becomes a draft song in the library and gets the full lesson (#193)
- New: Show me is a help event, not a lapse, and an approximate pass gives no level credit (#195)
- New: a failed try names the first thing to fix instead of "try that again" (#197)
- New: a step that fails the same thing twice drops into a short repair, then returns (#199)
- Fix: tag workflows guard the version and the Store package carries the release build (#177)
- Fix: stage labels keep the dark palette in the light theme (#180)
- Fix: one phrase-local clock for playback, capture and judging; rhythm steps judge onsets (#181)
- Fix: a gap between frames ends the note, so rests survive transcription (#182)
- 14 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.8.0 - 2026-09-24

- New: R10 visual polish — one accent, sentence case, 8px spacing (#174)
- Fix: keep variant families to their button's width (#167)
- Fix: read real Guitar Pro 7 files (#168)
- Fix: read real Guitar Pro 5 files (#171)
- Fix: ABC header comments, multi-tune files and bare mid-tune fields (#172)
- Fix: a % in a title, composer or part name survives export and import (#175)
- 5 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.7.0 - 2026-09-23

- New: additive model fields — tempo map, metre/key changes, velocity, part role (#81)
- New: model-pack loader — download on a press, checksum, IndexedDB cache (#82)
- New: light theme that follows the system, with a manual toggle (#87)
- New: fit a song onto guitar, bass or uke strings and frets (#89)
- New: fingerings and positions for violin, viola, cello, bass (#90)
- New: quantise heard notes to the tempo map, with triplets and pickups (#93)
- Fix: Find my range no longer counts the low note's tail as the high end (#85)
- Fix: kill the browser when it misses the DevTools startup window (#119)
- Fix: bar lines follow mid-song metre changes (#120)
- Fix: package lib/ so the Store shell does not crash at launch (#123)
- 73 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.6.0 - 2026-09-23

- New: keyed-woodwind fingering charts for flute, clarinet, oboe and saxophone (#68)
- New: a MODS entry can name its picker parent (#69)
- New: find your own singing range (#70)
- New: turn a decoded audio file into pitch frames and onsets (#71)
- New: capo, alternate tunings and a left-handed view (#73)
- New: brass, bowed strings, recorder and tin whistle become playable (#72)
- New: transcribe a tune from an audio file (#77)
- New: any key of harmonica, and bent notes (#75)
- New: send a song's notes to a MIDI keyboard ("play it for me") (#84)
- New: flute, clarinet, oboe, alto and tenor sax become playable (#78)
- Fix: group a live, cent-wobbly pitch track into whole notes (#74)
- Fix: Find my range keeps the high note; its test stops flaking (#79)
- 2 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.5.0 - 2026-09-21

- New: separate tools from instruments and disambiguate Ear training (#53)
- New: move input setup into a sheet, below choosing an instrument (#54)
- New: the side rail earns its boxes instead of reserving them (#55)
- New: name the drill Interval drill, not a second Ear training (#56)
- New: capture desktop and phone screenshots from the test browser (#58)
- New: collapse the tools and practice rows behind one control each (#57)
- Fix: read the gate and the pitch in one sample, not two (#46)
- Fix: check the asset for THIS tag, not whatever is latest (#48)
- Fix: bind worklet helpers by alias so minification cannot kill the pitch detector (#50)
- Fix: fall back to the main-thread listener when the pitch worklet stops producing frames (#51)
- 9 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.4.0 - 2026-09-21

- New: publish a version.json a stale copy can ask (#40)
- New: a check-for-updates button for the downloaded file (#44)
- Fix: report the built version, not a hardcoded 0.1.0 (#39)
- Fix: let a test wait until the app has actually heard audio (#43)
- 6 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.3.0 - 2026-09-21

- New: a one-command Windows check of the unpackaged shell (#27)
- New: draw the real Store icons and fail the suite on blank ones (#32)
- Fix: earn the connected status and show what the keyboard sends (#22)
- Fix: allow mic and MIDI for the app's own file, guard identity (#20)
- Fix: hold the reading through decay and let a string be locked (#21)
- Fix: send the calibrated gate to the worklet and route the live channel (#23)
- Fix: stamp the appx with the app's own release version (#28)
- Fix: write the Store listing description for shoppers, not maintainers (#30)
- Fix: a wobbling player reaches "tuned"; only a wrong note wipes the hold (#33)
- 7 more changes (tests, docs, maintenance and smaller features and fixes); see the release page

## 1.2.0 - 2026-09-20

- New: add oboe and mallet percussion (#13)
- New: synthesize instrument-family-shaped reference tones (#12)
- New: piano hands-together (MIDI exact, mic approximate) (#14)
- Fix: sample the deaf window at its own midpoint, not a fixed 400ms (#16)
- Fix: floor every browser wait so a loaded box cannot fail correct code (#17)
- Fix: measure a clean take's tempo rise from the take, not the run's start (#18)
- Fix: credit every ready instrument's mastery, not just the original seven (#15)
- 1 more change (tests, docs or maintenance); see the release page

## 1.1.0 - 2026-09-20

- New: wire the real spaced-repetition model into the trainer (#7)
- New: make the five fretted variants playable (#9)
- Fix: tear a panel down on close instead of stacking it (#6)
- Fix: kill Chromium's whole process group, not just the parent (#8)
- Fix: derive pitch-detector frame size per instrument (#10)
- 1 more change (tests, docs or maintenance); see the release page

## 1.0.1 - 2026-09-20

- Fix: deploy the phone copy on the tag push (#3)
- Fix: explain silent input instead of ignoring a strum (#4)
- 1 more change (tests, docs or maintenance); see the release page

## 1.0.0 - 2026-09-19

- New: v1 chain — source tree, build, judging fixes, release gate (#2)
- 1 more change (tests, docs or maintenance); see the release page
