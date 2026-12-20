// The strip above a song's notes during a try: the beat number, and a runway of
// the notes sliding toward a "now" line, each reaching it the moment to play it.
// Timing comes from src/core/beat-cues.js; songs.js decides what a step may show
// (guideSpec: Check gets the count-in and nothing to follow).
//
// One canvas lives through the whole try. renderPractice() rebuilds the panel's
// DOM, so it calls attach() again rather than this module owning a place on the
// page. It carries its state as data-* attributes for tests: phase (count, play,
// done), beat, index, runway (on, off), motion (slide, step), blocks, clicks.
import { t } from '../../core/i18n.js';
import { beatAt, cueClock, runwayBlocks } from '../../core/beat-cues.js';
import { pieceLabel } from '../../song/cue-list.js';

const LOOKAHEAD_SEC = 0.12;
// `cues` (optional): the step's cue list, so the strip can stamp which cue its
// blocks at the "now" line belong to (data-cue, data-now, data-next) for the
// Play view's guard (src/ui/songs/play-view.js).
// `decorate(ctx, blocks, { laneH, lanesX })` (optional): draws over the blocks each frame (the live marks, try-marks.js).
export function createBeatGuide({ countTimes, originSec, spec: given, now, latencyMs, click, clicksOn, cues, decorate }) {
  // Sizes are for a 640-wide canvas; a phone shows it at about half that, so
  // the text and the rows are drawn big enough to survive it. Named drum rows
  // get a narrower canvas on a phone, so each row shows nearly full size.
  let spec = given;
  const rows = spec.rows.length;
  const named = rows > 0 && spec.rows[0] !== null, narrow = named && !!(window.matchMedia && window.matchMedia('(max-width: 560px)').matches);
  const WIDTH = narrow ? 400 : 640, height = Math.max(120, rows * (narrow ? 34 : 30));
  const canvas = document.createElement('canvas');
  canvas.className = 'panel-songs-beat-guide';
  canvas.width = WIDTH; canvas.height = height;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('songs.beatGuide.label'));
  const steps = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  canvas.dataset.runway = spec.runway ? 'on' : 'off';
  canvas.dataset.motion = steps ? 'step' : 'slide';
  canvas.dataset.clicks = '0';
  const ctx = canvas.getContext('2d');
  // The drum names' column fits its longest name (up to a little over half the
  // strip); past that the names get smaller, never squeezed sideways.
  const font = (n) => `600 ${n}px "Barlow Condensed", Arial, sans-serif`;
  ctx.font = font(22);
  const widest = named ? Math.max(...spec.rows.map((p) => ctx.measureText(pieceLabel(p)).width)) : 0;
  const lanesX = named ? Math.round(Math.min(WIDTH * 0.55, Math.max(180, widest + 86))) : 80, nowX = lanesX + (narrow ? 24 : 40);
  const labelPx = Math.min(22, Math.floor((22 * (lanesX - 86)) / (widest || 1)));
  const playTimes = spec.phraseBeats.map((s) => originSec + s);
  const beatSec = spec.phraseBeats.length > 1 ? spec.phraseBeats[1] - spec.phraseBeats[0] : 0.75;
  const nowInk = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2f93ee';
  let frameId = null, stopped = false, next = 0, sounded = 0;

  // Clicks are booked a little ahead on the real audio clock, like the trainer's.
  // clicksOn is a flag, or a function asked on every frame: a drum kit's clicks start at the first real MIDI hit.
  function bookClicks(audioNow) {
    if (typeof clicksOn === 'function' ? !clicksOn() : !clicksOn) return;
    while (next < playTimes.length && playTimes[next] < audioNow + LOOKAHEAD_SEC) {
      if (playTimes[next] > audioNow - 0.01) { click(playTimes[next], next % spec.perBar === 0); sounded++; }
      next++;
    }
  }

  function drawNumber(beat) {
    if (!beat) return;
    ctx.fillStyle = beat.n === 1 ? '#f3c52f' : '#e9edf6';
    ctx.font = `700 ${Math.round(64 * (steps ? 1 : 1 + 0.18 * beat.pulse))}px "Barlow Condensed", Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(beat.n), 36, height / 2);
  }

  const beatOf = (at) => { const counting = at < originSec, times = counting ? countTimes : playTimes; return { counting, times, beat: beatAt(at, times, counting ? countTimes.length : spec.perBar) }; };
  // Where the runway is drawn for clock time `at`, in phrase seconds: reduced
  // motion steps it to the latest beat or note start, so a note sits on the line
  // for its whole turn. Stepped onto the note's own seconds, never origin + start
  // - origin, which floating point can leave a hair short (the strip then showed
  // the cue before for a whole turn, and the guard fired).
  function shownAt(at) {
    const { counting, times, beat } = beatOf(at), rel = at - originSec;
    if (!steps || !beat) return rel;
    let s = counting ? times[beat.index] - originSec : spec.phraseBeats[beat.index];
    for (const n of spec.notes) if (n.sec <= rel && n.sec > s) s = n.sec;
    return s;
  }
  const blocksAt = (at) => runwayBlocks(spec.notes, shownAt(at), { windowSec: 4 * beatSec, nowX, width: WIDTH });
  // What the strip shows at `at`: the latest cue on the line, and the first one coming.
  function stampAt(at) {
    if (!cues || !spec.runway) return null;
    const blocks = blocksAt(at), cueOf = (b) => cues.findIndex((c) => c.startSec === b.note.sec);
    const due = blocks.filter((b) => b.x <= nowX && b.x + Math.max(6, b.w) > nowX), ahead = blocks.filter((b) => b.x > nowX);
    const cue = due.length ? Math.max(...due.map(cueOf)) : -1, coming = ahead.length ? Math.min(...ahead.map(cueOf)) : -1;
    const names = (i, bs) => (i < 0 ? '' : [...new Set(bs.filter((b) => cueOf(b) === i).map((b) => b.note.piece))].sort().join(' '));
    return { cue: cue < 0 ? '' : String(cue), now: names(cue, due), next: names(coming, ahead) };
  }

  // Due blocks are filled in the accent inside a solid outline; the next ones
  // carry a dashed outline (the Play view's NOW and NEXT, never colour alone).
  function drawRunway(at) {
    const laneH = height / rows, blocks = blocksAt(at), stamp = cues ? stampAt(at) : null;
    if (named) {
      ctx.fillStyle = '#c4d0e6'; ctx.font = font(labelPx); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      spec.rows.forEach((piece, i) => ctx.fillText(pieceLabel(piece), lanesX - 6, laneH * (i + 0.5), lanesX - 80));
    }
    const coming = blocks.filter((b) => b.x > nowX), nextSec = coming.length ? Math.min(...coming.map((b) => b.note.sec)) : null;
    ctx.save(); ctx.beginPath(); ctx.rect(lanesX, 0, WIDTH - lanesX, height); ctx.clip();
    blocks.forEach((b) => {
      const w = Math.max(6, b.w), due = b.x <= nowX && b.x + w >= nowX, y = b.row * laneH + 3, h = laneH - 6;
      ctx.fillStyle = due ? nowInk : b.x + w < nowX ? '#3a4256' : b.note.sec === nextSec ? '#e9edf6' : '#8592ad';
      ctx.fillRect(b.x, y, w, h);
      if (due) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([]); ctx.strokeRect(b.x, y, w, h); }
      if (!due && b.note.sec === nextSec) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.strokeRect(b.x - 3, y - 2, w + 6, h + 4); ctx.setLineDash([]); }
    });
    if (decorate) decorate(ctx, blocks, { laneH, lanesX });
    ctx.restore();
    ctx.strokeStyle = '#f3c52f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(nowX, 0); ctx.lineTo(nowX, height); ctx.stroke();
    if (stamp) Object.assign(canvas.dataset, { cue: stamp.cue, now: stamp.now, next: stamp.next });
    return blocks.length;
  }

  function draw() {
    const audioNow = now(), at = cueClock(audioNow, latencyMs, 0);
    bookClicks(audioNow);
    const { counting, beat } = beatOf(at);
    const phase = counting ? 'count' : beat ? 'play' : 'done';
    ctx.fillStyle = '#10141f'; ctx.fillRect(0, 0, WIDTH, height);
    drawNumber(beat);
    const blocks = spec.runway ? drawRunway(at) : 0;
    // Nothing is left to show once a Check try's count-in is over.
    canvas.hidden = phase === 'done' && !spec.runway;
    Object.assign(canvas.dataset, { phase, beat: beat ? beat.n : '', index: beat ? beat.index : '', blocks, clicks: sounded });
  }

  function frame() {
    frameId = null;
    if (stopped || !canvas.isConnected) return;
    draw();
    frameId = requestAnimationFrame(frame);
  }

  return {
    stampAt,
    // The guard found a view that disagrees: keep the count, drop the runway.
    off() { spec = { ...spec, runway: false }; canvas.dataset.runway = 'off'; delete canvas.dataset.cue; delete canvas.dataset.now; delete canvas.dataset.next; },
    attach(parent, keepScroll) {
      if (stopped) return;
      parent.appendChild(canvas);
      // The strip is new height on the page, and a long step can start it below the fold (the Play view sizes itself to fit instead).
      if (!keepScroll) canvas.scrollIntoView({ block: 'nearest' });
      if (frameId === null) frameId = requestAnimationFrame(frame);
    },
    stop() {
      stopped = true;
      if (frameId !== null) cancelAnimationFrame(frameId);
      frameId = null;
      canvas.remove();
    },
  };
}
