// Gap 1 "Mute a part" (Windows app only): a picked recording goes through the shell's separator
// (window.bandCoachSeparator, store/) with the chosen parts left out, and the rest is kept as the
// song's backing track through the same checks as any backing (backing-ui.js keep()).
// Drum-chart seam: muting the drums alone keeps them in memory, read with lastMutedDrums() or the
// 'bandcoach:drums-muted' document event; both carry { songId, sampleRate, left, right }.
import { el } from '../dom.js';
import { t } from '../../core/i18n.js';
import { checkBackingFile, MAX_BACKING_BYTES } from '../../song/backing-store.js';
import { encodeWavMono } from '../../audio/wav-encode.js';
import { MUTE_PARTS, MUTE_RATE, muteProblem, muteErrorKey, keptMono } from '../../core/mute-gates.js';

let lastDrums = null;
export const lastMutedDrums = () => lastDrums;

async function stereo44k(buffer) {
  if (buffer.sampleRate === MUTE_RATE) return [buffer.getChannelData(0), buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0)];
  const off = new OfflineAudioContext(2, Math.ceil(buffer.duration * MUTE_RATE), MUTE_RATE);
  const src = off.createBufferSource();
  src.buffer = buffer;
  src.connect(off.destination);
  src.start();
  const out = await off.startRendering();
  return [out.getChannelData(0), out.getChannelData(1)];
}

// Every check runs before separation starts; a refusal, an error or Cancel keeps nothing.
export async function muteToBacking({ bridge, backing, song, file, parts, storage, onStage, isCancelled }) {
  const no = (key, params) => ({ ok: false, reason: t(key, { name: file.name, ...params }) });
  const stopped = { ok: false, cancelled: true, reason: t('songs.mute.cancelled') };
  lastDrums = null;
  const first = checkBackingFile(file);
  if (!first.ok) return no(first.reasonKey, first.params);
  onStage('reading');
  let buffer;
  try { buffer = await backing.decode(await file.arrayBuffer()); } catch (e) { return no('songs.backing.cannotDecode'); }
  let free = NaN;
  try { const e = await storage.estimate(); free = e.quota - e.usage; } catch (e) { /* no estimate */ }
  const p = muteProblem({ parts, durationSec: buffer.duration, freeBytes: free, needBytes: Math.min(44 + Math.ceil(buffer.duration * MUTE_RATE) * 2, MAX_BACKING_BYTES) });
  if (p) return no(p.key, p.params);
  // The beat is read on the original mix: a recording without its drums tracks worse.
  const beats = await backing.readBeats(buffer, song);
  const a = backing.align(song, beats);
  if (!a.ok) return { ok: false, reason: a.reasonKey ? t(a.reasonKey, a.params) : a.reason };
  const [left, right] = await stereo44k(buffer);
  if (isCancelled()) return stopped;
  onStage('muting', 0);
  const unsub = bridge.onProgress(({ done, total }) => { if (total > 0) onStage('muting', Math.round((100 * done) / total)); });
  const wantMuted = parts.length === 1 && parts[0] === 'drums';
  let res;
  try { res = await bridge.start({ left, right, sampleRate: MUTE_RATE, mute: parts.slice(), wantMuted }); } catch (e) { res = { ok: false, code: 'failed' }; }
  if (typeof unsub === 'function') unsub();
  if (!res.ok) return res.code === 'cancelled' ? stopped : no(muteErrorKey(res.code), { minutes: 12 });
  if (isCancelled()) return stopped;
  onStage('saving');
  const { pcm, rate } = keptMono(res.left, res.right, MUTE_RATE, MAX_BACKING_BYTES);
  const name = t('songs.mute.fileName', { name: file.name.replace(/\.[^.]+$/, '') });
  const kept = await backing.keep(song, { bytes: encodeWavMono(pcm, rate), name, type: 'audio/wav', durationSec: buffer.duration, ...beats });
  if (!kept.ok) return kept;
  if (wantMuted && res.muted) {
    lastDrums = { songId: song.id, sampleRate: MUTE_RATE, left: res.muted.left, right: res.muted.right, beats: beats.beats, downbeats: beats.downbeats };
    if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('bandcoach:drums-muted', { detail: lastDrums }));
  }
  return { ok: true, name };
}

// The Mute a part controls ('mute'), or one line saying it works in the Windows app ('elsewhere').
export function muteSection(offer, { bridge, backing, song, onKept, onDraftDrums }) {
  if (offer !== 'mute') return el('p', { class: 'small', text: t('songs.mute.elsewhere') });
  const input = el('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.m4a,.ogg,.flac' });
  const parts = el('div', { class: 'panel-songs-mute-parts', role: 'group', 'aria-labelledby': 'songsMuteLeave' }, [el('span', { id: 'songsMuteLeave', text: t('songs.mute.leaveOut') + ' ' })]);
  const boxes = MUTE_PARTS.map((p) => {
    const c = el('input', { type: 'checkbox', value: p });
    c.checked = p === 'drums';
    parts.appendChild(el('label', { class: 'panel-songs-backing-opt' }, [c, el('span', { text: t('songs.mute.' + p) })]));
    return c;
  });
  const go = el('button', { type: 'button', text: t('songs.mute.go') });
  const cancel = el('button', { type: 'button', text: t('songs.mute.cancel'), hidden: '' });
  const status = el('p', { role: 'status', id: 'songsMuteStatus' });
  const draftSlot = el('div');
  const bar = el('progress', { max: '100', value: '0', hidden: '', 'aria-labelledby': 'songsMuteStatus' });
  const stageText = { reading: () => t('songs.backing.reading'), muting: (pct) => t('songs.mute.progress', { pct }), saving: () => t('songs.mute.saving') };
  go.addEventListener('click', async () => {
    const file = input.files && input.files[0];
    if (!file) { status.textContent = t('songs.mute.noFile'); input.focus(); return; }
    let stop = false;
    draftSlot.innerHTML = '';
    const lock = (on) => { go.hidden = on; [input, ...boxes].forEach((x) => { x.disabled = on; }); };
    lock(true);
    cancel.hidden = false;
    cancel.focus();
    cancel.onclick = () => { stop = true; cancel.disabled = true; bridge.cancel(); };
    const onStage = (s, pct) => {
      bar.hidden = s !== 'muting';
      if (s === 'muting') bar.value = pct;
      if (s === 'saving') cancel.hidden = true; // past the point where Cancel could keep nothing
      status.textContent = stageText[s](pct);
    };
    let r;
    try { r = await muteToBacking({ bridge, backing, song, file, parts: boxes.filter((c) => c.checked).map((c) => c.value), storage: navigator.storage, onStage, isCancelled: () => stop }); } catch (e) { r = { ok: false, reason: t('songs.mute.err.failed') }; }
    cancel.hidden = true;
    bar.hidden = true;
    cancel.disabled = false;
    lock(false);
    go.focus();
    status.textContent = r.ok ? t('songs.backing.added', { name: r.name }) : r.reason;
    if (r.ok) { input.value = ''; onKept(); }
    // Plan Gap 1 item 5: the drums muted alone can become a draft drum chart.
    if (r.ok && lastDrums && lastDrums.songId === song.id && onDraftDrums) {
      draftSlot.appendChild(el('button', { type: 'button', text: t('songs.mute.draft'), onclick: async () => {
        const d = await onDraftDrums(lastDrums);
        if (!d.ok) status.textContent = d.reason;
      } }));
    }
  });
  return el('fieldset', { class: 'panel-songs-mute' }, [
    el('legend', { text: t('songs.mute.title') }),
    el('p', { class: 'small', text: t('songs.mute.help') }),
    el('label', {}, [el('span', { text: t('songs.mute.pick') + ' ' }), input]),
    parts, go, cancel, bar, status, draftSlot,
  ]);
}
