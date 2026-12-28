# Changelog

Built from the published GitHub releases, newest first. Each section is a short
summary of that release's notes; the full list is on the release page.

## Unreleased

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
- Fix: a try's result shows once, in the lesson. The line above the panel still carries it for screen
  readers, but no longer repeats it on screen or pushes the page down.
- Fix: on a phone, Practice's fret numbers and the note name inside a dot are at least 10 px (they were
  about 6.5), and the dot grows to hold its name.
- Fix: text that used a typed double hyphen ("your first sitting here -- play what the screen asks", the
  kit's "heard -- start an exercise" line, the range test and theory and pathway lines) uses a real dash.
- New: a preview of `main` at `/band-coach/preview/`, published on every push to `main` that passes
  CI, so the next version can be tried on a phone before release. It says PREVIEW on every screen,
  keeps its own progress and songs apart from the released app (neither one's Erase all touches the
  other), and never offers an update. A push to `main` leaves the live copy exactly as released.
  `docs/real-use-run-sheet.md` runs the release's nine real-use rows on it in one sitting.
- Fix: a Songs try's marks row ("How each note went") and Wait for me's line keep their place from
  the start (an empty row at rest, the try's marks after it, with the result line on top), so pressing
  Your turn, the marks coming in and the try ending no longer push the Learn / Rehearse / Check row
  and the buttons under it down.
- Change: Check draws no strip during a try; the count-in is heard and "Counting in…" shows under
  Your turn (the strip used to show the count-in and then disappear).
- Fix: a drum step's result no longer reads "Notes: Miss" beside "Which drum: Right". It lists
  **Hits** with how many were not played ("Hits: Miss (1 not played)"), Timing and Which drum ("Close enough" when
  it passed with a hit on the wrong drum), and drops Notes, Holding notes and In tune, which never
  apply to drums.
- Fix: on a phone the fixed Play it / Your turn / Next bar no longer covers Export, Share, Save a
  copy, Print, Download sheet or the song library at the bottom of the page, and the blank band it
  left inside the lesson is gone.
- Fix: changing the kit in Set up my kit (layout, type, left-handed, pieces) redraws an open Songs
  lesson's kit picture at once.
- Fix: Practice's fretboard string names are readable on a phone (at least 11 px, they were about 7),
  still clear of the open-string dot.
- Change: Add a song's box reads "Recording file has more than one note at a time": it only changes
  how a recording file is written down.
- Change: left-handed guitar, bass, ukulele, mandolin, banjo and bowed strings now show the usual left-handed view, flipped left to right (nut and first fret on the right, string 1 still on top), in Practice, Songs, the chord boxes (low string on the right) and How to play it; the Songs strip keeps string 1 on top.
- Change: Spanish is removed (English only) because it was half-done, unreviewed, and every change had to add it; a saved Spanish choice or backup loads in English.
- Fix: the banjo's short 5th string is drawn the same way everywhere: Practice's fretboard starts it
  at the 5th fret (and never shows a fretted note on it), and How to play it gives it no cells for
  frets 1 to 4, as Songs already did.
- Fix: in Practice the open-string dot no longer crowds the end of its string's label on a phone.
- Fix: on a wide screen the Songs kit picture uses the panel's width (up to 860 px, held to the
  screen's height) instead of 560 px; High tom, Mid tom and Floor tom are written on two lines inside
  their rims instead of running over them.
- Fix: the Songs kit picture's hidden "next" tags no longer carry the word; only the tags on show do.
- Fix: Practice on drums no longer has an empty dark band above the kit on a phone.
- Change: the instrument cards and the "How this one works" line no longer show "Chart not yet
  checked" or "Not yet checked by a player".
- Change: Settings > How this works says in one sentence what note detection was measured on,
  instead of a list of raw scores (the figures stay in docs/capabilities.md).
- Change: guitar, bass and the other fretted instruments no longer show "Written for Guitar: an
  octave higher than it sounds." on every lesson (they read the picture and the tab, by fret). A
  capo or tuning still has its line, and a B flat clarinet still says it is written a tone higher.
- New: a short **Play a real song** line under Add a song: a real song comes in as its tab or sheet
  music file (Guitar Pro, MusicXML, MIDI or ABC).
- Change: Add a song says its name once, starts with one **Choose a file** button and a plain line
  naming the kinds of file, then the recorder ("Sing, hum or play into the mic") with no empty bar or
  gap before Record. The backing-track picker is the same kind of button (no unstyled browser control,
  which looked broken in dark mode).
- Change: the two "both hands" starter pieces are listed on keyboards only (they are keyboard pieces).
- New: **Set up my kit** under the kit in Practice and beside the kit picture in a Songs lesson opens
  the kit set-up in one tap. The first time you choose the drum kit, "What kind of kit?" is asked once
  (it can be skipped and blocks nothing).
- Fix: picking the "Compact electronic kit" layout sets the kit type to Electronic.
- New: every lesson step shows "Step N of M", and one line under Learn / Rehearse / Check says what
  the chosen mode does.
- New: **Play it through** on every song lesson: one tap to the lesson's last step, the whole piece
  with the picture, judged by the same rule.
- Change: an open song keeps Edit notes, Play along and Add backing track above the lesson; Export,
  Share, Save a copy, Print and Download sheet (SVG) moved below it, still one tap each, so the lesson
  starts near the top of a phone screen.
- Fix: result words that did not fit. A clapped step's extra sound is "an extra clap", never a note
  name; a guitar is no longer told "keyboards are always in tune" (a fretted note's pitch is set by
  the fret); a drum step's Notes line says drums have no pitches instead of calling them clapped; a
  passing timing with Early or Late marks reads "Timing: Close enough".
- Fix: on a step that is not timed, and on a beat Wait for me held, a right note or drum is marked
  "Right" (in the row, its key and the line above it), not "On time".
- Fix: an untimed step ("in order, any speed", drums and chord shapes) no longer shows an empty black
  strip during a try; the count-in is heard only.
- Fix: a timed step shows its strip, still, from the start, so pressing Play it or Your turn no longer
  pushes the buttons below it down (and they no longer jump back when playback ends).
- Fix: under a capo, the Songs fretboard now names each string by the note it sounds with the capo on,
  as Practice does; the strip, the tab and the chord words follow the same rule.
- Fix: chord boxes and chord shapes follow your capo and alternate tuning (before, a capo left the box
  showing open-position shapes that gave the wrong chord). The words and the boxes always match.
- Fix: ukulele chord shapes are the standard ones (C 0003, G 0232, F 2010, Am 2000), not shapes built
  around the high G string; banjo shapes keep the short 5th string open.
- Fix: a strum try no longer shows a second "Next: X" line beside the chord box; the strum row now lights
  on the same clock as the boxes.
- New: during a try the fretboard and the keyboard mark the note played last (neutral "Heard" until the
  try ends, as the row of marks does).
- Fix: on an untimed "Play the notes" step the fretboard or keyboard moves on with each right note.
- New: on the keyboard a note still held from an earlier one stays lit, paler, with the word "hold".
- Fix: the NEXT ring no longer overlaps the NOW dot on a crowded fretboard; at most eight frets show at
  a time.
- Fix: the banjo's short 5th string is drawn from the 5th fret and is only played open (notes that were
  placed on frets it does not have now go to another string).
- New: **Wait for me** in Songs (Learn and Rehearse, timed steps). The music, the picture, the strip,
  the clicks, the other hand and the backing recording stop at each note until you play it. A wrong
  note does not move it on; **Skip this one**, the space bar or a foot switch always does. A drum
  the microphone cannot name (toms, crash, ride) is never waited for, and one line says so. Held
  notes are marked on what you played and the order, not timing. Saved with your settings.
- New: marks as you play. Each note gets its mark (on time, early, late, missed, wrong, extra) as it
  happens, under the strip, on the strip and on the pad you hit; the result shows the same marks.
  Notes on a keyboard or guitar show a neutral ring until the try ends. Check shows none of it.
- Fix: the result's "N of M notes" now counts the notes marked on time, early or late, so it always
  matches the row of marks (a hit far off or on the wrong drum is no longer counted). Pass and fail
  are unchanged.
- Fix: with **Wait for me**, a wrong drum while a beat is held now shows on the strip and the row of
  marks, not only on the pad; with a MIDI kit connected, a sound the microphone hears no longer
  releases a held beat; a try failed only by extra hits while it waited says so in one line.
- New: a key under the row of marks shows what each mark means (only the ones in use).
- Fix: the last try's row of marks no longer stays under the next step after a pass.
- Fix: with reduced motion the strip could show the previous drum for a whole beat (and the drum
  view's safety check then took the picture away); the "next" tag no longer covers the hi-hat's
  "open" or "pedal" word or a drum's name; "Hi-hat closed" on the strip is no longer squeezed.
- Change: a try ends by itself one beat after the passage (1.5 seconds after the last note on a step
  with no clock). **Stop and check** stays.
- Change: the marks read a hit the way Practice does: more than 150 ms off is "missed", and a wrong
  note at the right moment is "wrong". Pass and fail are unchanged.
- Change: on the drums-in-order step a wrong hit now moves the picture on and is marked wrong, as the
  score already counted it.
- New: guitar, bass, ukulele, mandolin and banjo lessons in Songs show a fretboard under the step
  title: one dot per note at the string and fret the tab chose, an open string as a ring marked 0,
  the next note in a dashed ring with the word "next". It follows **Play it**, **Watch and listen**
  and a timed try, honours left-handed, capo and tuning, and shows only the frets the step needs.
- New: keyboard lessons show a strip of keys with the keys to play now and next (and R or L when the
  song has two hands); the finger line stays.
- New: the strip under the picture names every block: one row per string with the fret for the
  guitar family, the note letter (and hand) for the keyboard.
- New: chord songs show a chord box per chord (O open, X not played, base fret away from the nut);
  the box being strummed and the next one are marked. The shapes in words stay for screen readers.
- Change: the tab is redrawn sharp, with bigger fret numbers spread across the width by time, string
  letters at the left and an open string's 0 in a ring; with the staff it is now the "Sheet music"
  choice.
- Change: guitar-family and keyboard lessons no longer have "How to play this" (the picture replaces
  it; it lit every place a note can be played). Bowed, wind, brass, voice, harmonica and mallet
  lessons keep it. A rhythm step no longer shows the tab or the finger line.

- New: drum lessons in Songs show your kit as a picture under the step title. The drums to hit
  now are filled inside a solid ring, the next ones have a dashed ring and the word "next"; they
  follow **Play it**, **Watch and listen** and a timed try, and the strip under it runs during
  Watch and listen too. The in-order step moves on only when the right drums are hit. Check shows
  none of it. **Show: Picture / Sheet music / Both** is a saved choice. A check compares what the
  picture and the strip show with the lesson at every beat and takes the targets off if they ever
  disagree.
- Change: drum lessons no longer have "How to play this" (the picture replaces it), and the timed
  rhythm step on a kit is called "Play the beat in time".
- New: My drum kit asks what kind of kit (acoustic or electronic). An electronic kit gets help
  words for pads and pedals, never a rim shot or bell; the acoustic words are unchanged.
- New: kit layouts are one data table, with a new "4 drums, 3 cymbals (electronic)" layout for
  small e-kits such as the Xkorce kit. Standard and Compact are unchanged.
- Change: a Songs lesson's "Play it on…" shows only the instrument in use; the other instruments
  are behind one "Other instruments" button.
- Fix: a drum lesson on the kit no longer shows a "Play it on…" row with only the drum kit in it. In
  other lessons the card in use comes first with **Other instruments** beside it, and that button
  stays put when the other cards open below.
- Fix: a try failed only by extra hits says so: the lines under the result keep a right drum or
  timing as "Right" and add "Extra hits: Miss (N more than this step allows)", and on drums with
  **Wait for me** off one line says the extra hits failed it. Pass and fail are unchanged.
- Fix: a microphone sound the judge forgives no longer takes the last hit's mark off the drum picture.
- Fix: the hi-hat's dashed "next" ring no longer runs through the "open" word, on any layout or hand.
- Fix: picking the "4 drums, 3 cymbals (electronic)" layout sets the kit type to Electronic.
- Fix: the drum view's safety check now looks at every beat, even when the browser tab stalls.
- Fix: Practice's "early" and "late" words under a rhythm bar are at least 12 px on a phone.
- New (Windows app): the shell can separate a song into drums, bass, vocals and other on the
  CPU, fully offline, and give back the song without the parts you mute. It runs Deezer's
  Spleeter 4-stem models (MIT) on onnxruntime-node in a utility process; the page reaches it
  only through a three-call bridge, and main checks every request. The page's controls come
  separately.
- CI: a known-answer separation check with the real models, and the packaged app's launch check
  now separates a short synthetic song. The throwaway separation spike is removed.
- Fix (Songs, drum kit): with a MIDI drum kit connected, a sound the microphone hears but cannot
  name (room noise, the kit's own speaker) is no longer counted before your first MIDI hit, so it can
  no longer fail a try as extra hits (Wait for me included) or take a beat's place in "Play the drums
  in order". The app takes a port for a drum kit once its pads are learned (Hit each pad) or it sends
  a note on MIDI channel 10; a MIDI keyboard beside an acoustic kit leaves the microphone as the kit,
  and the screen says so. A drum kit played through the microphone alone is heard as before (#638).
- Fix (Songs, Wait for me): the picture no longer stays on the previous beat while the try waits on
  this one. Held song time read back a rounding error before the beat's start, about one try in
  fifteen.
- CI: the development tests run in three parallel jobs, split by how long each test file took
  (26 minutes in one job before, against a 30-minute limit); the weekly current-browser run uses the
  same split on stable Chrome and Chrome beta, and a run that is cancelled or runs out of time now
  opens its issue too. Every CI job, the release run included, fails with a plain message once it
  uses 80% of its time limit.
- The one size limit is now on the file you download: 1 MB (it is 951,253 bytes). The separate
  limit on the development build is gone.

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
