// The Run sheet (preview and test builds only): the real-use rows a release waits for, one screen,
// one tap from anywhere. It shows the rows for the device it is open on, a Ready check, a button
// that loads the test song, and the text of the results to copy. src/core/run-sheet.js holds the
// rows and the words; build/test-song.mjs makes the test song that is published beside the page.
//
// app.js mounts this under the __PREVIEW__ build flag only, so the bundler drops this file and
// everything only it uses from a release (tests/release/run-sheet-excluded.test.mjs). Its words
// are written here, not in the locale tables, for the same reason.
import { el } from './dom.js';
import { createFocusTrap } from './dialog-focus.js';
import { APP_NAMES } from '../core/app-names.js';
import { DEVICES, rowsFor, guessDevice, describeWhere, kitFacts, chartLine, buildResultsText, sanitizeSheet } from '../core/run-sheet.js';
import { createLibrary, indexedDbStore } from '../song/library.js';
import { createBackingStore, hashBytes } from '../song/backing-store.js';
import { t } from '../core/i18n.js';
import { deviceKey } from '../instruments/how/kit-presets.js';

const SONG_DIR = 'test-song/';

// The bytes of a file beside the page. fetch first; a page opened from a file (the Windows app)
// may be refused that, so it then asks the older way.
function getBytes(url) {
  const viaFetch = () => fetch(url, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
  if (location.protocol !== 'file:') return viaFetch();
  return viaFetch().catch(() => new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('GET', url); x.responseType = 'arraybuffer';
    x.onload = () => (x.response && x.response.byteLength ? resolve(x.response) : reject(new Error('empty')));
    x.onerror = () => reject(new Error('could not be read'));
    x.send();
  }));
}

export function mountRunSheet(deps) {
  // Read each time: the Windows app's preload marks the page only after this script has run.
  const shell = () => document.documentElement.getAttribute('data-shell');
  const meta = document.querySelector('meta[name="band-coach-preview"]');
  const commit = (meta && meta.getAttribute('content')) || 'unknown';
  const KEY = APP_NAMES.keyPrefix + '.runsheet'; // under the preview's own prefix, so its Erase all removes it
  let saved;
  try { saved = sanitizeSheet(localStorage.getItem(KEY)); } catch (e) { saved = sanitizeSheet(null); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* the answers stay on screen */ } };
  const guessed = () => guessDevice({ shell: shell(), userAgent: navigator.userAgent, uaData: navigator.userAgentData || null, maxTouchPoints: navigator.maxTouchPoints || 0 });
  const device = () => saved.device || guessed();
  let uaData = null;
  const where = () => describeWhere({ userAgent: navigator.userAgent, shell: shell(), uaData });
  let mic = 'unknown'; // granted | prompt | denied | unknown
  let song = { state: 'checking', manifest: null, loaded: false, say: '' };
  const listened = new Set(), wired = new WeakSet();

  const library = () => createLibrary(indexedDbStore(indexedDB, APP_NAMES.songsDb));
  const backings = () => createBackingStore(indexedDbStore(indexedDB, APP_NAMES.backingsDb));
  const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };

  // ---- what the build can find out by itself
  if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
    navigator.userAgentData.getHighEntropyValues(['platformVersion', 'model', 'fullVersionList']).then((d) => {
      const full = (d.fullVersionList || []).find((b) => /Chrome$/.test(b.brand));
      uaData = { platform: d.platform, platformVersion: d.platformVersion, model: d.model, brands: d.brands, fullVersion: full && full.version };
      drawText();
    }, () => {});
  }
  function readMic() {
    const done = (s) => { if (s !== mic) { mic = s; drawReady(); } };
    if (deps.micReady()) { done('granted'); return; }
    if (!navigator.permissions || !navigator.permissions.query) { done(mic === 'denied' ? mic : 'prompt'); return; }
    navigator.permissions.query({ name: 'microphone' }).then((p) => done(p.state), () => done(mic === 'denied' ? mic : 'prompt'));
  }
  // The hi-hat pedal's position messages (CC4) are not kept by the kit set-up when the pedal also
  // sends a note, so the sheet listens for them itself: K3 asks whether it sent a note, a position or both.
  function listenForPedal() {
    const access = deps.midiAccess();
    if (!access) return;
    access.then((a) => a.inputs.forEach((input) => {
      const name = deviceKey(input.name);
      if (!name || wired.has(input) || typeof input.addEventListener !== 'function') return;
      wired.add(input); listened.add(name);
      input.addEventListener('midimessage', (ev) => {
        const d = ev.data;
        if (d && d.length >= 3 && (d[0] & 0xf0) === 0xb0 && d[1] === 4 && !saved.cc4Seen[name]) { saved.cc4Seen[name] = true; save(); if (!sheet.hidden) drawRows(); drawText(); }
      });
    }), () => {});
  }
  const kitDevice = () => {
    const ports = deps.midiPorts().map(deviceKey).filter(Boolean), maps = (deps.kit() || {}).midiMaps || {};
    return ports.find((p) => maps[p]) || ports[0] || null;
  };
  const kitLine = () => { const dev = kitDevice(); return kitFacts(deps.kit(), { device: dev, cc4Seen: dev && saved.cc4Seen[dev] ? true : dev && listened.has(dev) ? false : undefined }); };
  const songInfo = () => (song.manifest ? { title: song.manifest.title, credit: song.manifest.credit, check: song.manifest.check } : null);

  // The name Mute a part keeps the test recording under: that track is his, and still the test song.
  const mutedName = (m) => t('songs.mute.fileName', { name: m.credit });
  async function findSong() {
    try {
      const m = JSON.parse(new TextDecoder().decode(await getBytes(SONG_DIR + 'song.json')));
      if (!m || !m.song || !m.audio || !m.alignment || !m.credit) throw new Error('not a test song');
      const kept = await backings().get(m.song.id), has = await library().get(m.song.id);
      song = { state: 'found', manifest: m, loaded: !!(has && kept && (kept.hash === m.audio.fnv || kept.name === mutedName(m))), say: '' };
    } catch (e) {
      song = { state: 'none', manifest: null, loaded: false, say: '' };
    }
    drawReady(); drawText();
  }
  const recording = async () => {
    const m = song.manifest, bytes = await getBytes(SONG_DIR + m.audio.file);
    if (bytes.byteLength !== m.audio.bytes || hashBytes(bytes) !== m.audio.fnv) throw new Error('The recording did not arrive whole.');
    return bytes;
  };
  const recordingName = () => song.manifest.credit + '.wav';
  async function loadSong() {
    const m = song.manifest;
    song.say = 'Loading…'; drawReady();
    try {
      const bytes = await recording(), lib = library(), store = backings(), now = Date.now();
      if (await lib.get(m.song.id)) await lib.update(m.song.id, m.song, { now }); else await lib.add(m.song, { now });
      await store.put(m.song.id, { bytes, name: recordingName(), type: m.audio.type, durationSec: m.audio.durationSec });
      await store.setAlignment(m.song.id, m.alignment);
      song.loaded = true; song.say = '';
      deps.songsChanged();
    } catch (e) {
      song.say = 'Could not load it: ' + ((e && e.message) || 'unknown reason') + ' Try again.';
    }
    drawReady(); drawText();
  }

  // ---- the screen
  const opener = el('button', { type: 'button', id: 'runSheetBtn', class: 'rs-open', text: 'Run sheet', onclick: () => (sheet.hidden ? open() : close()) });
  const ready = el('ul', { id: 'runSheetReady', class: 'rs-ready' });
  const rowsHost = el('div', { id: 'runSheetRows' });
  const text = el('pre', { id: 'runSheetText', class: 'rs-text', tabindex: '0', 'aria-label': 'The results that will be copied' });
  const say = el('p', { id: 'runSheetSay', role: 'status' });
  const deviceBar = el('div', { class: 'rs-devices', role: 'group', 'aria-label': 'Which device this is' });
  const shareBtn = el('button', { type: 'button', id: 'runSheetShare', text: 'Share results', onclick: () => { navigator.share({ title: 'Band Coach real-use results', text: text.textContent }).then(() => { say.textContent = 'Shared.'; }, () => {}); } });
  shareBtn.hidden = typeof navigator.share !== 'function';
  const copyBtn = el('button', { type: 'button', id: 'runSheetCopy', class: 'primary', text: 'Copy results', onclick: async () => {
    const ok = await new Promise((r) => r(navigator.clipboard.writeText(text.textContent))).then(() => true, () => false);
    if (!ok) { const sel = getSelection(), range = document.createRange(); range.selectNodeContents(text); sel.removeAllRanges(); sel.addRange(range); }
    say.textContent = ok ? 'Copied. Paste it to whoever keeps the record.' : 'Could not copy. The text above is selected: copy it by hand.';
  } });
  const sheet = el('section', { id: 'runSheet', class: 'rs-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'runSheetTitle', hidden: '' }, [
    el('div', { class: 'rs-head' }, [el('h2', { id: 'runSheetTitle', tabindex: '-1', text: 'Run sheet' }), el('button', { type: 'button', id: 'runSheetClose', text: 'Close', onclick: () => close() })]),
    deviceBar,
    el('h3', { text: 'Ready check' }), ready,
    rowsHost,
    el('h3', { text: 'Results' }),
    el('p', { class: 'small', text: 'Copy results copies exactly this:' }),
    text,
    el('div', { class: 'rs-actions' }, [copyBtn, shareBtn]),
    say,
  ]);
  const trap = createFocusTrap({ container: sheet, onEscape: () => close() });
  // Keys pressed in the sheet stay in it: behind it a letter can be a drum or a piano key.
  sheet.addEventListener('keydown', (ev) => ev.stopPropagation());

  function drawDevices() {
    deviceBar.replaceChildren(...DEVICES.map((d) => el('button', { type: 'button', id: 'runSheetDevice-' + d.id, text: d.label, 'aria-pressed': String(d.id === device()), onclick: () => { saved.device = d.id; save(); drawAll(); } })));
  }

  // Each line: ok (green tick), do (what to do, maybe a button), or note (a reminder).
  function readyLines() {
    const dev = device(), lines = [{ id: 'build', kind: 'ok', text: (shell() === 'store' ? 'Windows app test build' : 'Preview') + ' of main at ' + commit + '. Not a release.' }];
    if (dev !== 'phone') {
      const ports = deps.midiPorts(), name = kitDevice(), learned = !!(name && ((deps.kit() || {}).midiMaps || {})[name]);
      if (!navigator.requestMIDIAccess) lines.push({ id: 'midi', kind: 'do', text: 'This browser has no MIDI. Use Chrome.' });
      else if (!deps.midiAccess()) lines.push({ id: 'midi', kind: 'do', text: 'MIDI is not connected.', button: ['runSheetMidi', 'Connect MIDI', () => { deps.connectMidi(); setTimeout(tick, 300); }] });
      else if (!ports.length) lines.push({ id: 'midi', kind: 'do', text: 'No MIDI device found. Plug the kit in by USB and turn it on.' });
      else if (learned) lines.push({ id: 'midi', kind: 'ok', text: 'MIDI: ' + name + ', pads learned.' });
      else lines.push({ id: 'midi', kind: 'do', text: 'MIDI: ' + (name || ports[0]) + '. Pads not learned yet.', button: ['runSheetLearn', 'Hit each pad', () => { close(); deps.openKitSetup(); const b = document.getElementById('kitLearn'); if (b) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); } }] });
    }
    if (mic === 'granted') lines.push({ id: 'mic', kind: 'ok', text: 'Microphone allowed.' });
    else if (mic === 'denied') lines.push({ id: 'mic', kind: 'do', text: 'Microphone blocked. Allow it in the browser\'s site settings, then reload.' });
    else lines.push({ id: 'mic', kind: 'do', text: 'Microphone not allowed yet.', button: ['runSheetMic', 'Allow microphone', () => { deps.openMic().then(() => { mic = 'granted'; drawReady(); }, () => { mic = 'denied'; drawReady(); }); }] });
    if (dev === 'pc') lines.push({ id: 'phones', kind: 'note', text: 'Wear headphones for K3.' });
    if (dev === 'phone') lines.push({ id: 'phones', kind: 'note', text: 'Wear headphones for G2. Take them off for its last step.' });
    if (dev !== 'phone') {
      const m = song.manifest;
      if (song.state === 'checking') lines.push({ id: 'song', kind: 'note', text: 'Looking for the test song…' });
      else if (song.state === 'none') lines.push({ id: 'song', kind: 'do', text: 'This build has no test song. Say so to whoever keeps the record.' });
      else if (!song.loaded) lines.push({ id: 'song', kind: 'do', text: 'Test song not loaded (' + m.credit + ').' + (song.say ? ' ' + song.say : ''), button: song.say === 'Loading…' ? null : ['runSheetLoadSong', 'Load test song', loadSong] });
      else {
        const good = !!(m.check && m.check.ok);
        lines.push({ id: 'song', kind: good ? 'ok' : 'do', text: 'Test song loaded. In Songs: "' + m.song.title + '". ' + chartLine(m.check).replace('Chart against', 'Chart checked against') + (good ? '' : ' Judge the marks by ear and say so in your notes.') + (m.source && m.source.standIn ? ' Stand-in sound, not the real song.' : ''), button: ['runSheetOpenSong', 'Open test song', () => { close(); deps.openDrumSong(m.song.id); }] });
      }
    }
    return lines;
  }
  let drawnReady = '';
  function drawReady() {
    const lines = readyLines(), sig = JSON.stringify(lines.map((l) => [l.id, l.kind, l.text, l.button && l.button[0]]));
    if (sig === drawnReady) return;
    drawnReady = sig;
    const MARK = { ok: '✓', do: '!', note: '•' }, WORD = { ok: 'Ready: ', do: 'To do: ', note: '' };
    ready.replaceChildren(...lines.map((l) => el('li', { id: 'runSheetReady-' + l.id, class: 'rs-' + l.kind, 'data-state': l.kind }, [
      el('span', { class: 'rs-mark', 'aria-hidden': 'true', text: MARK[l.kind] }),
      el('span', {}, [el('span', { class: 'visually-hidden', text: WORD[l.kind] }), document.createTextNode(l.text)]),
      l.button ? el('button', { type: 'button', class: 'small', id: l.button[0], text: l.button[1], onclick: l.button[2] }) : null,
    ])));
  }

  function drawRows() {
    const focused = document.activeElement && document.activeElement.id;
    rowsHost.replaceChildren(...rowsFor(device()).map((r, i) => {
      const a = saved.answers[r.key], id = 'runSheetRow-' + r.key.replace(':', '-');
      const kids = [
        el('h3', { text: (i + 1) + '. ' + r.name }),
        r.half ? el('p', { class: 'rs-half', text: 'One row, two halves. This is the ' + r.half + '; ' + r.other + '.' }) : null,
        el('p', { text: r.step }),
      ];
      if (!r.auto) {
        const set = (result) => {
          const cur = saved.answers[r.key];
          const off = !!cur && cur.result === result;
          saved.answers[r.key] = { result: off ? '' : result, note: note.value, at: off ? '' : today() };
          save(); drawRows(); drawText();
        };
        const note = el('input', { type: 'text', id: id + '-note', maxlength: '200', placeholder: 'One line on what you saw', 'aria-label': 'Note for ' + r.name + (r.half ? ', ' + r.half : ''), value: a ? a.note : '' });
        note.addEventListener('input', () => { const cur = saved.answers[r.key] || (saved.answers[r.key] = { result: '', note: '', at: '' }); cur.note = note.value; save(); drawText(); });
        kids.push(
          el('p', {}, [el('strong', { text: 'Pass when: ' }), document.createTextNode(r.pass)]),
          r.kit ? el('p', { class: 'small', id: id + '-facts', text: 'Copied with this row. ' + kitLine() }) : null,
          el('div', { class: 'rs-answer' }, [
            el('button', { type: 'button', id: id + '-pass', class: 'rs-pass', text: 'Pass', 'aria-pressed': String(!!a && a.result === 'pass'), onclick: () => set('pass') }),
            el('button', { type: 'button', id: id + '-fail', class: 'rs-fail', text: 'Fail', 'aria-pressed': String(!!a && a.result === 'fail'), onclick: () => set('fail') }),
            note,
          ]),
        );
      }
      return el('section', { class: 'rs-row', id, 'data-row': r.key, 'data-result': a ? a.result : '' }, kids);
    }));
    if (focused && document.getElementById(focused)) document.getElementById(focused).focus({ preventScroll: true });
  }
  function drawText() {
    text.textContent = buildResultsText({ commit, device: device(), windowsApp: shell() === 'store', where: where(), today: today(), answers: saved.answers, kit: kitLine(), song: songInfo() });
  }
  function drawAll() { drawDevices(); drawnReady = ''; drawReady(); drawRows(); drawText(); }
  // What can change behind the sheet's back: a kit plugged in, pads learned, the microphone allowed.
  let lastKit = '';
  function tick() {
    listenForPedal();
    if (sheet.hidden) return;
    readMic(); drawReady();
    const k = kitLine();
    if (k !== lastKit) { lastKit = k; const f = document.getElementById('runSheetRow-K3-facts'); if (f) f.textContent = 'Copied with this row. ' + k; drawText(); }
  }
  function open() {
    sheet.hidden = false; document.body.classList.add('rs-is-open');
    say.textContent = '';
    drawAll(); tick();
    if (song.state !== 'found' || !song.loaded) findSong();
    trap.activate(opener);
    document.getElementById('runSheetTitle').focus({ preventScroll: true });
    sheet.scrollTop = 0;
  }
  function close() {
    if (sheet.hidden) return;
    sheet.hidden = true; document.body.classList.remove('rs-is-open');
    trap.deactivate();
  }
  document.body.appendChild(opener);
  document.body.appendChild(sheet);
  setInterval(tick, 2000);

  // Windows app, "Recording to mute": one button in place of finding the file on disk.
  const offerRecording = () => {
    const leave = document.getElementById('songsMuteLeave');
    if (!leave || !song.manifest || document.getElementById('runSheetUseRecording')) return;
    const box = leave.closest('.panel-songs-mute') || (leave.parentNode && leave.parentNode.parentNode), input = box && box.querySelector('input[type="file"]');
    if (!input) return;
    const status = el('span', { role: 'status', class: 'small' });
    const use = el('button', { type: 'button', class: 'small', id: 'runSheetUseRecording', text: 'Use the test recording', onclick: async () => {
      try {
        const dt = new DataTransfer();
        dt.items.add(new File([await recording()], recordingName(), { type: song.manifest.audio.type }));
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        status.textContent = ' Picked: ' + song.manifest.credit + '.';
      } catch (e) { status.textContent = ' The test recording could not be read.'; }
    } });
    input.after(use, status);
  };
  new MutationObserver(offerRecording).observe(document.body, { childList: true, subtree: true });
  findSong();
}
