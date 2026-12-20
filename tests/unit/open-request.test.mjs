// src/ui/songs/open-request.js: the cross-panel "open this song next time Songs
// is shown" request, and the "Play it on..." card row the Songs panel and the
// review screen both render. The store is a fake api.store(); the cards are
// built against a tiny stand-in document (no browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { OPEN_REQUEST_STORE_ID, requestOpenSong, renderPlayItOnCards } from '../../src/ui/songs/open-request.js';
import { INSTRUMENTS } from '../../src/instruments/index.js';
import { feasibility } from '../../src/song/feasibility.js';
import { SCHEMA, TICKS_PER_QUARTER } from '../../src/song/model.js';

function fakeApi() {
  const stores = {};
  return {
    store(id) { return { set(v) { stores[id] = v; }, get() { return stores[id]; } }; },
    _stores: stores,
  };
}

function fakeNode(tag) {
  return {
    tagName: tag, attrs: {}, children: [], listeners: {}, textContent: '',
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(type, fn) { this.listeners[type] = fn; },
    appendChild(c) { this.children.push(c); return c; },
  };
}
function all(node, pred, out = []) {
  if (pred(node)) out.push(node);
  node.children.forEach((c) => all(c, pred, out));
  return out;
}

function song() {
  return {
    schema: SCHEMA, id: 's1', title: 'S1', composer: null, licence: null, source: null,
    key: null, metre: { num: 4, den: 4 }, bpm: 100, ticksPerQuarter: TICKS_PER_QUARTER,
    parts: [
      { id: 'melody', name: 'Melody', notes: [{ start: 0, dur: 480, midi: 60 }, { start: 480, dur: 480, midi: 64 }] },
      // A second part in a very different range, so badges that ignore the part id cannot match.
      { id: 'bass', name: 'Bass', notes: [{ start: 0, dur: 480, midi: 24 }, { start: 480, dur: 480, midi: 28 }] },
    ],
    chords: [],
  };
}

const READY = INSTRUMENTS.filter((i) => i.status === 'ready');

test('the store id is the one the Songs panel reads', () => {
  assert.equal(OPEN_REQUEST_STORE_ID, 'songs-open-request');
});

test('requestOpenSong with only a song id fills every optional field with null', () => {
  const api = fakeApi();
  requestOpenSong(api, 'song-1');
  assert.deepEqual(api._stores[OPEN_REQUEST_STORE_ID], { songId: 'song-1', partId: null, instrumentId: null, returnTo: null, mode: null });
});

test('requestOpenSong carries part, instrument, return mod and lesson mode when given', () => {
  const api = fakeApi();
  requestOpenSong(api, 'song-1', 'bass', 'gtr', 'kbd', 'check');
  assert.deepEqual(api._stores[OPEN_REQUEST_STORE_ID], { songId: 'song-1', partId: 'bass', instrumentId: 'gtr', returnTo: 'kbd', mode: 'check' });
});

test('requestOpenSong turns empty-string optionals into null, so a blank never reads as a choice', () => {
  const api = fakeApi();
  requestOpenSong(api, 'song-1', '', '', '', '');
  assert.deepEqual(api._stores[OPEN_REQUEST_STORE_ID], { songId: 'song-1', partId: null, instrumentId: null, returnTo: null, mode: null });
});

test('the Play it on row has one card per ready instrument, each badged with the real feasibility result', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const s = song();
    const section = renderPlayItOnCards(s, 'melody', null, () => {});
    assert.equal(section.tagName, 'section');
    assert.equal(section.attrs['aria-label'], 'Play it on…');
    assert.equal(all(section, (n) => n.tagName === 'h5')[0].textContent, 'Play it on…');
    const cards = all(section, (n) => n.tagName === 'li');
    assert.equal(cards.length, READY.length);
    assert.ok(READY.length > 1);
    cards.forEach((card, i) => {
      const btn = all(card, (n) => n.tagName === 'button')[0];
      const f = feasibility(s, 'melody', READY[i]);
      assert.equal(btn.attrs.title, f.detail);
      assert.equal(all(btn, (n) => n.attrs.class === 'panel-songs-instrument-name')[0].textContent, READY[i].name);
      const badge = all(btn, (n) => n.attrs.class === 'panel-songs-badge')[0];
      assert.equal(badge.textContent, f.label);
      assert.equal(badge.attrs['data-feasibility'], f.level);
    });
  } finally {
    delete globalThis.document;
  }
});

test('the badges follow the part id that was asked for, not the first part', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const s = song();
    const labelsFor = (partId) => all(renderPlayItOnCards(s, partId, null, () => {}), (n) => n.attrs.class === 'panel-songs-badge').map((b) => b.textContent);
    const bass = labelsFor('bass');
    assert.deepEqual(bass, READY.map((inst) => feasibility(s, 'bass', inst).label));
    assert.notDeepEqual(bass, labelsFor('melody'), 'the fixture parts must read differently or this test proves nothing');
  } finally {
    delete globalThis.document;
  }
});

test('only the current instrument carries the current-card class', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const current = READY[1].id;
    const cards = all(renderPlayItOnCards(song(), 'melody', current, () => {}), (n) => n.tagName === 'li');
    const marked = cards.filter((c) => /panel-songs-instrument-card-current/.test(c.attrs.class));
    assert.equal(marked.length, 1);
    // Changed 20 Dec 2026 (fix pass 2, item 9): the card in use now comes first, so the cards that open
    // below it never push it (and its button) down. The check that the class is on the right card is
    // kept, by name instead of by position.
    assert.equal(all(marked[0], (n) => n.attrs.class === 'panel-songs-instrument-name')[0].textContent, READY[1].name);
    const none = all(renderPlayItOnCards(song(), 'melody', null, () => {}), (n) => n.tagName === 'li');
    assert.equal(none.filter((c) => /current/.test(c.attrs.class)).length, 0);
  } finally {
    delete globalThis.document;
  }
});

test('clicking a card hands that card\'s instrument to onPick', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const picked = [];
    const section = renderPlayItOnCards(song(), 'melody', null, (inst) => picked.push(inst.id));
    const buttons = all(section, (n) => n.tagName === 'button');
    buttons[2].listeners.click();
    buttons[0].listeners.click();
    assert.deepEqual(picked, [READY[2].id, READY[0].id]);
  } finally {
    delete globalThis.document;
  }
});

// A drum part (role 'percussion', as the MIDI/GP drum importers and the drum draft make it) lists
// only the instruments that can play some of it: a card per melodic instrument reading "N notes
// skipped" for every note said nothing and pushed the review screen's buttons far down.
test('a drum part shows only the instruments that can play some of it', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const s = song();
    s.parts = [{ id: 'drums', name: 'Drums (percussion)', role: 'percussion', notes: [{ start: 0, dur: 120, midi: 36, piece: 'kick' }, { start: 480, dur: 120, midi: 38, piece: 'snare' }] }];
    const names = all(renderPlayItOnCards(s, 'drums', null, () => {}), (n) => n.attrs.class === 'panel-songs-instrument-name').map((n) => n.textContent);
    const playable = READY.filter((inst) => feasibility(s, 'drums', inst).level !== 'unplayable').map((inst) => inst.name);
    assert.ok(playable.length >= 1 && playable.length < READY.length, 'fixture: some but not all instruments can play a drum part');
    assert.deepEqual(names, playable);
  } finally {
    delete globalThis.document;
  }
});

// Play-view plan Part D: a lesson shows only the instrument in use; the other cards sit behind one
// "Other instruments (N)" button (one level, no nesting). The cards stay in the list, in order, so
// every card is still one click away.
const visible = (section) => all(section, (n) => n.tagName === 'li').filter((c) => !c.hidden);
const moreBtn = (section) => all(section, (n) => n.tagName === 'button' && n.attrs.class === 'panel-songs-play-on-more')[0];

test('with an instrument in use, only its card shows and one button reveals the rest', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const current = READY[1].id, section = renderPlayItOnCards(song(), 'melody', current, () => {});
    assert.deepEqual(visible(section).map((c) => all(c, (n) => n.attrs.class === 'panel-songs-instrument-name')[0].textContent), [READY[1].name]);
    const more = moreBtn(section), list = all(section, (n) => n.tagName === 'ul')[0];
    assert.equal(more.textContent, 'Other instruments (' + (READY.length - 1) + ')');
    assert.equal(more.attrs['aria-expanded'], 'false');
    assert.equal(more.attrs['aria-controls'], list.attrs.id);
    more.listeners.click();
    assert.equal(visible(section).length, READY.length, 'one click shows every card');
    assert.equal(more.attrs['aria-expanded'], 'true');
    assert.equal(more.textContent, 'Hide other instruments');
    more.listeners.click();
    assert.equal(visible(section).length, 1);
    assert.equal(all(section, (n) => n.tagName === 'ul').length, 1, 'one list, no nested menu');
  } finally {
    delete globalThis.document;
  }
});

test('with no instrument in use, or nothing else to offer, every card shows and there is no button', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const none = renderPlayItOnCards(song(), 'melody', null, () => {});
    assert.equal(visible(none).length, READY.length);
    assert.equal(moreBtn(none), undefined);
    const s = song();
    s.parts = [{ id: 'drums', name: 'Drums', role: 'percussion', notes: [{ start: 0, dur: 120, midi: 36, piece: 'kick' }] }];
    const kit = renderPlayItOnCards(s, 'drums', 'drum-kit', () => {});
    assert.deepEqual(visible(kit).map((c) => all(c, (n) => n.attrs.class === 'panel-songs-instrument-name')[0].textContent), ['Drum kit']);
    assert.equal(moreBtn(kit), undefined, 'a drum part offers the drum kit only, so nothing is hidden');
  } finally {
    delete globalThis.document;
  }
});

test('when the instrument in use cannot play the part, the other cards are already shown (the way out the lesson promises)', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    assert.equal(feasibility(song(), 'melody', READY.find((i) => i.id === 'drum-kit')).level, 'unplayable', 'fixture');
    const section = renderPlayItOnCards(song(), 'melody', 'drum-kit', () => {});
    assert.equal(visible(section).length, READY.length);
    assert.equal(moreBtn(section).attrs['aria-expanded'], 'true');
  } finally {
    delete globalThis.document;
  }
});

// Fix pass 2, item 8: in a drum lesson the drum kit is the only card, and a "Play it on…" row with one
// card (the one in use) offers nothing. The lesson asks for the row without a lone card (`hideAlone`)
// and gets none; the review screen, whose card starts the practice, still gets its one card (above).
test('in a lesson, a row whose only card is the instrument in use is not drawn; one that offers a way out still is', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const s = song();
    s.parts = [{ id: 'drums', name: 'Drums', role: 'percussion', notes: [{ start: 0, dur: 120, midi: 36, piece: 'kick' }] }];
    assert.equal(renderPlayItOnCards(s, 'drums', 'drum-kit', () => {}, { hideAlone: true }), null);
    const kbdOnDrums = renderPlayItOnCards(s, 'drums', 'kbd', () => {}, { hideAlone: true });
    assert.deepEqual(visible(kbdOnDrums).map((c) => all(c, (n) => n.attrs.class === 'panel-songs-instrument-name')[0].textContent), ['Drum kit'], 'an instrument that cannot play the part still sees the drum kit');
    const stuck = renderPlayItOnCards(song(), 'melody', 'drum-kit', () => {}, { hideAlone: true });
    assert.equal(visible(stuck).length, READY.length, 'the unplayable part still opens every other instrument');
    assert.notEqual(renderPlayItOnCards(song(), 'melody', READY[1].id, () => {}, { hideAlone: true }), null);
  } finally {
    delete globalThis.document;
  }
});

// Fix pass 2, item 9: the button that shows and hides the other cards stays where it was pressed,
// beside the card in use, instead of dropping below every card once they open.
test('"Other instruments" sits in the card in use, so it does not move when the other cards open', () => {
  globalThis.document = { createElement: fakeNode };
  try {
    const current = READY[1].id, section = renderPlayItOnCards(song(), 'melody', current, () => {});
    const card = all(section, (n) => n.tagName === 'li').find((c) => /current/.test(c.attrs.class));
    const more = moreBtn(section);
    assert.equal(all(section, (n) => n.tagName === 'li')[0], card, 'the card in use comes first, so no card opens above it');
    assert.ok(all(card, (n) => n === more).length === 1, 'the button is inside the card in use');
    more.listeners.click();
    assert.equal(more.textContent, 'Hide other instruments');
    assert.ok(all(card, (n) => n === more).length === 1, 'and stays there once the others show');
  } finally {
    delete globalThis.document;
  }
});
