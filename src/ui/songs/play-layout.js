// Geometry for the guitar-family and keyboard Play view (src/ui/songs/play-view.js)
// and the tab (step-view.js). Pure: it places what the cue list already chose and
// never picks a string, fret or key itself.

// The frets the fretboard shows, lo..hi (absolute: counted from the nut), for the
// absolute frets `frets` the music needs and the `capo`. Up to `span` frets
// starting at the nut while that is enough (at least four, one spare past the
// highest note); else a window that starts one below the lowest note and still
// holds the highest. Never cuts a note off: a stretch wider than `span` is shown
// whole. `keep`: the window on screen, kept while every note still fits in it.
export function fretWindow(frets, span = 8, keep = null, capo = 0) {
  if (keep && frets.every((f) => f >= keep.lo && f <= keep.hi) && capo <= keep.hi) return keep;
  const top = Math.max(capo, ...frets), bottom = Math.min(...frets);
  if (top <= span) return { lo: 1, hi: Math.max(4, Math.min(span, top + 1)) };
  const lo = Math.max(1, Math.min(bottom - 1, top - span + 2));
  return { lo, hi: Math.max(top, lo + span - 1) };
}

// A chord box for a chord cue's targets (one per string, low to high): `base` is
// the fret of the box's top row (1: the nut is drawn), `rows` how many frets it
// spans, and per string either a mark ('o' open, 'x' not played) or the row of
// its dot. null for a chord with no strings (a keyboard's notes).
export function chordBox(targets, rows = 4) {
  if (!targets.length || targets.some((s) => s.stringIndex === undefined)) return null;
  const fretted = targets.filter((s) => s.fret > 0).map((s) => s.fret);
  const top = fretted.length ? Math.max(...fretted) : 0;
  const base = top <= rows ? 1 : Math.min(...fretted);
  return {
    base,
    rows: Math.max(rows, top - base + 1),
    strings: targets.map((s) => ({ stringIndex: s.stringIndex, mark: s.muted ? 'x' : s.open ? 'o' : null, row: s.fret > 0 ? s.fret - base + 1 : null })),
  };
}

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const white = (m) => WHITE.includes(((m % 12) + 12) % 12);
// The keys a keyboard strip covers for `midis`: from the C or F at or below the
// lowest to the E or B at or above the highest, widened (to the next E or B) to
// at least `minWhite` white keys.
export function keyRange(midis, minWhite = 8) {
  let lo = Math.min(...midis), hi = Math.max(...midis);
  while (lo % 12 !== 0 && lo % 12 !== 5) lo--;
  while (hi % 12 !== 4 && hi % 12 !== 11) hi++;
  let count = 0;
  for (let m = lo; m <= hi; m++) if (white(m)) count++;
  while (count < minWhite || (hi % 12 !== 4 && hi % 12 !== 11)) { hi++; if (white(hi)) count++; }
  return { lo, hi };
}

// Where the tab puts each note: `ticks` in time order -> [{ i, row, x }]. As many
// notes to a row as fit `minGap` apart; inside a row x follows the time, and a
// short last row keeps the spacing of the rows before it rather than stretching.
// With `bars` (bar-line ticks), unless a bar has more notes than a row, a row holds whole bars, x follows the time inside
// them on one scale for every row (a rest keeps its room), and `.lines` lists each
// bar line ({ row, x }): half a gap before a bar's first beat, half a gap past a row's end.
export function tabLayout(ticks, { left = 20, right = 330, minGap = 24, bars = null } = {}) {
  const per = Math.floor((right - left) / minGap) + 1, width = right - left, out = [];
  Object.defineProperty(out, 'lines', { value: [] });
  const place = (r, idx, x0, scaleOf) => {
    const xs = idx.map((k) => left + scaleOf(ticks[k]));
    for (let k = 1; k < xs.length; k++) xs[k] = Math.max(xs[k], xs[k - 1] + minGap);
    if (xs[xs.length - 1] > right) { xs[xs.length - 1] = right; for (let k = xs.length - 2; k >= 0; k--) xs[k] = Math.min(xs[k], xs[k + 1] - minGap); }
    xs.forEach((x, k) => out.push({ i: idx[k], row: r, x }));
  };
  const barOf = (t) => { let b = 0; while (b + 2 < bars.length && bars[b + 1] <= t) b++; return b; }, groups = [];
  if (bars && bars.length > 1) ticks.forEach((t, k) => { const b = barOf(t), g = groups[groups.length - 1]; if (g && g.b === b) g.idx.push(k); else groups.push({ b, idx: [k] }); });
  // A bar too full for one row is laid out by count instead (no bar lines).
  if (groups.length && groups.every((g) => g.idx.length <= per)) {
    // Whole bars to a row, as few rows as fit, then the bars shared out evenly between them.
    const pack = (cap) => {
      const rows = [];
      for (const g of groups) {
        const row = rows[rows.length - 1];
        if (row && row.idx.length + g.idx.length <= per && g.b === row.b1 + 1 && row.b1 - row.b0 + 1 < cap) { row.idx.push(...g.idx); row.b1 = g.b; } else rows.push({ b0: g.b, b1: g.b, idx: g.idx.slice() });
      }
      return rows;
    };
    const rows = pack(Math.ceil(groups.length / pack(Infinity).length));
    const span = Math.max(...rows.map((row) => bars[row.b1 + 1] - bars[row.b0]));
    rows.forEach((row, r) => {
      const s0 = bars[row.b0], frac = (t) => ((t - s0) / span) * width;
      place(r, row.idx, left, frac);
      for (let b = row.b0 + 1; b <= row.b1 + 1; b++) out.lines.push({ row: r, x: b > row.b1 ? Math.min(right, left + frac(bars[b])) + minGap / 2 : left + frac(bars[b]) - minGap / 2 });
    });
    return out;
  }
  let scale = Infinity;
  for (let r = 0; r * per < ticks.length; r++) {
    const idx = ticks.slice(r * per, (r + 1) * per).map((_, k) => r * per + k), t0 = ticks[idx[0]], span = ticks[idx[idx.length - 1]] - t0;
    if (span > 0 && (idx.length === per || scale === Infinity)) scale = Math.min(scale, width / span);
    place(r, idx, left, (t) => (scale === Infinity ? 0 : (t - t0) * scale));
  }
  return out;
}
