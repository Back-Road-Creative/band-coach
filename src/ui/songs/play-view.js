// The Play view (plan Part B): the learner's instrument, drawn once per screen,
// with what to play NOW filled inside a solid ring and what comes NEXT in a
// dashed ring with the word "next" -- shape and words, never colour alone.
// Drums: the learner's kit (src/ui/kit-draw.js). Guitar family: a fretboard,
// one dot per note at the cue's string and fret. Keyboard: a strip of keys.
// Chord songs: a chord box per chord. Every view takes the step's one cue list
// and nothing else, and stamps what it actually drew.
// The follower moves NOW on the clock the beat guide and the judge use, and the
// guard compares what the picture and the strip stamp on themselves with the
// list at each cue: a mismatch takes the targets off screen (songs.js).
import { t } from '../../core/i18n.js';
import { el } from '../dom.js';
import { drawKit, labelAt } from '../kit-draw.js';
import { kitWord } from '../../instruments/how/drum-kit.js';
import { KIT_ASPECT } from '../../instruments/how/kit-presets.js';
import { cueClock } from '../../core/beat-cues.js';
import { cueAt, cuePieces, cueNames, stampMatches, cuesToCheck, heldAt } from '../../song/cue-follow.js';
import { spotMark } from './try-marks.js';
import { displayNumber, rowFromTop, stringLabel, flipX } from '../../core/strings.js';
import { nameFor } from '../../core/note-names.js';
import { keyLayout } from '../../instruments/how/keyboard.js';
import { fretWindow, chordBox, keyRange } from './play-layout.js';

const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
// A mark is at least this far from the piece's centre (frame units): 44 px across on a phone.
const MIN_HALF = 0.1, TH = 0.06, PAD = 0.05;

export function playChoice(view, pick) {
  const words = { picture: t('play.picture'), sheet: t('play.sheet'), both: t('play.both') };
  const box = el('div', { class: 'panel-songs-play-choice', role: 'group', 'aria-label': t('play.show') }, [el('span', { text: t('play.show') })]);
  for (const v of ['picture', 'sheet', 'both']) box.appendChild(el('button', { type: 'button', 'data-play-view': v, 'aria-pressed': String(v === view), text: words[v], onclick: () => pick(v) }));
  return box;
}

let kitSeq = 0;
// `inStep`: the pieces this step plays; a "next" tag may cover any other piece, never one of these,
// and never their names or the hi-hat's "open" and "pedal" words.
export function kitPicture(layout, inStep) {
  const svg = mk('svg', { viewBox: `${-PAD} ${-PAD} ${KIT_ASPECT + 2 * PAD} ${1 + 2 * PAD}`, class: 'panel-songs-kit', role: 'img', 'aria-label': t('play.kit') });
  const parts = drawKit(svg, layout, { shape: {}, icon: {}, text: {} }), marks = {};
  // The play view's names are drawn a touch larger than the set-up sheet's (kit units, not CSS px).
  for (const p of layout) if (parts.text[p.id] && !(p.shape === 'tab' || p.id === 'hihat-pedal')) parts.text[p.id].setAttribute('font-size', '0.044');
  // The "next" tag: 0.12 wide, or wider for a longer word (another language).
  const TW = Math.max(0.12, t('play.nextTag').length * 0.026);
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
  // A ring never runs through the hi-hat's "open" or "pedal" word: a mask cuts a gap round each word.
  const hatWords = layout.filter((q) => /hihat-[op]/.test(q.id)), maskId = 'pvHat' + (++kitSeq), defs = mk('defs', {});
  if (hatWords.length) {
    const m = mk('mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: -PAD, y: -PAD, width: KIT_ASPECT + 2 * PAD, height: 1 + 2 * PAD });
    m.appendChild(mk('rect', { x: -PAD, y: -PAD, width: KIT_ASPECT + 2 * PAD, height: 1 + 2 * PAD, fill: '#fff' }));
    for (const q of hatWords) { const l = labelAt(q), hw = kitWord(q.id).length * l.size * 0.3 + 0.01; m.appendChild(mk('rect', { x: q.x - hw, y: l.y - l.size * 0.85, width: 2 * hw, height: l.size * 1.15, fill: '#000' })); }
    defs.appendChild(m); svg.appendChild(defs);
  }
  for (const p of layout) {
    const round = p.r !== undefined, [pw, ph] = half(p);
    const ring = (cls, pad) => {
      const hw = Math.max(MIN_HALF, pw + pad), hh = Math.max(MIN_HALF, ph + pad);
      const e = mk(round ? 'circle' : 'rect', round ? { cx: p.x, cy: p.y, r: hw } : { x: p.x - hw, y: p.y - hh, width: 2 * hw, height: 2 * hh, rx: 0.02 });
      e.setAttribute('class', 'play-ring ' + cls);
      if (hatWords.length && !hatWords.includes(p)) e.setAttribute('mask', `url(#${maskId})`);
      e.dataset.piece = p.id;
      return [e, hw, hh];
    };
    const now = ring('play-ring-now', 0.012), next = ring('play-ring-next', 0.035), [x, y] = tagSpot(p, next[1], next[2]);
    // The word goes in only while the tag shows (show() below), so the picture's text holds one "next" per tag on show.
    const tag = mk('g', { class: 'play-next-tag', 'data-for': p.id, 'aria-hidden': 'true' }), label = mk('text', { x, y: y + 0.016, 'text-anchor': 'middle', 'font-size': 0.045 });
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
        const word = x ? t('play.nextTag') : '';
        if (marks[id][2].lastChild.textContent !== word) marks[id][2].lastChild.textContent = word;
        if (x) marks[id][2].removeAttribute('aria-hidden'); else marks[id][2].setAttribute('aria-hidden', 'true');
      }
      const lit = (cls) => [...svg.querySelectorAll('.kit-pc.' + cls)].map((e) => e.dataset.piece).sort().join(' ');
      Object.assign(svg.dataset, { cue: state.now === null ? '' : state.now, nextCue: state.next === null ? '' : state.next, now: lit('is-now'), next: lit('is-next') });
    },
    stamp: () => ({ cue: svg.dataset.cue, now: svg.dataset.now, next: svg.dataset.next }),
    // Once on the page: a name wider than its circle allows (inside a drum's rim, a cymbal's edge)
    // goes onto two lines ("High" / "tom"), then, if still too wide, is drawn smaller to fit. Text
    // widths are in the picture's own units, so this holds at every screen size.
    fit() {
      for (const p of layout) {
        const tx = parts.text[p.id];
        if (p.r === undefined || !tx || !tx.getComputedTextLength || !tx.getComputedTextLength()) continue;
        const edge = p.shape === 'drum' ? 0.8 * p.r : p.r, size = +tx.getAttribute('font-size'), y0 = +tx.getAttribute('y');
        const room = (lines, sz) => { const half = lines * sz * 0.6, dy = Math.abs(y0 - sz * 0.35 - p.y) + half; return 2 * Math.sqrt(Math.max(0, edge * edge - dy * dy)) - 0.16 * edge; };
        let w = tx.getComputedTextLength(), lines = 1;
        const words = tx.textContent.split(' ');
        if (w > room(1, size) && words.length === 2) {
          const gap = size * 0.55, at = (k) => String(+(y0 + (k ? gap : -gap)).toFixed(4));
          const a = mk('tspan', { x: p.x, y: at(0) }), b = mk('tspan', { x: p.x, y: at(1) });
          a.textContent = words[0]; b.textContent = words[1];
          const space = mk('tspan', { 'font-size': '0' }); space.textContent = ' '; // keeps the name's text whole ("High tom") without moving either line
          tx.replaceChildren(a, space, b);
          w = Math.max(a.getComputedTextLength(), b.getComputedTextLength()); lines = 2;
        }
        const fits = room(lines, size);
        if (w > fits) tx.setAttribute('font-size', String(+(size * fits / w).toFixed(4)));
      }
    },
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
// beat guide's clock, and checks the picture and the strip for every cue, on the
// first frame after it starts (the strip read at the cue's middle). A frame that
// lands past several cues (a stalled tab) draws and checks each in turn, so no
// cue goes unchecked. `picture()` and `guide()` return the views on screen now
// (a re-render swaps them).
export function followCues({ list, originSec, now, latencyMs, picture, guide, onCue, onMismatch, onEnd }) {
  const cues = list.cues, last = cues[cues.length - 1], endSec = last ? last.startSec + last.durSec + 0.3 : 0;
  let state = null, checked = -1, frame = null, stopped = false;
  const views = () => [].concat(picture() || []);
  function check(at) {
    const g = guide(), info = { cue: state.now }, bad = views().find((p) => !stampMatches(list, state, p.stamp()));
    if (bad) info.picture = bad.stamp();
    const strip = g && g.stampAt && g.stampAt(at + originSec);
    if (strip && !stampMatches(list, state, strip, { nextMayBeOff: true })) info.strip = strip;
    if (info.picture || info.strip) { api.stop(); onMismatch({ ...info, want: { now: cueNames(cues[state.now]), next: cueNames(cues[state.next]) } }); }
  }
  let said = null;
  const draw = (s) => { if (!state || s.now !== state.now || s.next !== state.next) { state = s; views().forEach((p) => p.show(s, list)); } };
  function tick() {
    frame = null;
    if (stopped) return;
    const at = cueClock(now(), latencyMs, 0) - originSec, s = cueAt(cues, at);
    for (const i of cuesToCheck(cues, checked, at)) {
      const c = cues[i], after = cues[i + 1], len = Math.min(c.durSec, after ? after.startSec - c.startSec : Infinity);
      checked = i;
      draw({ now: i, next: c.next });
      check(c.startSec + len / 2);
      if (stopped) return;
    }
    draw(s);
    if (said !== state) { said = state; onCue(state); }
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

// ---- Guitar family, keyboard and chord boxes. Sizes are in CSS pixels at a
// phone's width (the drawing scales up on a wider screen): dots 30 across,
// fret and key labels at least 13.

const NOW_R = 15, NEXT_R = 19, TAG_W = 34, TAG_H = 15;
const stampOf = (svg) => () => ({ cue: svg.dataset.cue, now: svg.dataset.now, next: svg.dataset.next });
// Write on `svg` which cue it shows and the names of the marks it actually lit.
function stampDrawn(svg, state) {
  const lit = (cls) => [...new Set([...svg.querySelectorAll('[data-name].' + cls)].map((e) => e.dataset.name))].sort().join(' ');
  Object.assign(svg.dataset, { cue: state.now === null ? '' : state.now, nextCue: state.next === null ? '' : state.next, now: lit('is-now'), next: lit('is-next') });
}
function nextTag(x, y, word = 'play.nextTag') {
  const g = mk('g', { class: 'play-next-tag on' }), label = mk('text', { x, y: y + 5, 'text-anchor': 'middle', 'font-size': 13 });
  label.textContent = t(word);
  // As wide as its word (a longer word in another language).
  const w = Math.max(TAG_W, Math.ceil(label.textContent.length * 7.2) + 8);
  g.append(mk('rect', { x: x - w / 2, y: y - TAG_H / 2, width: w, height: TAG_H, rx: 4 }), label);
  return g;
}
// The first of the four spots round a ring (above, below, right, left) that stays
// in the frame and covers no NOW mark.
function tagAt(x, y, r, nows, W, H) {
  let best = null, least = Infinity;
  for (const [tx, ty] of [[x, y - r - TAG_H / 2 - 1], [x, y + r + TAG_H / 2 + 1], [x + r + TAG_W / 2 + 1, y], [x - r - TAG_W / 2 - 1, y]]) {
    let cost = tx - TAG_W / 2 < 0 || tx + TAG_W / 2 > W || ty - TAG_H / 2 < 0 || ty + TAG_H / 2 > H ? 100 : 0;
    for (const [nx, ny] of nows) if (Math.abs(nx - tx) < NOW_R + TAG_W / 2 && Math.abs(ny - ty) < NOW_R + TAG_H / 2) cost += 10;
    if (cost < least) { least = cost; best = [tx, ty]; }
  }
  return best;
}

// The fretboard for a fretted step (`list.fretboard`: open strings and capo).
// String 1 on top as on the tab, the nut on the left; a left-handed player sees
// the whole picture flipped left to right (nut on the right, higher frets to the
// left, the labels on the right reading as usual: flipX, as in Practice and How to
// play it). Frets count from the capo, as the tab does, and
// the frets behind the capo are dimmed. NOW: one filled dot per note at its string
// and fret, the fret number inside; an open string is a ring left of the nut with
// "0" in it. NEXT: a dashed ring and the word "next". In a chord (three or more
// notes at once) a string left out is marked with an X at the nut. Shows the
// frets the step needs (src/ui/songs/play-layout.js fretWindow); a step too wide
// for the screen moves its window only when a note would fall outside it.
// A short string (the banjo's 5th) starts at its fret, always on the board. mark(): the last note's mark.
export function fretPicture(list, { leftHanded = false, span = 8 } = {}) {
  const { tuning, capo, short } = list.fretboard, count = tuning.length, W = 360, TOP = 28, GAP = 42, H = TOP + (count - 1) * GAP + 34;
  const NX = 78, OX = 58, LX = 36, rowY = (i) => TOP + rowFromTop(i, count) * GAP, floor = Math.max(capo, short ? short.from : 0);
  // Every x below is worked out right-handed and drawn through X (a point) or RX (a box's left edge, given its width).
  const X = (x) => flipX(x, W, leftHanded), RX = (x, w) => (leftHanded ? W - x - w : x);
  const abs = (c) => (c ? c.targets.filter((x) => x.fret > 0).map((x) => capo + x.fret) : []);
  const whole = fretWindow(list.cues.flatMap(abs), span, null, floor), fixed = whole.hi - whole.lo < span;
  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'panel-songs-fret', role: 'img', 'aria-label': t('play.fretboard') });
  const board = mk('g', {}), marks = mk('g', {});
  svg.append(board, marks);
  let win = null, fw = 0;
  const fx = (a) => NX + (a - win.lo + 0.5) * fw;
  const text = (parent, x, y, str, attrs) => { const e = mk('text', { x, y, ...attrs }); e.textContent = str; parent.appendChild(e); return e; };
  // A window wider than the span narrows its frets: the board stops short of the edge so the last fret's ring still fits.
  let right = W - 6;
  function drawBoard(w) {
    win = w; right = W - (w.hi - w.lo >= 7 ? 14 : 6); fw = (right - NX) / (w.hi - w.lo + 1);
    board.replaceChildren();
    const y0 = TOP - 16, y1 = TOP + (count - 1) * GAP + 16;
    board.appendChild(mk('rect', { class: 'fret-wood', x: RX(NX, right - NX), y: y0, width: right - NX, height: y1 - y0, rx: 4 }));
    for (let a = w.lo; a <= w.hi; a++) {
      const x = X(NX + (a - w.lo + 1) * fw);
      board.appendChild(mk('line', { class: 'fret-wire', x1: x, y1: y0, x2: x, y2: y1, 'data-fret': a }));
      if ([3, 5, 7, 9, 15, 17].includes(a)) board.appendChild(mk('circle', { class: 'fret-inlay', cx: X(fx(a)), cy: (y0 + y1) / 2, r: 4 }));
      if (a > capo) text(board, X(fx(a)), H - 6, String(a - capo), { class: 'fret-num', 'text-anchor': 'middle', 'font-size': 14 });
    }
    board.appendChild(mk('line', { class: w.lo === 1 ? 'fret-nut' : 'fret-wire fret-gap', x1: X(NX), y1: y0, x2: X(NX), y2: y1 }));
    if (capo >= w.lo) {
      const cx = fx(capo);
      board.appendChild(mk('rect', { class: 'fret-capo-dim', x: RX(NX, cx - NX), y: y0, width: cx - NX, height: y1 - y0 }));
      board.appendChild(mk('rect', { class: 'fret-capo', x: RX(cx - 4, 8), y: y0 - 2, width: 8, height: y1 - y0 + 4, rx: 4 }));
    }
    const thick = [...tuning].sort((a, b) => a - b);
    for (let i = 0; i < count; i++) {
      const y = rowY(i), x1 = short && short.stringIndex === i ? (short.from >= w.lo ? NX + (short.from - w.lo + 1) * fw : NX) : OX - 16;
      if (x1 > NX) board.append(mk('line', { class: 'fret-string fret-short', x1: X(OX - 16), y1: y, x2: X(x1), y2: y }), mk('circle', { class: 'fret-peg', cx: X(x1), cy: y, r: 4 }));
      board.appendChild(mk('line', { class: 'fret-string', x1: X(x1), y1: y, x2: X(right), y2: y, 'data-string': displayNumber(i, count), 'stroke-width': 1 + 2.5 * (1 - thick.indexOf(tuning[i]) / Math.max(1, count - 1)) }));
      text(board, X(LX), y + 5, stringLabel(tuning, i, capo), { class: 'fret-label', 'text-anchor': leftHanded ? 'start' : 'end', 'font-size': 15 });
    }
  }
  // A step wider than the span starts on the frets its first notes need, not on every fret at once.
  drawBoard(fixed ? whole : fretWindow([...abs(list.cues[0]), ...abs(list.cues[1])], span, null, floor));
  const at = (x) => X(x.open ? OX : fx(capo + x.fret)), placed = (c) => (c ? c.targets.filter((x) => x.fret != null) : []);
  let cur = null;
  return {
    svg,
    show(state, l) {
      const now = cur = l.cues[state.now], next = l.cues[state.next];
      // A moved window moves the last note's mark too (redrawn on the next pulse).
      if (!fixed) { const w = fretWindow([...abs(now), ...abs(next)], span, win, floor); if (w !== win) { drawBoard(w); delete svg.dataset.mark; } }
      marks.replaceChildren();
      const nows = placed(now).map((x) => [at(x), rowY(x.stringIndex)]);
      // Test hook (debug build only): one dot the list did not ask for, so the guard can be seen to work.
      const extra = __DEBUG_HOOK__ && window.__playViewSkew && now ? [{ ...placed(now)[0], stringIndex: (placed(now)[0].stringIndex + 1) % count, string: 0 }] : [];
      for (const x of [...placed(now), ...extra]) {
        const g = mk('g', { class: 'play-dot is-now', 'data-name': x.string + ':' + x.fret });
        g.appendChild(mk('circle', { class: 'play-dot-now' + (x.open ? ' is-open' : ''), cx: at(x), cy: rowY(x.stringIndex), r: NOW_R }));
        text(g, at(x), rowY(x.stringIndex) + 5, String(x.fret), { 'text-anchor': 'middle', 'font-size': 15 });
        marks.appendChild(g);
      }
      if (placed(now).length >= 3) {
        for (let i = 0; i < count; i++) if (!placed(now).some((x) => x.stringIndex === i)) text(marks, X(OX), rowY(i) + 6, '×', { class: 'play-muted', 'text-anchor': 'middle', 'font-size': 20, 'data-string': displayNumber(i, count) });
      }
      for (const x of placed(next)) {
        const cx = at(x), cy = rowY(x.stringIndex), g = mk('g', { class: 'play-dot is-next', 'data-name': x.string + ':' + x.fret }), again = nows.some(([a, b]) => a === cx && b === cy);
        // The same note again: a bare dashed ring round the NOW dot, which stays in full view. Else the
        // ring never reaches a NOW dot: it shrinks if it must (never below 12, room for a number).
        const d = Math.min(...nows.filter(([a, b]) => a !== cx || b !== cy).map(([a, b]) => Math.hypot(a - cx, b - cy)));
        g.appendChild(mk('circle', { class: 'play-dot-next' + (again ? ' is-again' : ''), cx, cy, r: again ? NEXT_R : Math.max(12, Math.min(NEXT_R, d - NOW_R - 1)) }));
        if (!again) text(g, cx, cy + 5, String(x.fret), { class: 'play-dot-next-num', 'text-anchor': 'middle', 'font-size': 14 });
        const [tx, ty] = tagAt(cx, cy, NEXT_R, nows, W, H);
        g.appendChild(nextTag(tx, ty));
        marks.appendChild(g);
      }
      Object.assign(svg.dataset, { lo: win.lo, hi: win.hi });
      stampDrawn(svg, state);
    },
    // tg: the target the judge paired the input with (none: a wrong note, marked on the NOW dot).
    mark(ev, tg, verdict, settled) {
      const x = tg || placed(cur)[0];
      spotMark(svg, ev && x ? x.string + ':' + x.fret : null, x ? at(x) + (leftHanded ? -13 : 13) : 0, x ? rowY(x.stringIndex) - 13 : 0, 16, verdict, settled);
    },
    stamp: stampOf(svg),
  };
}

// A keyboard strip covering the step's keys (src/ui/songs/play-layout.js
// keyRange). NOW keys are filled inside a solid outline, with R or L on them when
// the song has hands; NEXT keys get a dashed outline and the word "next" above. A
// key still held from an earlier cue (heldAt) stays lit in a paler fill, "held".
export function keysPicture(list, { hands = false } = {}) {
  const midis = list.cues.flatMap((c) => c.targets.map((x) => x.midi)).filter((m) => m != null);
  const { lo, hi } = keyRange(midis.length ? midis : [60]), W = 360, TOP = 20, KH = 120;
  const L = keyLayout(0, TOP, W, KH, lo, hi), keys = {};
  const svg = mk('svg', { viewBox: `0 0 ${W} ${TOP + KH + 2}`, class: 'panel-songs-keys', role: 'img', 'aria-label': t('play.keyboard') });
  const marks = mk('g', {});
  for (const k of L.whites) {
    keys[k.m] = mk('rect', { class: 'key-w', x: k.x, y: k.y, width: k.w, height: k.h, 'data-midi': k.m });
    svg.appendChild(keys[k.m]);
    const label = mk('text', { class: 'key-label', x: k.labelX, y: k.y + k.h - 8, 'text-anchor': 'middle', 'font-size': Math.min(14, k.w * 0.45) });
    label.textContent = nameFor(k.m);
    svg.appendChild(label);
  }
  for (const k of L.blacks) { keys[k.m] = mk('rect', { class: 'key-b', x: k.x, y: k.y, width: k.w, height: k.h, 'data-midi': k.m }); svg.appendChild(keys[k.m]); }
  svg.appendChild(marks);
  const geom = (m) => L.whites.find((k) => k.m === m) || L.blacks.find((k) => k.m === m);
  return {
    svg,
    show(state, l) {
      const now = l.cues[state.now], next = l.cues[state.next];
      for (const m in keys) keys[m].classList.remove('is-now', 'is-held');
      marks.replaceChildren();
      const nowT = now ? now.targets : [], held = heldAt(l.cues, state.now).filter((h) => !nowT.some((x) => x.midi === h.midi));
      for (const x of [...nowT, ...held]) {
        const k = geom(x.midi), was = !nowT.includes(x);
        if (!k || (was && keys[x.midi].classList.contains('is-held'))) continue;
        keys[x.midi].classList.add(was ? 'is-held' : 'is-now');
        const g = mk('g', was ? { class: 'is-held' } : { class: 'is-now', 'data-name': String(x.midi) });
        g.appendChild(mk('rect', { class: was ? 'play-key-held' : 'play-key-now', x: k.x + 1.5, y: k.y + 1.5, width: k.w - 3, height: k.h - 3, rx: 2 }));
        if (hands && x.hand) { const h = mk('text', { class: 'play-hand', x: k.x + k.w / 2, y: k.y + k.h * 0.55, 'text-anchor': 'middle', 'font-size': 15 }); h.textContent = t(x.hand === 'lh' ? 'play.handL' : 'play.handR'); g.appendChild(h); }
        if (was) { const tag = nextTag(Math.max(TAG_W / 2, Math.min(W - TAG_W / 2, k.x + k.w / 2)), TOP / 2, 'play.holdTag'); tag.setAttribute('class', 'play-hold-tag'); g.appendChild(tag); }
        marks.appendChild(g);
      }
      for (const x of next ? next.targets : []) {
        const k = geom(x.midi);
        if (!k) continue;
        const g = mk('g', { class: 'is-next', 'data-name': String(x.midi) });
        g.appendChild(mk('rect', { class: 'play-key-next', x: k.x + 4, y: k.y + 4, width: k.w - 8, height: k.h - 8, rx: 2 }));
        g.appendChild(nextTag(Math.max(TAG_W / 2, Math.min(W - TAG_W / 2, k.x + k.w / 2)), TOP / 2));
        marks.appendChild(g);
      }
      stampDrawn(svg, state);
    },
    mark(ev, tg, verdict, settled) {
      const k = ev && geom(ev.midi);
      spotMark(svg, k ? String(ev.midi) : null, k ? k.x + k.w / 2 : 0, k ? k.y + k.h * (L.whites.includes(k) ? 0.76 : 0.82) : 0, k ? Math.min(16, k.w - 2) : 0, verdict, settled);
    },
    stamp: stampOf(svg),
  };
}

// A chord box for every chord of a strum step, in the order they come: strings
// low to high from the left, four frets, a dot per fretted string, O above a string
// played open, X above one not played, and the base fret beside the box when the
// shape is not at the nut. Left-handed, the grid is flipped left to right (low
// string on the right, the base fret beside it on the right); the chord's name and
// the "next" tag stay where they read. The NOW chord's
// box has a solid frame, the NEXT one a dashed frame and the word "next". Drawn
// for sight only: the words beside it (renderStrumView) are what a screen reader reads.
export function chordBoxes(list, { leftHanded = false } = {}) {
  const wrap = el('div', { class: 'panel-songs-chord-boxes', 'aria-hidden': 'true' }), boxes = [];
  const seen = [];
  for (const c of list.cues) if (!seen.includes(c.symbol)) seen.push(c.symbol);
  for (const symbol of seen) {
    const cue = list.cues.find((c) => c.symbol === symbol), box = chordBox(cue.targets);
    if (!box) continue;
    const n = box.strings.length, BW = 110, X0 = 26, X1 = 94, Y0 = 50, RH = 20, X = (x) => flipX(x, BW, leftHanded), sx = (i) => X(X0 + (i * (X1 - X0)) / Math.max(1, n - 1));
    const svg = mk('svg', { viewBox: `0 0 ${BW} ${Y0 + box.rows * RH + 8}`, class: 'panel-songs-chord-box', 'data-symbol': symbol });
    const text = (x, y, str, attrs) => { const e = mk('text', { x, y, 'text-anchor': 'middle', ...attrs }); e.textContent = str; svg.appendChild(e); return e; };
    svg.appendChild(mk('rect', { class: 'chord-frame', x: 2, y: 2, width: 106, height: Y0 + box.rows * RH + 4, rx: 6 }));
    text(10, 23, symbol, { class: 'chord-name', 'font-size': 19, 'text-anchor': 'start' });
    for (let r = 0; r <= box.rows; r++) svg.appendChild(mk('line', { class: r === 0 && box.base === 1 ? 'fret-nut' : 'fret-wire', x1: X(X0), y1: Y0 + r * RH, x2: X(X1), y2: Y0 + r * RH }));
    if (box.base > 1) text(X(12), Y0 + RH * 0.7, String(box.base), { class: 'chord-base', 'font-size': 13, 'data-base': box.base });
    box.strings.forEach((s) => {
      const x = sx(s.stringIndex);
      svg.appendChild(mk('line', { class: 'fret-string', x1: x, y1: Y0, x2: x, y2: Y0 + box.rows * RH, 'stroke-width': 1.2 }));
      if (s.mark) text(x, Y0 - 6, s.mark === 'o' ? 'O' : '×', { class: 'chord-mark', 'font-size': 13, 'data-string': s.stringIndex, 'data-mark': s.mark });
      else svg.appendChild(mk('circle', { class: 'chord-dot', cx: x, cy: Y0 + (s.row - 0.5) * RH, r: 7, 'data-string': s.stringIndex, 'data-row': s.row }));
    });
    const tag = nextTag(86, 17);
    tag.setAttribute('class', 'play-next-tag');
    svg.appendChild(tag);
    boxes.push({ symbol, svg, tag });
    wrap.appendChild(svg);
  }
  return {
    el: wrap,
    show(state, l) {
      const now = l.cues[state.now], next = l.cues[state.next];
      for (const b of boxes) {
        b.svg.classList.toggle('is-now', !!now && now.symbol === b.symbol);
        b.svg.classList.toggle('is-next', !!next && next.symbol === b.symbol);
        b.tag.classList.toggle('on', !!next && next.symbol === b.symbol);
      }
      const named = (cls) => boxes.filter((b) => b.svg.classList.contains(cls)).map((b) => b.symbol).sort().join(' ');
      Object.assign(wrap.dataset, { cue: state.now === null ? '' : state.now, nextCue: state.next === null ? '' : state.next, now: named('is-now'), next: named('is-next') });
    },
    stamp: () => ({ cue: wrap.dataset.cue, now: wrap.dataset.now, next: wrap.dataset.next }),
  };
}
