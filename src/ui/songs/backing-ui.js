// Songs' backing-track controller (Gap 2): adding a recording to a song, lining the chart up
// with it, the timing and microphone checks a lesson with a backing needs before it starts,
// and playing the right stretch of it under each step. Kept out of src/ui/songs.js so that file
// only calls in at a few fenced points.
//
// Nothing here leaves the device: the file is decoded and analysed in the page and kept in this
// browser's IndexedDB (src/song/backing-store.js).
import { el } from '../dom.js';
import { t } from '../../core/i18n.js';
import { checkBackingFile } from '../../song/backing-store.js';
import { attachBacking } from '../../song/backing-attach.js';
import { alignChartToRecording, alignedSong } from '../../song/backing-align.js';
import { outputDeviceKey, needsCalibration, bleedVerdict, backingSegment, BACKING_DEFAULT_LEVEL } from '../../core/backing-gates.js';
import { medianLatency } from '../../core/timing.js';
import { createBackingPlayer } from './backing-player.js';
import { analyse } from '../../audio/analysis/analyse.js';
import { mixToMono } from '../playalong/audio-prep.js';

// A refusal from the pure modules, in the learner's language.
const why = (r) => (r.reasonKey ? t(r.reasonKey, r.params) : r.reason);

const CAL_CLICKS = 8;
const CAL_BPM = 72;

function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / Math.max(1, buf.length));
}

function clock(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
}

export function createBackingController({ api, say, backings, prefs, onChange }) {
  const ids = new Set();
  // Re-read on every show of Songs too: Play Along can add a track while this panel stays mounted.
  function refresh() {
    return backings.ids().then((list) => { ids.clear(); list.forEach((i) => ids.add(i)); if (onChange) onChange(); }).catch(() => {});
  }
  const ready = refresh();
  let deviceKey = 'default';

  async function refreshDevice() {
    try {
      const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
      const devs = md && md.enumerateDevices ? await md.enumerateDevices() : [];
      const actx = api.audio();
      deviceKey = outputDeviceKey(devs, actx && actx.sinkId);
    } catch (e) {
      deviceKey = 'default';
    }
    return deviceKey;
  }
  try {
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
    if (md && md.addEventListener) md.addEventListener('devicechange', () => { refreshDevice().then(() => { if (onChange) onChange(); }); });
  } catch (e) { /* no device events here */ }

  const saved = () => prefs.get() || {};
  function latencyFor(key) {
    const l = saved().latency;
    return l && Number.isFinite(l[key]) ? l[key] : null;
  }
  function saveLatency(key, ms) {
    const s = saved();
    prefs.set({ ...s, latency: { ...(s.latency || {}), [key]: ms } });
  }
  function savedLevel() {
    const l = saved().level;
    return Number.isFinite(l) ? Math.max(0, Math.min(1, l)) : BACKING_DEFAULT_LEVEL;
  }

  async function decode(bytes) {
    const actx = api.audio();
    if (!actx) throw new Error(t('songs.backing.noAudio'));
    return actx.decodeAudioData(bytes.slice(0));
  }

  async function readBeats(buffer, song) {
    const chans = [];
    for (let c = 0; c < buffer.numberOfChannels; c++) chans.push(buffer.getChannelData(c));
    const res = await analyse(mixToMono(chans), buffer.sampleRate, { beatsPerBar: song.metre.num });
    return { beats: res.beats || [], downbeats: res.downbeats || [] };
  }

  // Adds (or replaces) a song's backing. Every check runs before anything is stored; a chart that
  // cannot be lined up with the recording is refused and nothing is kept.
  async function addFile(song, file) {
    const first = checkBackingFile(file);
    if (!first.ok) return { ok: false, reason: why(first) };
    const bytes = await file.arrayBuffer();
    let buffer;
    try { buffer = await decode(bytes); } catch (e) { return { ok: false, reason: t('songs.backing.cannotDecode', { name: file.name }) }; }
    const { beats, downbeats } = await readBeats(buffer, song);
    return keep(song, { bytes, name: file.name, type: file.type, durationSec: buffer.duration, beats, downbeats });
  }

  async function keep(song, rec) {
    const r = await attachBacking(backings, song, rec);
    if (!r.ok) return { ok: false, reason: why(r) };
    ids.add(song.id);
    return { ok: true, alignment: r.alignment };
  }

  async function remove(songId) {
    await backings.remove(songId);
    ids.delete(songId);
  }

  // Everything a lesson needs from a song's backing, or { failed } with the reason in plain words.
  async function prepare(song) {
    const record = await backings.get(song.id);
    if (!record) { ids.delete(song.id); return null; }
    let buffer;
    try { buffer = await decode(record.bytes); } catch (e) { return { failed: t('songs.backing.cannotDecode', { name: record.name }) }; }
    let a = record.alignment;
    if (!a || !Array.isArray(a.beats)) {
      a = { ...(await readBeats(buffer, song)), anchors: [] };
      await backings.setAlignment(song.id, a);
    }
    const alignment = alignChartToRecording({ song, beats: a.beats, downbeats: a.downbeats, anchors: a.anchors });
    if (!alignment.ok) return { failed: why(alignment) };
    await refreshDevice();
    const player = createBackingPlayer(api.audio(), buffer);
    player.setLevel(savedLevel());
    return { record, buffer, beatsInfo: a, alignment, player, guide: false, click: true, bleed: null, off: false };
  }

  // Moves bar 1 by deltaSec, or pins any bar to a time, and re-lines-up the chart.
  async function setAnchor(song, prepared, bar, sec) {
    const anchors = (prepared.beatsInfo.anchors || []).filter((p) => p.bar !== bar).concat([{ bar, sec }]).sort((x, y) => x.bar - y.bar);
    const alignment = alignChartToRecording({ song, beats: prepared.beatsInfo.beats, downbeats: prepared.beatsInfo.downbeats, anchors });
    if (!alignment.ok) return { ok: false, reason: why(alignment) };
    prepared.beatsInfo = { ...prepared.beatsInfo, anchors };
    prepared.alignment = alignment;
    await backings.setAlignment(song.id, prepared.beatsInfo);
    return { ok: true };
  }

  // Gates checked before "Your turn" with a backing playing: timing calibrated on this output
  // device; for a microphone listener, a passed bleed check.
  function gateState(prepared, usesMic) {
    if (needsCalibration(saved().latency, deviceKey)) return 'calibrate';
    if (usesMic && !(prepared.bleed && prepared.bleed.ok && prepared.bleed.level === prepared.player.level())) return 'bleed';
    return 'ok';
  }

  // The 2-second microphone check: room level first, then the track playing at the current level.
  async function checkBleed(prepared) {
    try { await api.openMic(); } catch (e) { prepared.bleed = { ok: false, message: t('songs.say.micBlocked') }; return prepared.bleed; }
    const read = () => {
      const an = api.analysers();
      if (!an || !an.time) return NaN;
      const buf = new Float32Array(an.time.fftSize);
      an.time.getFloatTimeDomainData(buf);
      return rms(buf);
    };
    const sample = (ms) => new Promise((resolve) => {
      const out = [];
      const timer = setInterval(() => out.push(read()), 50);
      setTimeout(() => { clearInterval(timer); resolve(out); }, ms);
    });
    const quiet = await sample(700);
    const at = api.now() + 0.05;
    const from = prepared.alignment.barStartSec[0];
    prepared.player.play({ fromSec: from, toSec: from + 2.2, at, rate: 1 });
    await new Promise((r) => setTimeout(r, 250));
    const during = await sample(1800);
    prepared.player.stop();
    const gates = api.gates();
    const v = bleedVerdict({ quiet, during, judgingGate: gates && Number.isFinite(gates.pitch) ? gates.pitch : 0.008 });
    prepared.bleed = { ...v, level: prepared.player.level() };
    return prepared.bleed;
  }

  // Eight clicks; the learner taps along (button or Space). Saved per output device.
  function calibrate(container, done) {
    const actxOk = api.audio();
    if (!actxOk) return;
    const spb = 60 / CAL_BPM;
    const t0 = api.now() + 0.4;
    const beats = Array.from({ length: CAL_CLICKS }, (_, i) => t0 + i * spb);
    beats.forEach((at, i) => api.click(at, i % 4 === 0));
    const errors = [];
    let last = -Infinity;
    const status = el('p', { class: 'panel-songs-backing-cal', role: 'status', text: t('songs.backing.calTap', { n: CAL_CLICKS }) });
    const tap = () => {
      const now = api.now();
      if (now - last < spb / 2 || errors.length >= CAL_CLICKS) return;
      last = now;
      let best = null;
      beats.forEach((b) => { const e = (now - b) * 1000; if (best === null || Math.abs(e) < Math.abs(best)) best = e; });
      if (best !== null && Math.abs(best) < spb * 500) { errors.push(best); status.textContent = t('songs.backing.calCaught', { n: errors.length, total: CAL_CLICKS }); }
    };
    const btn = el('button', { type: 'button', class: 'panel-songs-backing-tap', text: t('songs.backing.tap'), onpointerdown: (e) => { e.preventDefault(); tap(); } });
    const key = (e) => { if (e.code === 'Space') { e.preventDefault(); tap(); } };
    document.addEventListener('keydown', key);
    container.appendChild(status);
    container.appendChild(btn);
    btn.focus();
    setTimeout(() => {
      document.removeEventListener('keydown', key);
      if (errors.length >= 4) {
        const ms = Math.round(medianLatency(errors));
        saveLatency(deviceKey, ms);
        say(t('songs.backing.calDone', { ms }), 'ok');
      } else {
        say(t('songs.backing.calShort'), 'no');
      }
      done();
    }, (beats[beats.length - 1] - api.now() + 0.6) * 1000);
  }

  // Plays the step's stretch of the recording from audio-clock time `at`.
  function playStep(prepared, { song, originTick, endTick, scale, at }) {
    const seg = backingSegment({ alignment: prepared.alignment, originTick, endTick, scale, ppq: song.ticksPerQuarter });
    prepared.player.play({ fromSec: seg.fromSec, toSec: seg.toSec, at, rate: seg.rate });
  }

  function setLevel(prepared, level) {
    prepared.player.setLevel(level);
    prefs.set({ ...saved(), level: prepared.player.level() });
  }

  function summary(prepared) {
    const lines = [t('songs.backing.bar1At', { time: clock(prepared.alignment.offsetSec) })];
    const low = prepared.alignment.lowBars.map((b) => b + 1);
    if (low.length) lines.push(t('songs.backing.lowBars', { bars: low.slice(0, 8).join(', ') + (low.length > 8 ? '…' : '') }));
    return lines;
  }

  return {
    ready,
    refresh,
    has: (songId) => ids.has(songId),
    addFile,
    // Gap 1 (mute-part.js) runs the same steps around the Windows app's separator.
    decode,
    readBeats,
    keep,
    align: (song, b) => alignChartToRecording({ song, beats: b.beats, downbeats: b.downbeats, anchors: [] }),
    remove,
    prepare,
    setAnchor,
    gateState,
    checkBleed,
    calibrate,
    playStep,
    setLevel,
    summary,
    latencyMs: () => latencyFor(deviceKey),
    alignedSong,
  };
}
