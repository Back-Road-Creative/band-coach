// Open-request store and the "Play it on…" card row, split out of src/ui/songs.js so
// songs/review.js and editor.js can import them without looping back through songs.js.
import { INSTRUMENTS } from '../../instruments/index.js';
import { feasibility } from '../../song/feasibility.js';
import { el } from '../dom.js';
import { t } from '../../core/i18n.js';

const READY_INSTRUMENTS = INSTRUMENTS.filter((i) => i.status === 'ready');

// "Play it on…" row (plan D8): one card per ready instrument with a
// feasibility badge (src/song/feasibility.js -- itself built only on
// fitToInstrument()'s real result, never a guessed score). Module-level and
// exported (not a mountSongsPanel closure) so the review screen
// (src/ui/songs/review.js) renders the exact same row as songs.js's
// renderPlayItOn(), without this panel's own practice-session state.
// `onPick(instrument)` fires when a card is clicked; each caller passes its
// own handler.
// Only the instrument in use is shown; the rest wait behind one "Other
// instruments (N)" button (play-view plan Part D), already open when the
// instrument in use cannot play the part, since that lesson points here for
// the way out. The card in use comes first and holds the button, so the cards
// that open below never move it; the rest follow in order, in the one list. `hideAlone` (a lesson):
// no row when its only card is the instrument in use (a drum part on the kit).
let playOnSeq = 0;
export function renderPlayItOnCards(song, partId, currentInstrumentId, onPick, { hideAlone } = {}) {
  const section = el('section', { class: 'panel-songs-play-on', 'aria-label': t('songs.playOn') });
  section.appendChild(el('h5', { text: t('songs.playOn') }));
  const listId = 'playOnList' + (++playOnSeq), list = el('ul', { class: 'panel-songs-play-on-list', id: listId });
  const others = [];
  let stuck = false, mine = null;
  // A drum part lists only the instruments that can play some of it (the kit); a card per melodic
  // instrument with every note skipped says nothing.
  const part = (song.parts || []).find((p) => p.id === partId);
  const drums = !!part && part.role === 'percussion';
  READY_INSTRUMENTS.forEach((instrument) => {
    const f = feasibility(song, partId, instrument);
    if (drums && f.level === 'unplayable') return;
    const isCurrent = instrument.id === currentInstrumentId;
    const card = el('li', {
      class: 'panel-songs-instrument-card' + (isCurrent ? ' panel-songs-instrument-card-current' : ''),
    });
    const btn = el('button', {
      type: 'button',
      class: 'panel-songs-instrument-btn',
      title: f.detail,
      onclick: () => onPick(instrument),
    });
    btn.appendChild(el('span', { class: 'panel-songs-instrument-name', text: instrument.name }));
    btn.appendChild(el('span', { class: 'panel-songs-badge', 'data-feasibility': f.level, text: f.label }));
    card.appendChild(btn);
    if (isCurrent) { mine = card; stuck = f.level === 'unplayable' || f.level === 'empty'; } else others.push(card);
  });
  [].concat(mine || [], others).forEach((card) => list.appendChild(card));
  section.appendChild(list);
  if (!others.length && mine && !stuck && hideAlone) return null;
  if (!mine || !others.length) return section; // no card in use, or nothing else to offer
  let open = stuck;
  const more = el('button', { type: 'button', class: 'panel-songs-play-on-more', 'aria-controls': listId, onclick: () => show(!open) });
  const show = (value) => {
    open = value;
    others.forEach((card) => { card.hidden = !open; });
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? t('songs.playOnHide') : t('songs.playOnMore', { count: others.length });
  };
  show(open);
  mine.appendChild(more);
  return section;
}

// A cross-panel "open this song's lesson next time Songs is shown" request
// (used by src/ui/learn.js's "Practise this" button, since a panel only
// ever gets its OWN mounted instance -- there is no direct call from one
// panel's module into another's running closure). Backed by this panel's
// own saved-data slot (api.store, see src/ui/panels.js's sanitizePanelData
// contract: a plain, <=256KB JSON object, silently dropped if malformed),
// so it survives exactly as long as a real click-through would need and no
// longer -- mountSongsPanel's show() below reads it once and clears it.
export const OPEN_REQUEST_STORE_ID = 'songs-open-request';
// returnTo (C11a): an optional mod id to hand back to api.setMod() once this
// lesson reaches its end (renderPractice's 'Back to practice' below) --
// omitted by every caller before this one (capture's 'Make it a lesson',
// the editor, songs/review.js), which is exactly why it is the 5th,
// optional parameter rather than a change to any of their call sites.
// mode (P2): an optional lesson mode ('rehearse'/'check') the keyboard
// pathway panel's Check-step action hands off, so a learner following the
// panel lands straight in Check mode rather than Learn -- omitted by every
// earlier caller, which is why it is the 6th, optional parameter.
export function requestOpenSong(api, songId, partId, instrumentId, returnTo, mode) {
  api.store(OPEN_REQUEST_STORE_ID).set({ songId, partId: partId || null, instrumentId: instrumentId || null, returnTo: returnTo || null, mode: mode || null });
}
