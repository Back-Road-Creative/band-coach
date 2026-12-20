// Play view, guitar family and keyboard (plan Part B): agreement at every cue.
// For every starter song on guitar, bass, ukulele and keyboard, on the step that
// plays the whole piece, every cue is lit on every view on screen (the
// fretboard or keyboard, and the tab) and the strip is read at the cue's middle:
// each names exactly the cue list's string and fret (or key) for NOW and the
// following cue's for NEXT, with exactly one dot per note (audit finding 5: the
// old panel lit every place a pitch can be played). A keyboard block's letter
// is the cue list's letter, the one the staff spells.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSong } from '../helpers/strings-play.mjs';
import { starterSongs, starterFolkTunes } from '../../src/song/starter/index.js';

const SONGS = [...starterSongs, ...starterFolkTunes].map((s) => s.title);

async function checkAll(t, instrument) {
  const page = await openSong(t, { instrument, song: 'Hot Cross Buns', prefs: { playView: 'both' } });
  // The starter songs listed for this instrument (a bass is offered fewer).
  const listed = JSON.parse(await page.evaluate("JSON.stringify(Array.from(document.querySelectorAll('.panel-songs-row button')).map(b => b.textContent))")).filter((x) => SONGS.includes(x));
  assert.ok(listed.length >= 8, `${listed.length} starter songs listed on ${instrument}`);
  let cuesSeen = 0;
  for (const title of listed) {
    await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === ${JSON.stringify(title)}).click()`);
    await page.waitFor(`document.querySelector('#songsPracticeHeading') && document.querySelector('#songsPracticeHeading').textContent === ${JSON.stringify(title)}`);
    const { cues } = JSON.parse(await page.evaluate('JSON.stringify(window.__songsPlayStamps({ step: -1 }))'));
    assert.ok(cues.length > 0, `${title} on ${instrument}: the whole-piece step has cues`);
    const views = instrument === 'kbd' ? 1 : 2;
    cues.forEach(({ want, views: drawn, strip }, i) => {
      const at = `${title} on ${instrument}, cue ${i}`;
      assert.equal(drawn.length, views, `${at}: ${views === 2 ? 'the fretboard and the tab' : 'the keyboard'} are on screen`);
      for (const v of drawn) {
        assert.deepEqual([v.cue, v.now, v.next], [String(i), want.now, want.next], `${at}: a view names the cue list's NOW and NEXT`);
        assert.equal(v.count, want.now ? want.now.split(' ').length : 0, `${at}: exactly one mark per note`);
      }
      assert.ok(strip, `${at}: the strip runs on this step`);
      assert.equal(strip.cue, String(i), `${at}: the strip is on the same cue`);
      assert.equal(strip.now, want.now, `${at}: the strip names the same string and fret (or key)`);
      if (strip.next) assert.equal(strip.next, want.next, `${at}: the strip marks the same next`);
      if (instrument === 'kbd') assert.equal(strip.nowText.split(',').map((x) => x.replace(/ [RL]$/, '')).sort().join(','), want.text, `${at}: each block's letter is the cue list's`);
      else assert.equal(strip.nowText, [...new Set(want.now.split(' ').map((n) => n.split(':')[1]))].sort().join(','), `${at}: each block's label is its fret`);
    });
    cuesSeen += cues.length;
  }
  assert.ok(cuesSeen > 300, `${cuesSeen} cues checked on ${instrument}`);
  assert.deepEqual(page.exceptions, []);
}

for (const instrument of ['gtr', 'bass', 'uke', 'kbd']) {
  test(`${instrument}: at every cue of every starter song, every view and the strip name the cue list's targets, one mark per note`, (t) => checkAll(t, instrument));
}
