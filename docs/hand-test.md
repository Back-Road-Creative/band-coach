# Hand test sheet

The sheet a person fills in for the release hand test, then pastes into the Manual row of
[release-acceptance-record.md](release-acceptance-record.md). The steps themselves are in the
README: [Before announcing a release: a five-minute human check](../README.md#before-announcing-a-release-a-five-minute-human-check).
Run them on the file the record's "Candidate artifact" row names. Fill in every row you can; write
`not run: <why>` for a row you could not do, never leave it blank.

For the nine every-release rows (sections 2b, 2c and "Mute a part"), [real-use-run-sheet.md](real-use-run-sheet.md)
puts them in one 15-minute order on the preview of main: its Run sheet screen lists them, loads a
test song with its recording, and copies the results.

## 1. Person-only README steps

The README holds the wording and what failure looks like. Write Pass or Fail, with one line on
what you saw.

| README step | What it covers | Pass/Fail | What you saw |
|---|---|---|---|
| 2 | MIDI keyboard | | |
| 3 | Microphone instrument | | |
| 4 | Tuner | | |
| 7 | Drum kit (fill in section 2 as well) | | |
| 8 | Phone | | |

For step 3 on a guitar, the lane's G1 prints the filled result for you: see [The guitar takes (G1)](windows-lane.md#the-guitar-takes-g1).

## 2. Drum kit, pad by pad

On an electronic kit the lane fills this section in: run the kit check (K2,
[windows-lane.md](windows-lane.md#the-kit-check-k2)), hit each pad when your terminal says to, and
it prints these tables filled from what the app showed. Paste them here. It uses a fresh Chrome
profile and plays no exercise, so README step 7's "Start" part in section 1 is still yours.

By hand: pick "Drum kit", connect the kit the way you really play it, open "Set up input" and go
through the set-up sheet. Then hit each pad once, in the order below, and copy the line the app
shows.

| Row | Value |
|---|---|
| Saved pad list before (the list under "Hit each pad" on the set-up sheet, or "none") | |
| Saved pad list after a full "Hit each pad" | |

| Pad | Expected heard line | Heard | Pass/Fail |
|---|---|---|---|
| Kick | Kick heard — start an exercise to see it judged. | | |
| Snare | Snare heard — start an exercise to see it judged. | | |
| Hi-hat closed | Hi-hat closed heard — start an exercise to see it judged. | | |
| Hi-hat pedal | Hi-hat pedal heard — start an exercise to see it judged. | | |
| Hi-hat open | Hi-hat open heard — start an exercise to see it judged. | | |
| Floor tom | Floor tom heard — start an exercise to see it judged. | | |
| Mid tom | Mid tom heard — start an exercise to see it judged. | | |
| High tom | High tom heard — start an exercise to see it judged. | | |
| Crash | Crash heard — start an exercise to see it judged. | | |
| Ride | Ride heard — start an exercise to see it judged. | | |

A row passes only when the heard line names the piece you hit. A snare that reads "High tom" is a
fail, even if every other pad is right. If the line says "learned", a saved pad list overrode the
General MIDI layout for that pad: write the saved list in the "before" row and say so in the
Heard cell. That is not itself a fail, but a wrong name under a learned pad is.

## 2b. Backing tracks and strum-along (every release)

These five rows go into the release record under exactly these names; the release is refused
until each has a result (`docs/required-real-use-rows.json`, `build/check-acceptance-record.mjs`).
Use a real band recording of a song you have a chart for.

| Row | What to do | Pass when | Result |
|---|---|---|---|
| W8 backing track in real Chrome | Real Chrome on Windows. Add the recording to the song, Set timing, play a lesson step. | The recording starts on the count-in's downbeat and stays with the clicks to the end of the phrase, at full speed and on the slow step. | |
| K3 real kit along a backing track | Your e-kit over MIDI, the same song's drum chart, on headphones. On the Xkorce kit (4 drums, 3 cymbals) plug in by USB, choose **Electronic kit** and the **4 drums, 3 cymbals (electronic)** layout, and run **Hit each pad** first; note the saved list and whether the hi-hat pedal sent a note, a position (CC4), or both. Then play three steps along with the track. | Hits you play in time are marked in time; a deliberately late bar is marked late. | |
| G2 real guitar strum-along | Real guitar into the mic, on headphones, a chord-chart song. Then once on speakers. | On headphones, chords played on the beat pass. On speakers, Check the microphone refuses. | |
| Hand check: backing track and strum-along | Listen to the slowed step and the muted part. | The slow step sounds clean (no warble that hides the beat) and the level never jumps. | |
| S1: packaged app separates a real song on a Windows machine | Run the `store-package` workflow by hand with **real_song** ticked. On GitHub's Windows machine the packaged app mutes the drums of a real recording (a CC BY 4.0 album track built from its own stems, `store/scripts/s1-song.mjs`), and `s1-score.mjs` scores the kept track against the true drumless mix. Record the run link and its numbers. (Reworded 2026-12-19, agreed with Joe: any Windows machine, not only Joe's PC. Speed on Joe's PC is still unmeasured.) | The run passes: the app finishes with no error and full length, the parts add back to the mix, and the kept track is at least 3 dB closer to the true drumless mix than the untouched mix is. | |

## 2c. Play view and Wait for me (every release)

These three rows go into the release record under exactly these names, like the rows above. Use a
real song lesson in Songs (Learn or Rehearse), on the instrument you really play.

| Row | What to do | Pass when | Result |
|---|---|---|---|
| P1 drums: which pad next, within five seconds | Your kit, a drum song's timed step. Press **Your turn** and look at the picture only. | Within five seconds, can you tell which pad to hit next? Yes, every time you look. | |
| P2 guitar: which string and fret next, within five seconds | Your guitar, a melody song's timed step. Press **Your turn** and look at the screen only. | Within five seconds, can you tell which string and fret to play next, and which strings stay open? Yes, every time you look. | |
| P3 Wait for me never held on a note you had played | Tick **Wait for me** on a timed step and play the whole passage, on drums over MIDI and on the guitar into the microphone. Play some notes right and some wrong. | Did wait mode ever hold on a note you had played? No. It waited only on notes you had not played yet, and **Skip this one** (or the space bar) always moved on. | |

### Mute a part (Windows app)

A required release row (`docs/required-real-use-rows.json`), as is the Windows app's separator on a
real song (S1). Run it in the installed Windows app with a real band recording.

| Row | What to do | Pass when | Result |
|---|---|---|---|
| Hand check: muted part | Open a song, press **Add backing track**, pick the recording under **Recording to mute**, leave **Drums** ticked and press **Mute and keep as backing track**. Play the lesson's first step. Does the muted track sound right to you? Then press **Draft a drum chart from the drums** and look over the draft. | The drums are gone or faint, the rest sounds like the song (no warble, dropouts or a jump in level), and the lesson stays in time with it. The draft's kicks and snares land on the right beats; the hits it is unsure of are listed. | |

## 3. What to send back

1. The filled tables above, verbatim (paste them as they are; do not summarise).
2. The copy you tested: Chrome (with its version) or the Store app.
3. The file's sha256, from `band-coach.html.evidence.json` beside the staged file. If you
   downloaded the file instead, run `sha256sum band-coach.html` and say which it is.
4. The machine, the kit or keyboard model, and the time you took.
