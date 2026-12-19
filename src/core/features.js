// Feature switches: one per feature that shipped together, so a feature that misbehaves in a
// release can be turned off in the next one without reverting the others. Plain constants, read
// at build time; there is no remote switch and nothing is fetched.
export const FEATURES = Object.freeze({
  // Gap 2: a song's backing recording under its lessons (src/ui/songs/backing-ui.js).
  backingTracks: true,
  // Gap 1: mute a part of a recording, Windows app only (src/ui/songs/mute-part.js).
  muteParts: true,
});
