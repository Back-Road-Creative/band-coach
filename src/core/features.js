// Feature switches: one per feature that shipped together, so a feature that misbehaves in a
// release can be turned off in the next one without reverting the others. Plain constants, read
// at build time; there is no remote switch and nothing is fetched.
export const FEATURES = Object.freeze({
  // Gap 2: a song's backing recording under its lessons (src/ui/songs/backing-ui.js).
  backingTracks: true,
  // Gap 1: mute a part of a recording, Windows app only (src/ui/songs/mute-part.js).
  muteParts: true,
  // Play view: the instrument picture following the music, NOW and NEXT (src/ui/songs/play-view.js).
  playView: true,
  // Wait for me: the try holds at each cue until it is played (src/ui/songs/try-run.js).
  waitForMe: true,
});
