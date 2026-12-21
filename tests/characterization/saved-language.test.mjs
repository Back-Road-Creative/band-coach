// English is the only language. Spanish was removed (half-done, unreviewed, and every
// change had to add it), and with it the Settings > Language picker. A profile an older
// version saved with Español picked (prefs.locale 'es') still loads, in English, and
// the next save stores English.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HTML_PATH } from '../helpers/html-path.mjs';
import { launchPage } from '../helpers/browser.mjs';

const navText = route => `document.querySelector('#mainNav button[data-route="${route}"]').textContent.trim()`;
const stored = "(() => { try { return JSON.parse(localStorage.getItem('bandcoach.v1')).prefs.locale; } catch (e) { return null; } })()";

test('a fresh page is English and Settings has no language picker', async (t) => {
  const page = await launchPage(HTML_PATH);
  t.after(() => page.close());
  assert.equal(await page.evaluate('document.documentElement.lang'), 'en');
  await page.evaluate("document.querySelector('#mainNav button[data-route=\"settings\"]').click()");
  assert.equal(await page.evaluate("document.getElementById('optLocale')"), null);
  assert.equal(await page.evaluate("document.querySelector('#settingsView select option[value=\"es\"]')"), null);
});

test('a profile saved with Spanish picked loads in English and is saved as English', async (t) => {
  const initScript = "if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('bandcoach.v1', JSON.stringify({ v: 1, mods: { gtr: { level: 4 } }, prefs: { locale: 'es', mod: 'gtr', theme: 'dark' } })); }";
  const page = await launchPage(HTML_PATH, { initScript });
  t.after(() => page.close());
  assert.equal(await page.evaluate('document.documentElement.lang'), 'en');
  assert.equal(await page.evaluate(navText('practice')), 'Practice');
  assert.equal(await page.evaluate(navText('songs')), 'Songs');
  assert.match(await page.evaluate("document.getElementById('levelNum').textContent"), /^Level \d+$/);
  assert.equal(await page.evaluate('window.__coach.db().prefs.locale'), 'en');
  assert.equal(await page.evaluate('window.__coach.db().prefs.theme'), 'dark', 'the rest of the profile is kept');
  await page.evaluate("document.querySelector('#mainNav button[data-route=\"settings\"]').click()");
  await page.evaluate("(() => { const s = document.getElementById('optTheme'); s.value = 'light'; s.dispatchEvent(new Event('change')); })()");
  await page.waitFor(`${stored} === 'en'`, 10000);
});

test('an unknown saved language falls back to English', async (t) => {
  const page = await launchPage(HTML_PATH, { initScript: "localStorage.setItem('bandcoach.v1', JSON.stringify({ prefs: { locale: 'xx' } }));" });
  t.after(() => page.close());
  assert.equal(await page.evaluate('document.documentElement.lang'), 'en');
  assert.equal(await page.evaluate(navText('practice')), 'Practice');
});
