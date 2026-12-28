# Real-use run sheet

The nine rows in [required-real-use-rows.json](required-real-use-rows.json) in one sitting, about
15 minutes. Each row's full wording is in [hand-test.md](hand-test.md) (sections 2b and 2c and
"Mute a part"); this sheet puts them in an order one person can do them in, on the preview.

## Before you sit down

- **The commit.** Open `https://back-road-creative.github.io/band-coach/preview/`. The orange strip
  says PREVIEW; the footer at the bottom of the page says "preview of main at `abc1234`". Write that
  commit down. Your results count for a release only when the release's candidate is that commit,
  or a later commit that changes only `docs/`.
- **S1 and the Windows app.** On GitHub: Actions, store-package, Run workflow, branch `main`, tick
  **real_song**. Check that the run's commit is the one in the footer. When it finishes, its summary
  page has a link to `band-coach-windows-test.zip`: download it, extract it and double-click
  **Install Band Coach test.cmd** ([store/README.md](../store/README.md#trying-the-windows-app-on-your-own-pc)).
  Nothing has to be installed first.
- **Kit.** The Xkorce kit plugged into the PC by USB.
- **Have ready.** A real band recording of a song you have a drum chart for, the guitar,
  headphones, and the phone.
- The preview keeps its own data, apart from the live app. It starts empty: add the song and its
  recording in it. Nothing you do in it touches your progress in the live app.

## The run

| # | Row | Where | Step | Pass when |
|---|---|---|---|---|
| 1 | W8 backing track in real Chrome | Chrome on Windows, preview link | Add the recording to the song, press **Set timing**, play a lesson step. Then the slow step. | The recording starts on the count-in's downbeat and stays with the clicks to the end of the phrase, both speeds. |
| 2 | K3 real kit along a backing track | Same, headphones on | Choose **Electronic kit**, the **4 drums, 3 cymbals (electronic)** layout, run **Hit each pad**. Note the saved list and whether the hi-hat pedal sent a note, a position (CC4) or both. Play three steps of the drum chart along with the track; make one bar late on purpose. | Hits in time are marked in time; the late bar is marked late. |
| 3 | P1 drums: which pad next, within five seconds | Same | A drum song's timed step. Press **Your turn** and look at the picture only. | You can tell which pad is next within five seconds, every time you look. |
| 4 | P3 Wait for me never held on a note you had played (drums half) | Same | Tick **Wait for me** on a timed step. Play the passage, some hits right, some wrong. | It never holds on a hit you played. **Skip this one** or the space bar always moves on. |
| 5 | G2 real guitar strum-along | Phone, preview link | A chord-chart song from the Songs list. Guitar into the phone's mic, headphones on, play the chords on the beat. Then take the headphones off and press **Check the microphone**. | On headphones, chords on the beat pass. On the speaker, the check refuses. |
| 6 | P2 guitar: which string and fret next, within five seconds | Phone | A melody song's timed step. Press **Your turn** and look at the screen only. | You can tell which string and fret is next, and which strings stay open, within five seconds, every time. |
| 7 | P3 (guitar half) | Phone | **Wait for me** on a timed step, guitar into the mic, some notes right, some wrong. | Same as row 4. Write rows 4 and 7 as one P3 result. |
| 8 | Hand check: muted part | Windows app | Open the song, **Add backing track**, pick the recording under **Recording to mute**, leave **Drums** ticked, **Mute and keep as backing track**. Play the first step. Then **Draft a drum chart from the drums**. | Drums gone or faint, the rest sounds like the song, the lesson stays in time. The draft's kicks and snares land on the right beats. |
| 9 | Hand check: backing track and strum-along | Windows app | Play the slow step with the muted track from row 8. | The slow step sounds clean (no warble that hides the beat) and the level never jumps. |
| 10 | S1: packaged app separates a real song on a Windows machine | GitHub, the run you started | Open the run. Copy its link and the numbers it printed. | The run passed, and the kept track is at least 3 dB closer to the true drumless mix. |

## Where the results go

In [release-acceptance-record.md](release-acceptance-record.md), in the newest `## Candidate:`
section's table, one row per name, spelled exactly as in the table above (P3 once):

```
| W8 backing track in real Chrome | Pass. <one line on what you saw>. Preview of main at abc1234, Chrome <version> on Windows, 2026-12-21. |
```

Write Pass or Fail and one line. Name the copy (preview commit, or the Windows app from the
store-package run, with its link), the browser or phone model, and the date. For K3 add the saved
pad list and what the hi-hat pedal sent. A row written **open** or **device-only** does not count;
the release check refuses it.
