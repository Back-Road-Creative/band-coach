// Marks as you play (plan Part C): each cue's verdict from the live marker
// (src/song/live-marks.js, the final judge run on the inputs so far), drawn in
// three places from the same marks: a row of one mark per cue under the strip,
// a glyph on each block of the strip (beat-guide.js's `decorate` hook) and, on
// the drum picture, a mark on the pad hit last. Colour and shape come from
// src/core/verdicts.js, so colour is never the only signal. A pitched mark can
// still change until the try ends: until it is settled it is drawn neutral, as
// a plain ring ("Heard"), never in a verdict's colour.
import { t } from '../../core/i18n.js';
import { el } from '../dom.js';
import { VERDICTS } from '../../core/verdicts.js';

// One path per shape in a 10 x 10 box, stroked: the row (SVG) and the strip (canvas) draw the same ones.
const SHAPE = {
  check: 'M1.5 5.5L4 8L8.5 2', 'arrow-left': 'M8.5 5H1.5M4.5 2L1.5 5L4.5 8', 'arrow-right': 'M1.5 5H8.5M5.5 2L8.5 5L5.5 8',
  cross: 'M2 2L8 8M8 2L2 8', diamond: 'M5 1L9 5L5 9L1 5Z', plus: 'M5 1.5V8.5M1.5 5H8.5', ring: 'M5 1.5A3.5 3.5 0 1 1 4.99 1.5',
};
const NEUTRAL = '#c4d0e6';
const KEY = ['on-time', 'right', 'early', 'late', 'missed', 'wrong', 'heard'];
const NS = 'http://www.w3.org/2000/svg';

// What a mark looks like: { id (a verdict id, 'right' or 'heard'), shape, ink, token, word } or null (nothing yet).
// `right`: the cue is not judged on timing (an untimed step, a cue Wait for me held), so its good
// mark says "Right" (right drum or note, in the right order), never "On time".
function markStyle(verdict, settled, pitched, right = false) {
  if (!verdict) return null;
  if (pitched && !settled) return { id: 'heard', keyId: 'heard', shape: 'ring', ink: NEUTRAL, token: null, word: t('marks.heard') };
  const v = VERDICTS[verdict];
  // data-verdict stays the judge's verdict ('on-time'); only the word and the key entry change.
  if (right && verdict === 'on-time') return { id: verdict, keyId: 'right', shape: v.shape, ink: v.ink, token: v.token, word: t('marks.right') };
  return { id: verdict, keyId: verdict, shape: v.shape, ink: v.ink, token: v.token, word: t(v.key) };
}
const cueMark = (c, pitched, right) => markStyle(c.verdict, c.targets.every((x) => x.settled), pitched, right);

function glyph(style, size) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 10 10');
  svg.setAttribute('width', size); svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', SHAPE[style.shape]);
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', style.token ? `var(${style.token})` : 'var(--muted)');
  p.setAttribute('stroke-width', '1.8'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  return svg;
}

// The row: one mark per cue (chords excluded), and in words the mark of the
// newest input (`last`: { verdict, settled }, or null for none yet). Its state
// is on data-* for tests: each li's data-verdict ('' none yet, 'heard'
// unsettled pitched) and data-settled. `right(cue)`: the cue is judged on order, not timing (markStyle).
export function marksRow(cues, pitched, right = () => false) {
  const shown = cues.filter((c) => c.kind !== 'chord');
  const last = el('p', { class: 'panel-songs-mark-last', 'aria-live': 'polite' });
  const list = el('ol', { class: 'panel-songs-marks' });
  const items = shown.map((c) => { const li = el('li', { 'data-cue': String(c.i), 'data-verdict': '' }); list.appendChild(li); return li; });
  // The key: each mark in the row with its word, in one order, only those in use (hidden from a
  // screen reader: every mark already says its word).
  const key = el('p', { class: 'panel-songs-marks-key small', 'aria-hidden': 'true' });
  const box = el('div', { class: 'panel-songs-marks-box', role: 'group', 'aria-label': t('marks.label') }, [last, el('span', { class: 'small', text: t('marks.label') }), list, key]);
  return {
    el: box,
    update(marks, newest = null) {
      shown.forEach((c, k) => {
        const m = marks.cues[c.i], style = cueMark(m, pitched, right(c)), id = style ? style.id : '', settled = String(m.targets.every((x) => x.settled));
        const li = items[k], word = style ? style.keyId : '';
        if (li.dataset.verdict === id && li.dataset.settled === settled && li.dataset.word === word) return;
        li.dataset.verdict = id; li.dataset.settled = settled; li.dataset.word = word;
        li.replaceChildren(...(style ? [glyph(style, 18)] : []));
        li.setAttribute('aria-label', t('marks.note', { n: k + 1, verdict: style ? style.word : t('marks.pending') }));
      });
      const used = KEY.filter((k) => items.some((li) => li.dataset.word === k)), ids = used.join(' ');
      if (key.dataset.ids !== ids) {
        key.dataset.ids = ids;
        key.replaceChildren(...used.map(keyEntry));
      }
      const style = newest && markStyle(newest.verdict, newest.settled, pitched, !!newest.cue && right(newest.cue)), id = style ? style.id : '', word = style ? style.word : '';
      if (last.dataset.verdict === id && last.dataset.word === word) return;
      last.dataset.verdict = id; last.dataset.word = word;
      last.replaceChildren(...(style ? [glyph(style, 26), el('span', { text: style.word })] : []));
    },
  };
}

// One word of the key, with its mark.
function keyEntry(k) {
  const st = k === 'heard' ? markStyle(k, false, true) : k === 'right' ? markStyle('on-time', true, false, true) : markStyle(k, true, false);
  return el('span', { 'data-key': k }, [glyph(st, 14), el('span', { text: st.word })]);
}

// The row before a try (songs.js, in its reserved place): a dashed box per note, and every word the
// key can show, so the room kept for the key says what each mark means instead of standing empty.
export function marksRest(cues, keys) {
  const box = marksRow(cues, false).el;
  box.classList.replace('panel-songs-marks-box', 'panel-songs-marks-rest');
  box.querySelector('.panel-songs-marks-key').replaceChildren(...keys.map((k) => { const e = keyEntry(k); e.removeAttribute('data-key'); return e; }));
  // Hidden from a screen reader but for the line on top, where songs.js puts the last result.
  box.removeAttribute('role'); box.removeAttribute('aria-label');
  for (const e of box.children) if (!e.classList.contains('panel-songs-mark-last')) e.setAttribute('aria-hidden', 'true');
  box.querySelector('.panel-songs-mark-last').removeAttribute('aria-live');
  return box;
}

// The room the row takes at its fullest, never seen (songs.js reserves it on a step that will show
// marks, so the row coming, filling in and going moves nothing below it): a mark in every place, the
// newest mark's line, and every word of the key in `keys`. Its classes are its own, so nothing that
// reads the real row can find it; `.panel-songs-space` shares the row's rules in styles.css.
const SPACE = { 'panel-songs-marks-box': 'panel-songs-space', 'panel-songs-mark-last': 'panel-songs-space-last', 'panel-songs-marks': 'panel-songs-space-marks', 'panel-songs-marks-key': 'panel-songs-space-key' };
export function marksSpace(cues, keys) {
  const row = marksRow(cues, false), marks = [];
  cues.forEach((c) => { marks[c.i] = { verdict: 'missed', targets: c.targets.map(() => ({ settled: true })) }; });
  row.update({ cues: marks }, { verdict: 'early', settled: true });
  const box = row.el;
  box.querySelector('.panel-songs-marks-key').replaceChildren(...keys.map(keyEntry));
  for (const e of [box, ...box.querySelectorAll('*')]) {
    for (const [from, to] of Object.entries(SPACE)) if (e.classList && e.classList.contains(from)) e.classList.replace(from, to);
    for (const a of ['role', 'aria-label', 'aria-live', 'data-cue', 'data-verdict', 'data-settled', 'data-word', 'data-key', 'data-ids']) e.removeAttribute(a);
  }
  box.setAttribute('aria-hidden', 'true');
  return box;
}

// The strip's hook (createBeatGuide's `decorate`): a glyph over every block whose
// cue has a mark; on drums, each block takes its own drum's mark.
export function stripMarks(getMarks, cues, pitched) {
  const paths = {};
  const path = (s) => paths[s] || (paths[s] = new Path2D(SHAPE[s]));
  return (ctx, blocks, { laneH, lanesX }) => {
    const marks = getMarks();
    if (!marks) return;
    for (const b of blocks) {
      const i = cues.findIndex((c) => c.startSec === b.note.sec);
      const c = i >= 0 && marks.cues[i];
      if (!c || cues[i].kind === 'chord') continue;
      const k = b.note.piece ? cues[i].targets.findIndex((x) => x.piece === b.note.piece) : -1;
      const tg = k >= 0 ? c.targets[k] : null;
      const style = tg ? markStyle(tg.verdict, tg.settled, pitched) : cueMark(c, pitched);
      if (!style) continue;
      // On the block's part still in view (a passed block slides under the row names).
      const size = Math.min(laneH - 4, 26), x = Math.max(b.x, lanesX) + 2, y = b.row * laneH + (laneH - size) / 2;
      if (b.x + Math.max(6, b.w) < lanesX + size / 2) continue;
      ctx.save();
      ctx.fillStyle = '#10141f'; ctx.fillRect(x - 1, y - 1, size + 2, size + 2);
      ctx.translate(x, y); ctx.scale(size / 10, size / 10);
      ctx.strokeStyle = style.ink; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.stroke(path(style.shape));
      ctx.restore();
    }
  };
}

// The drum picture: the mark of the newest hit, on the pad that was hit (one at a time).
// A hit with no mark (a microphone sound the judge forgives) leaves the last mark where it is.
export function padMark(svg, piece, verdict) {
  if (!verdict) return;
  const old = svg.querySelector('.play-mark');
  if (old) old.remove();
  const pad = piece && svg.querySelector(`.kit-pc[data-piece="${piece}"]`);
  const style = markStyle(verdict, true, false);
  if (!pad || !style) { delete svg.dataset.mark; return; }
  // Centred on the pad's top edge, clear of its name, so it reads as this pad's mark and not a neighbour's.
  const b = pad.getBBox(), size = 0.09;
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('class', 'play-mark');
  g.dataset.piece = piece; g.dataset.verdict = verdict;
  g.setAttribute('transform', `translate(${b.x + b.width / 2 - size / 2} ${b.y - size * 0.3}) scale(${size / 10})`);
  const disc = document.createElementNS(NS, 'circle');
  disc.setAttribute('cx', '5'); disc.setAttribute('cy', '5'); disc.setAttribute('r', '6');
  disc.setAttribute('fill', '#10141f');
  g.appendChild(disc);
  g.appendChild(glyph(style, 10).firstChild);
  svg.appendChild(g);
  svg.dataset.mark = piece + ' ' + verdict;
}

// The guitar and keyboard pictures: the newest note's mark, `size` across at (x, y),
// neutral "Heard" until settled; `name` is what it marks ("string:fret" or a key).
export function spotMark(svg, name, x, y, size, verdict, settled) {
  const style = name ? markStyle(verdict, settled, true) : null, id = style ? name + ' ' + style.id : undefined;
  if (svg.dataset.mark === id) return;
  const old = svg.querySelector('.play-mark');
  if (old) old.remove();
  if (!style) { delete svg.dataset.mark; return; }
  const g = document.createElementNS(NS, 'g'), disc = document.createElementNS(NS, 'circle');
  g.setAttribute('class', 'play-mark');
  Object.assign(g.dataset, { name, verdict: style.id });
  g.setAttribute('transform', `translate(${x - size / 2} ${y - size / 2}) scale(${size / 10})`);
  disc.setAttribute('cx', '5'); disc.setAttribute('cy', '5'); disc.setAttribute('r', '6.5');
  disc.setAttribute('fill', '#10141f');
  g.append(disc, glyph(style, 10).firstChild);
  svg.appendChild(g);
  svg.dataset.mark = id;
}
