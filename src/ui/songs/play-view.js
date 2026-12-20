// The drum Play view (plan Part B): the learner's kit, drawn once per screen
// (src/ui/kit-draw.js), with the drums to hit NOW filled inside a solid ring
// and the NEXT drums in a dashed ring with the word "next" -- shape and words,
// never colour alone. Every view takes the step's one cue list and nothing else.
// The follower moves NOW on the clock the beat guide and the judge use, and the
// guard compares what the picture and the strip stamp on themselves with the
// list at each cue: a mismatch takes the targets off screen (songs.js).
import { t } from '../../core/i18n.js';
import { el } from '../dom.js';
import { drawKit, labelAt } from '../kit-draw.js';
import { kitWord } from '../../instruments/how/drum-kit.js';
import { KIT_ASPECT } from '../../instruments/how/kit-presets.js';
import { cueClock } from '../../core/beat-cues.js';
import { cueAt, cuePieces, stampMatches } from '../../song/cue-follow.js';

const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
// A mark is at least this far from the piece's centre (frame units): 44 px across on a phone.
const MIN_HALF = 0.1, TW = 0.12, TH = 0.06, PAD = 0.05;

export function playChoice(view, pick) {
  const words = { picture: t('play.picture'), sheet: t('play.sheet'), both: t('play.both') };
  const box = el('div', { class: 'panel-songs-play-choice', role: 'group', 'aria-label': t('play.show') }, [el('span', { text: t('play.show') })]);
  for (const v of ['picture', 'sheet', 'both']) box.appendChild(el('button', { type: 'button', 'data-play-view': v, 'aria-pressed': String(v === view), text: words[v], onclick: () => pick(v) }));
  return box;
}

// `inStep`: the pieces this step plays; a "next" tag may cover any other piece, never one of these,
// and never their names or the hi-hat's "open" and "pedal" words.
export function kitPicture(layout, inStep) {
  const svg = mk('svg', { viewBox: `${-PAD} ${-PAD} ${KIT_ASPECT + 2 * PAD} ${1 + 2 * PAD}`, class: 'panel-songs-kit', role: 'img', 'aria-label': t('play.kit') });
  const parts = drawKit(svg, layout, { shape: {}, icon: {}, text: {} }), marks = {};
  const half = (q) => (q.r !== undefined ? [q.r, q.r] : [q.w / 2, q.h / 2]);
  // The tag goes above, below, right or left of the ring: the first spot in the frame that covers nothing the step plays.
  function tagSpot(p, hw, hh) {
    let best = null, least = Infinity;
    for (const [x, y] of [[p.x, p.y - hh - TH / 2], [p.x, p.y + hh + TH / 2], [p.x + hw + TW / 2, p.y], [p.x - hw - TW / 2, p.y]]) {
      let cost = x - TW / 2 < -PAD || x + TW / 2 > KIT_ASPECT + PAD || y - TH / 2 < -PAD || y + TH / 2 > 1 + PAD ? 100 : 0;
      for (const q of layout) {
        const [qw, qh] = half(q), l = labelAt(q), lw = kitWord(q.id).length * l.size * 0.3;
        if (q.id !== p.id && Math.abs(q.x - x) < qw + TW / 2 && Math.abs(q.y - y) < qh + TH / 2) cost += inStep.includes(q.id) ? 10 : 1;
        // Never over a step piece's name, nor the hi-hat's "open" or "pedal" word.
        if ((inStep.includes(q.id) || /hihat-[op]/.test(q.id)) && Math.abs(q.x - x) < lw + TW / 2 && Math.abs(l.y - l.size * 0.3 - y) < l.size * 0.6 + TH / 2) cost += 100;
      }
      if (cost < least) { least = cost; best = [x, y]; }
    }
    return best;
  }
  for (const p of layout) {
    const round = p.r !== undefined, [pw, ph] = half(p);
    const ring = (cls, pad) => {
      const hw = Math.max(MIN_HALF, pw + pad), hh = Math.max(MIN_HALF, ph + pad);
      const e = mk(round ? 'circle' : 'rect', round ? { cx: p.x, cy: p.y, r: hw } : { x: p.x - hw, y: p.y - hh, width: 2 * hw, height: 2 * hh, rx: 0.02 });
      e.setAttribute('class', 'play-ring ' + cls);
      e.dataset.piece = p.id;
      return [e, hw, hh];
    };
    const now = ring('play-ring-now', 0.012), next = ring('play-ring-next', 0.035), [x, y] = tagSpot(p, next[1], next[2]);
    const tag = mk('g', { class: 'play-next-tag', 'data-for': p.id }), label = mk('text', { x, y: y + 0.016, 'text-anchor': 'middle', 'font-size': 0.045 });
    label.textContent = t('play.nextTag');
    tag.append(mk('rect', { x: x - TW / 2, y: y - TH / 2, width: TW, height: TH, rx: 0.015 }), label);
    marks[p.id] = [now[0], next[0], tag];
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
