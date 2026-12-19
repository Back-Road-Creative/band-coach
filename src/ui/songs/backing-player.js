// Plays one stretch of a song's backing recording under a lesson step (Gap 2).
//
// A slow step plays its stretch slower at the same pitch through the app's own WSOLA stretcher
// (src/audio/stretch/wsola.js), one phrase at a time, so nothing has to stretch the whole song
// up front. Every play goes through a short fade and a limiter: the track starts at a
// conservative level and can never jump to a sudden full-volume start (headphones, hearing
// safety). The AudioContext and decoded AudioBuffer come from the caller.
import { stretch } from '../../audio/stretch/wsola.js';
import { BACKING_DEFAULT_LEVEL, BACKING_FADE_SEC, levelToGain } from '../../core/backing-gates.js';

export function createBackingPlayer(actx, buffer) {
  const limiter = actx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.1;
  const master = actx.createGain();
  master.gain.value = levelToGain(BACKING_DEFAULT_LEVEL);
  master.connect(limiter);
  limiter.connect(actx.destination);

  let level = BACKING_DEFAULT_LEVEL;
  let playing = [];
  const cache = new Map();

  // The segment as its own AudioBuffer, stretched when rate < 1 (cached per segment+rate).
  function segmentBuffer(fromSec, toSec, rate) {
    const sr = buffer.sampleRate;
    const a = Math.max(0, Math.floor(fromSec * sr));
    const b = Math.min(buffer.length, Math.ceil(toSec * sr));
    if (b <= a) return null;
    const key = a + ':' + b + ':' + rate.toFixed(4);
    if (cache.has(key)) return cache.get(key);
    const chans = [];
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      let d = buffer.getChannelData(c).subarray(a, b);
      // The stretcher goes no slower than half speed per pass, so slower rates take two passes.
      let r = rate;
      while (r < 0.5 - 1e-9) { d = stretch(d, 0.5, { sampleRate: sr }); r /= 0.5; }
      if (Math.abs(r - 1) > 1e-6) d = stretch(d, r, { sampleRate: sr });
      chans.push(d);
    }
    const out = actx.createBuffer(chans.length, chans[0].length, sr);
    chans.forEach((d, c) => out.copyToChannel(d, c));
    if (cache.size > 24) cache.delete(cache.keys().next().value);
    cache.set(key, out);
    return out;
  }

  // Plays fromSec..toSec of the recording starting at audio-clock time `at`, at `rate`.
  function play({ fromSec, toSec, at, rate = 1 }) {
    const seg = segmentBuffer(fromSec, toSec, rate);
    if (!seg) return () => {};
    const src = actx.createBufferSource();
    src.buffer = seg;
    const fade = actx.createGain();
    const t0 = Math.max(actx.currentTime, at);
    const end = t0 + seg.duration;
    fade.gain.setValueAtTime(0, t0);
    fade.gain.linearRampToValueAtTime(1, t0 + BACKING_FADE_SEC);
    fade.gain.setValueAtTime(1, Math.max(t0 + BACKING_FADE_SEC, end - BACKING_FADE_SEC));
    fade.gain.linearRampToValueAtTime(0, end);
    src.connect(fade);
    fade.connect(master);
    src.start(t0);
    const entry = { src, fade };
    playing.push(entry);
    src.onended = () => { playing = playing.filter((p) => p !== entry); try { fade.disconnect(); } catch (e) { /* already gone */ } };
    return () => { try { src.stop(); } catch (e) { /* never started or already stopped */ } };
  }

  function stop() {
    playing.forEach((p) => { try { p.src.stop(); } catch (e) { /* already stopped */ } });
    playing = [];
  }

  function setLevel(l) {
    level = Math.max(0, Math.min(1, Number(l) || 0));
    master.gain.setTargetAtTime(levelToGain(level), actx.currentTime, 0.05);
  }

  function destroy() {
    stop();
    try { master.disconnect(); limiter.disconnect(); } catch (e) { /* already gone */ }
    cache.clear();
  }

  return { play, stop, setLevel, level: () => level, destroy, duration: () => buffer.duration };
}
