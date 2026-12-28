# Real-use run sheet

The nine rows in [required-real-use-rows.json](required-real-use-rows.json), in one sitting of about
15 minutes. The sheet is in the app: the **Run sheet** button in the orange PREVIEW strip (preview
and Windows test build only, never a release). Full wording of each row: [hand-test.md](hand-test.md).

1. **PC, Chrome**, kit plugged in by USB. Open `https://back-road-creative.github.io/band-coach/preview/`
   and press **Run sheet**.
2. **Ready check.** Each line is green, or says what to do with its button beside it (Connect MIDI,
   Hit each pad, Allow microphone, Load test song). Its first line is the commit.
3. **Rows** (W8, K3, P1, P3 drums half). Do the step, press **Pass** or **Fail**, add one line.
   Answers are saved as you go.
4. **Copy results** and paste them to whoever keeps the record. What is copied is shown above the button.
5. **Phone**, same address: **Run sheet**, its rows (G2, P2, P3 guitar half), **Copy results** or
   **Share results**.
6. **Windows app** test build: **Run sheet**, its two hand checks, **Copy results**.

Wrong device guessed? Press **PC Chrome**, **Phone** or **Windows app** at the top of the sheet.

Filled in for you: the commit, the browser and version (or "Windows app"), the device, the date,
and for K3 the saved pad list and what the hi-hat pedal sent. **Load test song** adds a drum chart
with its recording as the backing track, and **Open test song** opens it; in the Windows app **Use the test recording** picks that
recording under Recording to mute. The phone rows use "Red River Valley (chords)" and "Hot Cross
Buns", already in Songs. P3 is one row in two halves; the copied text says which. S1 is run for you.
The preview keeps its own data and never touches the live app's.

Test song: "Extraordinary", from Extraordinary by Tom McKenzie, CC BY 4.0
(<https://zenodo.org/records/19683001>): the album's stems summed to mono, with a drum chart made
from its drum stems. The Ready check gives the measured distance between chart and drums. It is a
file beside the preview page, never in the page or in a release.

**Whoever keeps the record:** before the sitting, start `store-package` with **real_song** (S1) on
the preview's commit and send the link its summary page gives to `band-coach-windows-test.zip`
([store/README.md](../store/README.md#trying-the-windows-app-on-your-own-pc): extract, double-click
**Install Band Coach test.cmd**). After it, save each device's copied text to a file and run
`node build/record-results.mjs pc.txt phone.txt windows.txt`: it writes one row per name into the newest
`## Candidate:` table of [release-acceptance-record.md](release-acceptance-record.md), P3 once from
its two halves, naming the copy and where it ran, and says which rows are still missing. Results count only when the
release's candidate is that commit, or a later one that changes only `docs/`. A row written **open**
or **device-only** does not count.
