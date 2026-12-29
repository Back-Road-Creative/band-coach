// C1 (28 Dec 2026): everything written on Practice's display (#cv) is readable on a phone. The
// canvas is drawn at twice its CSS size there, so a size in canvas pixels is half as big on screen:
// keyboard hand labels came out 6 CSS px, harmonica hole notes 5 to 6, voice note names 7 to 8.
// This walks every entry of the instrument picker at 390x844, not started, running, and with a
// heard note and the answer shown, and holds every piece of drawn text to three rules:
//   1. at least 11 CSS px tall (font size, after any canvas scale),
//   2. inside the canvas,
//   3. not on top of another piece of text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';
import { SPY, frame } from '../helpers/canvas-text-spy.mjs';

const PHONE = { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 };
const FLOOR = 11;

// Exceptions, each with its reason. Nothing else may be under the floor, outside or overlapping.
//  - The beat number that counts a drum bar: on a phone there is no margin beside the staff, so it
//    is drawn large and faint BEHIND the staff on purpose (drawKit). It is far over the floor; it
//    is only left out of the overlap rule.
const behind = (e) => e.alpha < 0.5 && /^[1-9]$/.test(e.s);
//  - The two digits of the time signature on the drum bar's staff are notation, sized to the
//    staff like a notehead (about one staff space each). The staff is 45 CSS px tall on a phone,
//    the bar is always 4/4 and nothing is read from them.
const timeSig = (e, mod) => mod === 'drum-kit' && e.s === '4' && e.alpha === 1;

function check(d, mod, state) {
  const where = `${mod}, ${state}`, bad = [];
  const texts = d.t.map((e) => ({ ...e, css: e.px / d.k }));
  for (const e of texts) {
    if (e.css < FLOOR - 0.01 && !timeSig(e, mod)) bad.push(`"${e.s}" is ${e.css.toFixed(1)} CSS px`);
    if (e.x0 < -1 || e.x1 > d.W + 1 || e.y0 < -1 || e.y1 > d.H + 1) bad.push(`"${e.s}" leaves the canvas: x ${e.x0.toFixed(0)}..${e.x1.toFixed(0)} of ${d.W}, y ${e.y0.toFixed(0)}..${e.y1.toFixed(0)} of ${d.H}`);
  }
  const solid = texts.filter((e) => !behind(e));
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const a = solid[i], b = solid[j], ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (ox > 1 && oy > 1) bad.push(`"${a.s}" and "${b.s}" overlap by ${ox.toFixed(0)}x${oy.toFixed(0)}`);
  }
  return bad.map((b) => `${where}: ${b}`);
}

test('phone: every text on the Practice display is at least 11 CSS px, inside the canvas and clear of other text, for every instrument and tool', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: SPY });
  t.after(() => page.close());
  await page.setViewport(PHONE);
  const mods = JSON.parse(await page.evaluate(`JSON.stringify(Array.from(document.querySelectorAll('#picker button[data-mod]')).map((b) => b.dataset.mod))`));
  assert.equal(mods.length, 32, 'every instrument and tool in the picker: ' + mods.join(' '));
  const bad = [], seen = {};
  for (const mod of mods) {
    await page.evaluate(`document.querySelector('#picker button[data-mod="${mod}"]').click()`);
    const idle = await frame(page);
    bad.push(...check(idle, mod, 'not started'));
    const tool = mod === 'tuner' || mod === 'capture';
    if (tool) {
      // a tool has no session: its running state is the microphone connected (and Capture listening)
      await page.evaluate(`(() => { const b = document.getElementById(${JSON.stringify(mod === 'capture' ? 'capGo' : 'ioBtn')}); if (b) b.click(); })()`);
      await page.waitFor(mod === 'capture' ? 'window.__coach.micOpen() && window.__coach.cap().on' : 'window.__coach.micOpen()', 8000);
    } else {
      await page.evaluate('window.__coach.startWithoutMic()');
      await page.waitFor('!!window.__coach.task()', 8000);
    }
    const run = await frame(page);
    bad.push(...check(run, mod, 'running'));
    let shown = run;
    if (!tool) {
      // a note the microphone hears (a semitone off the one asked for) and the answer shown
      await page.evaluate(`(() => { const e = window.__coach.cur(); if (!e) return; e.reveal = true; const m = (e.info && typeof e.info.midi === 'number' ? e.info.midi : 60) + 1, fr = { freq: 440 * Math.pow(2, (m - 69) / 12), midi: m, clarity: 0.95, rms: 0.2, t: 0 }; try { window.__coach.pitchFrame(fr, 0.02); } catch (err) {} })()`);
      shown = await frame(page);
      bad.push(...check(shown, mod, 'heard, answer shown'));
      await page.evaluate("document.getElementById('endBtn').click()");
      await page.waitFor('!window.__coach.task()', 8000);
    }
    seen[mod] = [idle, run, shown].map((d) => d.t.length);
  }
  // the walk really saw text: every screen draws at least its corner word or its labels
  for (const mod of mods) assert.ok(seen[mod][0] + seen[mod][1] > 0, `${mod} drew text: ${seen[mod]}`);
  assert.deepEqual(bad, [], bad.length + ' problems:\n' + bad.join('\n'));
  assert.deepEqual(page.exceptions, []);
});

// Show: Staff puts a staff in the top band and the instrument under it, so the display is taller then
// (styles.css .staffed): at the old height the voice ladder's names ran into each other.
// Exception: the digits written on the staff itself (time signature, tab fret number) are notation in
// staff units; they are held to the canvas but not to the overlap rule.
test('phone, Show: note names and staff: the instrument under the staff keeps readable, separate words', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: SPY });
  t.after(() => page.close());
  await page.setViewport(PHONE);
  const bad = [];
  for (const mod of ['kbd', 'gtr', 'bass', 'uke', 'voice', 'mallet-percussion']) {
    await page.evaluate(`document.querySelector('#picker button[data-mod="${mod}"]').click()`);
    await page.evaluate("window.__coach.setNotate('both')");
    await page.evaluate('window.__coach.startWithoutMic()');
    await page.waitFor('!!window.__coach.task()', 8000);
    await page.evaluate('window.__coach.cur().reveal = true');
    const d = await frame(page);
    assert.equal(await page.evaluate('!!window.__coach.lastStaff()'), true, mod + ' draws its staff');
    const onStaff = (e) => /^\d+$/.test(e.s) && e.y1 < d.H * 0.42;
    if (mod !== 'kbd') for (const e of d.t.filter((x) => onStaff(x) && x.s === '0')) if (e.px / d.k < FLOOR - 0.01) bad.push(`${mod}: tab number is ${(e.px / d.k).toFixed(1)} CSS px`);
    bad.push(...check({ ...d, t: d.t.filter((e) => !onStaff(e) && !(mod === 'kbd' && e.s === '4')) }, mod, 'staff'));
    await page.evaluate("document.getElementById('endBtn').click()");
    await page.waitFor('!window.__coach.task()', 8000);
  }
  assert.deepEqual(bad, [], bad.join('\n'));
  assert.deepEqual(page.exceptions, []);
});

// The browser's own text size (24 px here, half as big again): the floor grows with it, and a fretboard's
// string names shrink to the room beside the nut instead of running off the display.
test('phone, large browser text: display text grows, and string names stay inside', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: SPY });
  t.after(() => page.close());
  await page.cdp.send('Page.setFontSizes', { fontSizes: { standard: 24 } });
  await page.setViewport(PHONE);
  await page.reload();
  for (const mod of ['kbd', 'gtr', 'banjo-5-string', 'uke', 'violin', 'voice', 'harp', 'drum-kit']) {
    await page.evaluate(`document.querySelector('#picker button[data-mod="${mod}"]').click()`);
    const d = await frame(page);
    assert.deepEqual(check(d, mod, 'large text'), []);
    const biggest = Math.max(...d.t.map((e) => e.px / d.k));
    assert.ok(biggest >= FLOOR * 1.5, `${mod}: text follows the browser size: ${biggest.toFixed(1)}`);
  }
});
