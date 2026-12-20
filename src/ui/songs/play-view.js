// The drum Play view (plan Part B): the learner's kit, drawn once per screen
// (src/ui/kit-draw.js), with the drums to hit NOW filled inside a solid ring
// and the NEXT drums in a dashed ring with the word "next" -- shape and words,
// never colour alone. Every view takes the step's one cue list and nothing else.
// The follower moves NOW on the clock the beat guide and the judge use, and the
// guard compares what the picture and the strip stamp on themselves with the
// list at each cue: a mismatch takes the targets off screen (songs.js).
import { t } from '../../core/i18n.js';
import { el } from '../dom.js';
import { drawKit } from '../kit-draw.js';
import { KIT_ASPECT } from '../../instruments/how/kit-presets.js';
import { cueClock } from '../../core/beat-cues.js';
import { cueAt, cuePieces, stampMatches } from '../../song/cue-follow.js';

const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
// A mark is at least this far from the piece's centre (frame units): 44 px across on a phone.
const MIN_HALF = 0.09;

export function playChoice(view, pick) {
  const words = { picture: t('play.picture'), sheet: t('play.sheet'), both: t('play.both') };
  const box = el('div', { class: 'panel-songs-play-choice', role: 'group', 'aria-label': t('play.show') }, [el('span', { text: t('play.show') })]);
  for (const v of ['picture', 'sheet', 'both']) box.appendChild(el('button', { type: 'button', 'data-play-view': v, 'aria-pressed': String(v === view), text: words[v], onclick: () => pick(v) }));
  return box;
}

export function kitPicture(layout) {
  const svg = mk('svg', { viewBox: `0 0 ${KIT_ASPECT} 1`, class: 'panel-songs-kit', role: 'img', 'aria-label': t('play.kit') });
  const parts = drawKit(svg, layout, { shape: {}, icon: {}, text: {} }), marks = {};
  for (const p of layout) {
    const round = p.r !== undefined;
    const ring = (kind, pad) => {
      const hw = Math.max(MIN_HALF, (round ? p.r : p.w / 2) + pad), hh = Math.max(MIN_HALF, (round ? p.r : p.h / 2) + pad);
      const e = mk(round ? 'circle' : 'rect', round ? { cx: p.x, cy: p.y, r: hw } : { x: p.x - hw, y: p.y - hh, width: 2 * hw, height: 2 * hh, rx: 0.02 });
      e.setAttribute('class', 'play-ring play-ring-' + kind);
      e.dataset.piece = p.id;
      return { e, hh };
    };
    const now = ring('now', 0.012), next = ring('next', 0.04);
    const top = p.y - next.hh, tag = mk('text', { class: 'play-next-tag', 'text-anchor': 'middle', x: p.x, y: top > 0.07 ? top - 0.012 : p.y + next.hh + 0.05, 'font-size': 0.05, 'data-for': p.id });
    tag.textContent = t('play.nextTag');
    marks[p.id] = [now.e, next.e, tag];
  }
  for (const id in marks) marks[id].forEach((e) => svg.appendChild(e));
  return {
    svg,
    // Light `state` ({ now, next } cue indexes) from `list`; then stamp what is actually drawn.
    show(state, list) {
      const now = cuePieces(list.cues[state.now]), next = cuePieces(list.cues[state.next]);
      // Test hook (debug build only): draw one drum the list did not ask for, so the guard can be seen to work.
      if (__DEBUG_HOOK__ && window.__playViewSkew && now.length) now.push(layout.find((p) => !now.includes(p.id)).id);
      for (const id in marks) {
        const n = now.includes(id), x = next.includes(id);
        parts.shape[id].classList.toggle('is-now', n);
        parts.shape[id].classList.toggle('is-next', x);
        parts.text[id].classList.toggle('is-now', n);
        marks[id][0].classList.toggle('on', n);
        marks[id][1].classList.toggle('on', x);
        marks[id][2].classList.toggle('on', x);
      }
      const lit = (cls) => [...svg.querySelectorAll('.kit-pc.' + cls)].map((e) => e.dataset.piece).sort().join(' ');
      Object.assign(svg.dataset, { cue: state.now === null ? '' : state.now, nextCue: state.next === null ? '' : state.next, now: lit('is-now'), next: lit('is-next') });
    },
    stamp: () => ({ cue: svg.dataset.cue, now: svg.dataset.now, next: svg.dataset.next }),
  };
}

// The screen-reader line: what to play now (or next, at rest), at most once a
// second and a bit while the music runs, so a fast passage is not read note by note.
let saidAt = -Infinity;
export function sayCue(line, state, list, running) {
  if (!line || (running && (state.now === null || performance.now() - saidAt < 1200))) return;
  if (running) saidAt = performance.now();
  const i = state.now !== null ? state.now : state.next;
  line.textContent = i === null ? '' : t(state.now !== null ? 'play.sayNow' : 'play.sayNext', { what: list.cues[i].label });
}

// Moves NOW and NEXT along `list` from `originSec` (api.now()'s units) on the
// beat guide's clock, and checks the picture and the strip once in the middle
// of each cue. `picture()` and `guide()` return the views on screen now (a
// re-render swaps them).
export function followCues({ list, originSec, now, latencyMs, picture, guide, onCue, onMismatch, onEnd }) {
  const cues = list.cues, last = cues[cues.length - 1], endSec = last ? last.startSec + last.durSec + 0.3 : 0;
  let state = null, checked = -1, frame = null, stopped = false;
  function check(at) {
    const p = picture(), g = guide(), info = { cue: state.now };
    if (p && !stampMatches(list, state, p.stamp())) info.picture = p.stamp();
    const strip = g && g.stampAt && g.stampAt(at + originSec);
    if (strip && !stampMatches(list, state, strip, { nextMayBeOff: true })) info.strip = strip;
    if (info.picture || info.strip) { api.stop(); onMismatch({ ...info, want: { now: cuePieces(cues[state.now]), next: cuePieces(cues[state.next]) } }); }
  }
  function tick() {
    frame = null;
    if (stopped) return;
    const at = cueClock(now(), latencyMs, 0) - originSec, s = cueAt(cues, at);
    if (!state || s.now !== state.now || s.next !== state.next) {
      state = s;
      const p = picture();
      if (p) p.show(s, list);
      onCue(s);
    }
    if (s.now !== null && checked !== s.now) {
      const c = cues[s.now], after = cues[s.now + 1], len = Math.min(c.durSec, after ? after.startSec - c.startSec : Infinity);
      if (at >= c.startSec + len / 2) { checked = s.now; check(at); }
    }
    if (stopped) return;
    if (at > endSec) { api.stop(); onEnd(); return; }
    frame = requestAnimationFrame(tick);
  }
  const api = {
    list,
    get state() { return state; },
    stop() { stopped = true; if (frame !== null) cancelAnimationFrame(frame); frame = null; },
  };
  frame = requestAnimationFrame(tick);
  return api;
}
