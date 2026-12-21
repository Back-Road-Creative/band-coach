// The "How to play it" panel: pick an instrument and a note, see a diagram
// plus its accessible text description, and the instrument's playable range.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

test('fingerings panel opens, shows a default fretboard diagram, and reacts to a note pick', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());

  // The default mod at boot (kbd) has a keyboard How kind, so the panel opens
  // on it. Nothing has been picked yet, so no picker button claims to be pressed.
  assert.equal(await page.evaluate("document.querySelector('#picker button[aria-pressed=\"true\"]')"), null);
  await page.evaluate("window.__coach.openPanel('fingerings')");
  assert.equal(await page.evaluate('window.__coach.panelOpen()'), 'fingerings');
  assert.equal(await page.evaluate("document.getElementById('fingInstrument').value"), 'kbd');
  assert.equal(await page.evaluate("document.querySelectorAll('.fing-keyboard').length"), 1);
  assert.equal(await page.evaluate("document.querySelectorAll('.fing-keyboard .fing-hit').length"), 1);
  assert.equal(await page.evaluate("document.querySelector('.fing-keyboard .fing-hit').getAttribute('data-midi')"), '48');
  await page.evaluate("[...document.querySelectorAll('.fing-note-btn')].find(b => b.textContent === 'C4').click()");
  assert.equal(await page.evaluate("document.querySelector('.fing-keyboard .fing-hit').getAttribute('data-midi')"), '60');
  assert.match(await page.evaluate("document.getElementById('fingDesc').textContent"), /C4/);

  // Switch explicitly to guitar to pin the rest of the test down.
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'gtr'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("document.getElementById('fingInstrument').value"), 'gtr');
  const initialDesc = await page.evaluate("document.getElementById('fingDesc').textContent");
  assert.match(initialDesc, /open/);
  assert.ok(await page.evaluate("document.querySelectorAll('.fing-fretboard .fing-string').length") >= 6);

  // Pick a different note: the description and the highlighted fret change.
  await page.evaluate(`(function () {
    const btns = [...document.querySelectorAll('.fing-note-btn')];
    const target = btns.find(b => b.textContent === 'D3');
    target.click();
  })()`);
  const afterDesc = await page.evaluate("document.getElementById('fingDesc').textContent");
  assert.match(afterDesc, /D3/);
  assert.notEqual(afterDesc, initialDesc);
  assert.ok(await page.evaluate("document.querySelectorAll('.fing-fret.fing-hit').length") >= 1);

  // Switch instrument to the harmonica: a different diagram kind appears.
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'harp'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("document.querySelectorAll('.fing-harmonica .fing-hole').length"), 10);
  const harpDesc = await page.evaluate("document.getElementById('fingDesc').textContent");
  assert.match(harpDesc, /hole 1 blow/);

  // The instrument picker lists only instruments with a mapped fingering.
  const options = await page.evaluate("[...document.getElementById('fingInstrument').options].map(o => o.value)");
  assert.ok(options.includes('trumpet-bb'));
  assert.ok(options.includes('trombone'));
  assert.ok(options.includes('recorder-descant'));
  assert.ok(options.includes('voice'));
  assert.ok(options.includes('violin'));
  assert.ok(options.includes('tin-whistle'));
  assert.ok(options.includes('kbd'));
  assert.ok(!options.includes('wind'));
  assert.ok(options.includes('mallet-percussion'));

  // Bowed instruments are fretless: switching to violin draws a plain
  // fingerboard with no fret grid, never `.fing-fretboard`.
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'violin'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("document.querySelectorAll('.fing-fingerboard').length"), 1);
  assert.equal(await page.evaluate("document.querySelectorAll('.fing-fretboard').length"), 0);
  const violinDesc = await page.evaluate("document.getElementById('fingDesc').textContent");
  assert.doesNotMatch(violinDesc, /\bfret \d/);

  // The tin whistle resolves to the whistle fingering table, not the
  // recorder's, and draws holes like the recorder diagram (no thumb hole).
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'tin-whistle'; sel.dispatchEvent(new Event('change'));
  })()`);
  const whistleDesc = await page.evaluate("document.getElementById('fingDesc').textContent");
  assert.match(whistleDesc, /D5/);
  assert.equal(await page.evaluate("document.querySelectorAll('.fing-recorder .fing-recorder-hole').length"), 6);

  // Closing and reopening keeps the panel usable (mount tears down and remounts fresh).
  await page.evaluate('window.__coach.closePanel()');
  await page.evaluate("window.__coach.openPanel('fingerings')");
  assert.equal(await page.evaluate('window.__coach.panelOpen()'), 'fingerings');
});

test('fingerings panel: every keyed-woodwind instrument shows its own guidance, never the voice fallback', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());

  await page.evaluate("window.__coach.openPanel('fingerings')");
  const pick = id => page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = '${id}'; sel.dispatchEvent(new Event('change'));
  })()`);

  // Regression: these five all fell through to the voice diagram ("Sing
  // this pitch — no fingering needed.") before the keyed-woodwind branch
  // existed in diagramFor.
  for (const id of ['flute', 'clarinet-bb', 'oboe', 'sax-alto-eb', 'sax-tenor-bb']) {
    await pick(id);
    assert.equal(await page.evaluate("document.querySelectorAll('.fing-voice').length"), 0, id + ' must not render the voice diagram');
    assert.equal(await page.evaluate("document.querySelectorAll('.fing-keyed-woodwind').length"), 1, id + ' should render the keyed-woodwind diagram');
    const desc = await page.evaluate("document.getElementById('fingDesc').textContent");
    assert.doesNotMatch(desc, /Sing this pitch/, id + ' description must not be the voice text');
    const diagramText = await page.evaluate("document.querySelector('.fing-keyed-woodwind').textContent");
    assert.doesNotMatch(diagramText, /Sing this pitch/, id + ' diagram must not contain the voice text');
  }

  // Clarinet specifically: the rendered help contains the actual keyed-
  // woodwind chart text for the current pitch (audit's G3 example uses the
  // written low-G3 fingering — same table, low C4 is this app's default
  // note and names the footjoint keys instead).
  await pick('clarinet-bb');
  const clarinetDesc = await page.evaluate("document.getElementById('fingDesc').textContent");
  assert.match(clarinetDesc, /left hand: thumb/);
  assert.doesNotMatch(clarinetDesc, /Sing this pitch/);
});

test('fingerings panel: an unreviewed instrument shows the "not yet checked by a player" badge', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());

  await page.evaluate("window.__coach.openPanel('fingerings')");
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'gtr'; sel.dispatchEvent(new Event('change'));
  })()`);
  // Every instrument record currently ships provenance: null, so the badge
  // is visible on ordinary startup, not a rare edge case.
  const badge = await page.evaluate("document.querySelector('.fing-review-badge')?.textContent");
  assert.match(badge, /not yet checked by a player/i);
});

test('fingerings panel: capo, alternate tuning and left-handed controls', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());

  await page.evaluate("window.__coach.openPanel('fingerings')");
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'gtr'; sel.dispatchEvent(new Event('change'));
  })()`);

  // Guitar has a capo input and a named-alternate-tuning select.
  assert.equal(await page.evaluate("!!document.getElementById('fingCapo')"), true);
  const tuningOptions = await page.evaluate("[...document.getElementById('fingTuning').options].map(o => o.value)");
  assert.ok(tuningOptions.includes('standard'));
  assert.ok(tuningOptions.includes('drop-d'));

  // Standard tuning: the lowest string reads E2. Selecting drop-D (a real
  // entry point: select + change event) changes what that same string is,
  // reflected in both the diagram's string label and the description.
  const standardLowString = await page.evaluate("document.querySelectorAll('.fing-fretboard .fing-string-label')[5].textContent");
  assert.equal(standardLowString, 'E2');
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingTuning');
    sel.value = 'drop-d'; sel.dispatchEvent(new Event('change'));
  })()`);
  const dropDLowString = await page.evaluate("document.querySelectorAll('.fing-fretboard .fing-string-label')[5].textContent");
  assert.equal(dropDLowString, 'D2');

  // Setting a capo re-describes the same note relative to the capo.
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingTuning');
    sel.value = 'standard'; sel.dispatchEvent(new Event('change'));
  })()`);
  await page.evaluate(`(function () {
    const btns = [...document.querySelectorAll('.fing-note-btn')];
    const target = btns.find(b => b.textContent === 'F♯3');
    target.click();
  })()`);
  await page.evaluate(`(function () {
    const capo = document.getElementById('fingCapo');
    capo.value = '2'; capo.dispatchEvent(new Event('change'));
  })()`);
  const capoDesc = await page.evaluate("document.getElementById('fingDesc').textContent");
  assert.match(capoDesc, /capo/);

  // A note behind the capo says so plainly instead of just "not found".
  await page.evaluate(`(function () {
    const btns = [...document.querySelectorAll('.fing-note-btn')];
    const target = btns.find(b => b.textContent === 'E2');
    target.click();
  })()`);
  const belowCapoDesc = await page.evaluate("document.getElementById('fingDesc').textContent");
  assert.match(belowCapoDesc, /below the capo/);

  // Left-handed flips the fret diagram left to right: the open string (fret 0) and the
  // string names on the right, higher frets to the left; the string order stays.
  await page.evaluate(`(function () {
    const capo = document.getElementById('fingCapo');
    capo.value = '0'; capo.dispatchEvent(new Event('change'));
  })()`);
  const rightHandedOrder = await page.evaluate("[...document.querySelectorAll('.fing-fretboard .fing-string-label')].map(el => el.textContent)");
  await page.evaluate(`(function () {
    document.getElementById('fingLeftHanded').click();
  })()`);
  const leftHandedOrder = await page.evaluate("[...document.querySelectorAll('.fing-fretboard .fing-string-label')].map(el => el.textContent)");
  assert.deepEqual(leftHandedOrder, rightHandedOrder, 'string 1 still on top');
  const side = await page.evaluate(`(() => { const row = document.querySelector('.fing-fretboard .fing-string'), x = (e) => e.getBoundingClientRect().left;
    return { label: x(row.querySelector('.fing-string-label')), f0: x(row.querySelector('[data-fret="0"]')), f5: x(row.querySelector('[data-fret="5"]')) }; })()`);
  assert.ok(side.label > side.f0 && side.f0 > side.f5, 'label right of fret 0, fret 0 right of fret 5: ' + JSON.stringify(side));

  // Left-handed also applies to a fretless fingerboard instrument, but the
  // fingerboard has neither a capo nor a tuning picker.
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'violin'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("!!document.getElementById('fingCapo')"), false);
  assert.equal(await page.evaluate("!!document.getElementById('fingTuning')"), false);
  assert.equal(await page.evaluate("!!document.getElementById('fingLeftHanded')"), true);
  const violinRight = await page.evaluate("[...document.querySelectorAll('.fing-fingerboard .fing-string-label')].map(el => el.textContent)");
  await page.evaluate(`(function () {
    document.getElementById('fingLeftHanded').click();
  })()`);
  const violinLeft = await page.evaluate("[...document.querySelectorAll('.fing-fingerboard .fing-string-label')].map(el => el.textContent)");
  assert.deepEqual(violinLeft, violinRight, 'the same string order');
  const vside = await page.evaluate(`(() => { const row = document.querySelector('.fing-fingerboard .fing-fboard-string'), r = (e) => e.getBoundingClientRect();
    return { label: r(row.querySelector('.fing-string-label')).left, track: r(row.querySelector('.fing-fboard-track')).right }; })()`);
  assert.ok(vside.label >= vside.track, 'flipped left to right: the string name sits right of the fingerboard: ' + JSON.stringify(vside));

  // A harmonica has none of these controls at all.
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'harp'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("!!document.getElementById('fingCapo')"), false);
  assert.equal(await page.evaluate("!!document.getElementById('fingTuning')"), false);
  assert.equal(await page.evaluate("!!document.getElementById('fingLeftHanded')"), false);
});

test('fingerings panel: capo, tuning and left-handed are remembered per instrument across a reload', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());

  await page.evaluate("window.__coach.openPanel('fingerings')");
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'gtr'; sel.dispatchEvent(new Event('change'));
  })()`);
  await page.evaluate(`(function () {
    const capo = document.getElementById('fingCapo');
    capo.value = '3'; capo.dispatchEvent(new Event('change'));
  })()`);
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingTuning');
    sel.value = 'drop-d'; sel.dispatchEvent(new Event('change'));
  })()`);
  await page.evaluate("document.getElementById('fingLeftHanded').click()");

  // A different instrument keeps its own, unrelated remembered values --
  // switching to it and back to guitar must not bleed one into the other.
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'violin'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("document.getElementById('fingLeftHanded').checked"), false);

  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'gtr'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("document.getElementById('fingCapo').value"), '3');
  assert.equal(await page.evaluate("document.getElementById('fingTuning').value"), 'drop-d');
  assert.equal(await page.evaluate("document.getElementById('fingLeftHanded').checked"), true);

  // save() debounces panel-store writes at 1200ms (src/app.js); outlast it
  // before reloading, the same margin w-fixes-bar2-persist.test.mjs uses.
  await new Promise((r) => setTimeout(r, 1600));
  await page.reload();

  await page.evaluate("window.__coach.openPanel('fingerings')");
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'gtr'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("document.getElementById('fingCapo').value"), '3', 'capo should survive a reload');
  assert.equal(await page.evaluate("document.getElementById('fingTuning').value"), 'drop-d', 'tuning should survive a reload');
  assert.equal(await page.evaluate("document.getElementById('fingLeftHanded').checked"), true, 'left-handed should survive a reload');

  // Violin, never touched above, still has no remembered left-handed choice.
  await page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = 'violin'; sel.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await page.evaluate("document.getElementById('fingLeftHanded').checked"), false, 'an untouched instrument should not inherit another one’s remembered value');
});

test('fingerings panel: a capo typed past the 11th fret is kept as 11, not silently forgotten', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());

  await page.evaluate("window.__coach.openPanel('fingerings')");
  const pick = id => page.evaluate(`(function () {
    const sel = document.getElementById('fingInstrument');
    sel.value = '${id}'; sel.dispatchEvent(new Event('change'));
  })()`);
  await pick('gtr');
  await page.evaluate(`(function () {
    const capo = document.getElementById('fingCapo');
    capo.value = '15'; capo.dispatchEvent(new Event('change'));
  })()`);
  await pick('violin');
  await pick('gtr');
  assert.equal(await page.evaluate("document.getElementById('fingCapo').value"), '11');
});

// What the idle canvas says and wears (fillText is recorded so the test reads the real drawing, not the source).
const RECORD_TEXT = "window.__ft = []; const ft = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { window.__ft.push(String(t)); return ft.apply(this, arguments); };";
const SAW = (s) => `window.__ft.includes(${JSON.stringify(s)})`;
const CHOOSE_KBD = "document.querySelector('#picker button[data-mod=\"kbd\"]').click()";

test('the first-run canvas asks for an instrument, then says PRESS START once one is picked', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: RECORD_TEXT });
  t.after(() => page.close());
  await page.waitFor(SAW('PICK AN INSTRUMENT'), 10000);
  assert.equal(await page.evaluate(SAW('PRESS START')), false, 'nothing is picked, so it must not say start');
  await page.evaluate(CHOOSE_KBD);
  await page.evaluate('window.__ft.length = 0');
  await page.waitFor(SAW('PRESS START'), 10000);
  assert.equal(await page.evaluate(SAW('PICK AN INSTRUMENT')), false);
  assert.equal(await page.evaluate("document.querySelector('#picker button[data-mod=\"kbd\"]').getAttribute('aria-pressed')"), 'true');
});

test('on a touch screen the keyboard keeps its letters hidden until a computer key is pressed', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: RECORD_TEXT + "const mm = window.matchMedia.bind(window); window.matchMedia = (q) => /pointer:\\s*coarse/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q);" });
  t.after(() => page.close());
  await page.evaluate(CHOOSE_KBD);
  await page.waitFor(SAW('PRESS START'), 10000);
  await page.evaluate('window.__ft.length = 0');
  await page.waitFor("window.__ft.length > 20", 10000);
  assert.equal(await page.evaluate(SAW('a')), false);
});

// Left-handed puts the nut and the string names on the right. On a phone the diagram is wider than
// the screen, so it must open scrolled to that end (where right-handed opens at its left end): the
// player sees the nut and the low frets first, not a row of empty high frets.
test('fingerings panel on a phone: left-handed opens with the nut and string names in view', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  await page.setViewport({ width: 390, height: 844, mobile: true });
  await page.evaluate("window.__coach.setMod('gtr'); const db = window.__coach.db(); db.panels = db.panels || {}; db.panels.fingerings = { byInstrument: { gtr: { capo: 0, tuning: null, leftHanded: true } } }");
  await page.evaluate("window.__coach.openPanel('fingerings')");
  await page.evaluate("(() => { const s = document.getElementById('fingInstrument'); s.value = 'gtr'; s.dispatchEvent(new Event('change')); })()");
  await page.waitFor("document.querySelector('.fing-fretboard [data-fret=\"0\"]')");
  const seen = await page.evaluate(`(() => { const r = (e) => e.getBoundingClientRect(), row = document.querySelector('.fing-fretboard .fing-string');
    return { wide: document.querySelector('.fing-fretboard').scrollWidth > innerWidth - 32, label: r(row.querySelector('.fing-string-label')).right, f0: r(row.querySelector('[data-fret="0"]')).left, vw: innerWidth }; })()`);
  assert.ok(seen.wide, 'control: the diagram is wider than the phone');
  assert.ok(seen.label <= seen.vw && seen.f0 >= 0, 'the string names and the open-string column are on screen: ' + JSON.stringify(seen));
  assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'the page itself does not scroll sideways');
});
