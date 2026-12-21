// What sits above and below an open song's lesson at phone size (390x844). Only Edit notes, Play
// along and Add backing track stay above the lesson; Export, Share, Save a copy, Print and Download
// sheet (SVG) sit below it, each still one tap (no menu), so the lesson starts near the top.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage, VIEWPORTS } from '../helpers/browser.mjs';

const MOVED = ['Export', 'Share', 'Save a copy', 'Print', 'Download sheet (SVG)'];

async function open(page, instrument, title) {
  await page.setViewport(VIEWPORTS.phone);
  await page.evaluate(`window.__coach.setMod('${instrument}')`);
  await page.evaluate("window.__coach.openPanel('songs')");
  await page.waitFor("document.querySelectorAll('.panel-songs-row button').length > 0");
  await page.evaluate(`Array.from(document.querySelectorAll('.panel-songs-row button')).find(b => b.textContent === ${JSON.stringify(title)}).click()`);
  await page.waitFor("document.querySelector('.panel-songs-practice h4')");
}

const LAYOUT = `(() => {
  const practice = document.querySelector('.panel-songs-practice');
  const top = document.querySelector('.panel-songs-song-top');
  const below = Array.from(document.querySelectorAll('.panel-songs-song-more button'));
  const pr = practice.getBoundingClientRect();
  return {
    top: Array.from(top.querySelectorAll('button')).map((b) => b.textContent),
    topHeight: Math.round(top.getBoundingClientRect().height),
    below: below.map((b) => b.textContent),
    belowAfterLesson: below.every((b) => b.getBoundingClientRect().top >= pr.bottom - 1 && (practice.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)),
    belowShown: below.every((b) => b.offsetParent !== null),
    // With the song's top row at the top of the screen: where the lesson title lands.
    titleFromTop: Math.round(document.getElementById('songsPracticeHeading').getBoundingClientRect().top - top.getBoundingClientRect().top),
  };
})()`;

for (const [instrument, title, topRow] of [['drum-kit', 'Rock beat', ['Play along', 'Add backing track']], ['gtr', 'Hot Cross Buns', ['Edit notes', 'Play along', 'Add backing track']]]) {
  test(`${title}: the file actions sit below the lesson, the lesson title near the top`, async (t) => {
    const page = await launchPage(HTML_PATH);
    t.after(() => page.close());
    await open(page, instrument, title);
    const l = await page.evaluate(LAYOUT);
    assert.deepEqual(l.top, topRow);
    assert.deepEqual(l.below, MOVED);
    assert.ok(l.belowAfterLesson, 'below the lesson');
    assert.ok(l.belowShown, 'each one shown, one tap');
    assert.ok(l.topHeight <= 112, 'at most two rows of buttons above the lesson: ' + l.topHeight);
    assert.ok(l.titleFromTop <= 130, 'the lesson title is right under them: ' + l.titleFromTop);
    assert.deepEqual(page.exceptions, []);
  });
}
