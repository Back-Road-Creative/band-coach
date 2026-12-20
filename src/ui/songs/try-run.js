// One Songs try (src/ui/songs.js startRecording -> finishRecording) on the
// Part C modules: the wait clock and the gate that books sound around its holds
// (src/song/wait-clock.js, wait-gate.js), the live marker (live-marks.js) and
// the end on its own (auto-end.js). Every module reads the step's ONE cue list.
//
// Three frames, all from the try's start (startSec, api.now()'s units):
// - audio: api.now();
// - wall: audio - startSec - latency, the judge's frame (an input stamped at
//   audio A was played at wall A - startSec - latency); sound for wall w is
//   booked at audio startSec + w, as the try always did;
// - song: the cue list's seconds. Without wait mode song = wall; with it, the
//   wait clock maps wall to song and holds song time on a cue until it is played.
// The judge, the live marks and the end all read song time, so a held cue is
// judged on what was played and in what order, not on its timing.
import { createWaitClock } from '../../song/wait-clock.js';
import { createGate } from '../../song/wait-gate.js';
import { createLiveMarker } from '../../song/live-marks.js';
import { autoEndSec } from '../../song/auto-end.js';
import { passesRule } from './practice.js';

const LOOK = 0.15;

// `midiKit()`: a MIDI kit is connected. With one connected, or once the kit has
// sent a note this try, a microphone hit never releases a held cue: the mic hears
// the room (and the e-kit's own sound), and the judge drops mic hits once MIDI plays.
export function createTryRun({ list, notes, judgeOptions, passRule, wait, startSec, latencyMs, now, midiKit = () => false }) {
  const lat = (latencyMs || 0) / 1000, cues = list.cues;
  const clock = wait ? createWaitClock({ cues, now: 0, policy: judgeOptions.policy }) : null;
  const gate = clock && createGate({ clock, cues });
  const marker = cues.some((c) => c.kind !== 'chord') ? createLiveMarker({ cues, notes, judgeOptions, passRule }) : null;
  const timed = !!cues.length && cues[0].startSec != null;
  const wall = (audio) => audio - startSec - lat;
  const song = (w) => (clock ? clock.songAt(w) : w);
  let doneAt = null, sawMidi = false;
  const held = new WeakSet(); // inputs made while a cue was held
  const run = {
    wait: !!clock,
    // The time the views follow, in api.now()'s units: frozen on a held cue.
    now() {
      const a = now(), w = wall(a);
      return !clock || w < 0 ? a : startSec + clock.tick(w).songSec + lat;
    },
    // An input as a listener stamped it (atSec from the try's start, latency not yet taken off).
    // Returns the input as the marks hold it, so a view can find its mark.
    input(ev) {
      const w = ev.atSec - lat, x = { ...ev, atSec: song(w), wallSec: w };
      if (ev.source === 'midi') sawMidi = true;
      if (clock && clock.tick(w).holding) held.add(ev);
      if (clock && !(ev.source === 'mic' && (sawMidi || midiKit()))) clock.onInput({ ...ev, atSec: w });
      if (marker) marker.onInput(x);
      return x;
    },
    skip() { if (clock) clock.skip(wall(now())); },
    // Book a sound for song time `s`; play(audioSec) runs once the held clock says when.
    sound(s, play) { gate.add(s, (w) => play(startSec + w)); },
    // The judge's view of the try's events: the same mapping the live marks were fed.
    // `held`: made while a cue was held (heldExtrasOnly).
    judged: (events) => events.map((e) => ({ ...e, atSec: song(e.atSec - lat), ...(held.has(e) ? { held: true } : {}) })),
    // Song time for the marks; wall time for the partner-drum moment, which runs on while song time holds.
    marks() { const w = wall(now()); return marker ? marker.marksAt(song(w), w) : null; },
    // Called often: books what is due, and says whether the try is holding and whether it is over.
    pump() {
      const a = now(), w = wall(a), s = song(w);
      const st = clock ? clock.tick(w) : null;
      if (gate) gate.pump(a - startSec, LOOK, w);
      if (!timed && doneAt === null && marker) {
        const m = marker.marksAt(s);
        if (m.cues.every((c) => c.targets.every((x) => x.verdict !== null))) doneAt = s;
      }
      const end = autoEndSec(list, { doneAtSec: doneAt });
      return { holding: !!(st && st.holding && w >= 0), cue: st ? st.cueIndex : null, ended: end !== null && s >= end };
    },
  };
  return run;
}

// Did the try fail only on extra hits made while a cue was held (wait mode)?
// The pass rule stands; this only lets the result say so plainly.
export function heldExtrasOnly(result, passRule) {
  const list = result.extras.list, kept = list.filter((e) => !e.held);
  return kept.length < list.length && !passesRule(result, passRule) && passesRule({ ...result, extras: { count: kept.length, list: kept } }, passRule);
}

// Did the try fail only on its extra hits (held or not)? Says so plainly; the pass rule stands.
export const extrasOnly = (result, passRule) => !passesRule(result, passRule) && passesRule({ ...result, extras: { count: 0, list: [] } }, passRule);
