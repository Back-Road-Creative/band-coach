// The Run sheet's rows and words (preview and test builds only; src/ui/run-sheet.js draws it).
// Pure: no DOM, no clock, no storage. Nothing here reaches the released file: app.js mounts the
// screen only under the __PREVIEW__ build flag, so the bundler drops this module from a release
// (tests/release/run-sheet-excluded.test.mjs).
//
// The row names are the ones docs/required-real-use-rows.json lists, spelled the same, because
// the copied results are written into the acceptance record under those names
// (tests/unit/run-sheet.test.mjs compares the two).

const P3 = 'P3 Wait for me never held on a note you had played';
const P3_PASS = 'It never holds on a note you played. Skip this one or the space bar always moves on.';

export const DEVICES = [
  { id: 'pc', label: 'PC Chrome' },
  { id: 'phone', label: 'Phone' },
  { id: 'windows', label: 'Windows app' },
];

// Built by a call marked pure, so a bundle that never shows the sheet (a release) drops the rows.
export const ROWS = /* @__PURE__ */ (() => [
  { key: 'W8', device: 'pc', name: 'W8 backing track in real Chrome',
    step: 'In Songs open the test song. Press Set timing, play a lesson step, then the slow step.',
    pass: 'The recording starts on the count-in\'s downbeat and stays with the clicks to the end, at both speeds.' },
  { key: 'K3', device: 'pc', name: 'K3 real kit along a backing track', kit: true,
    step: 'Headphones on. In Set up input choose Electronic kit and the "4 drums, 3 cymbals (electronic)" layout, then run Hit each pad. Play three steps of the test song with the track. Play one bar late on purpose.',
    pass: 'Hits in time are marked in time. The late bar is marked late.' },
  { key: 'P1', device: 'pc', name: 'P1 drums: which pad next, within five seconds',
    step: 'A timed step of the test song. Press Your turn and look at the picture only.',
    pass: 'You can tell which pad is next within five seconds, every time you look.' },
  { key: 'P3:drums', device: 'pc', name: P3, half: 'drums half', other: 'the guitar half is run on the phone',
    step: 'Tick Wait for me on a timed step of the test song. Play it with some hits right and some wrong.',
    pass: P3_PASS },
  { key: 'G2', device: 'phone', name: 'G2 real guitar strum-along',
    step: 'Guitar. Songs, open "Red River Valley (chords)". Headphones on, play the chords on the beat. Then headphones off and press Check the microphone.',
    pass: 'On headphones, chords on the beat pass. On the speaker, the check refuses.' },
  { key: 'P2', device: 'phone', name: 'P2 guitar: which string and fret next, within five seconds',
    step: 'Songs, open "Hot Cross Buns", a timed step. Press Your turn and look at the screen only.',
    pass: 'You can tell which string and fret is next, and which strings stay open, within five seconds, every time.' },
  { key: 'P3:guitar', device: 'phone', name: P3, half: 'guitar half', other: 'the drums half is run on the PC',
    step: 'Tick Wait for me on a timed step of "Hot Cross Buns". Play it into the microphone with some notes right and some wrong.',
    pass: P3_PASS },
  { key: 'muted', device: 'windows', name: 'Hand check: muted part',
    step: 'In Songs open the test song and press Backing track. Under Recording to mute press Use the test recording, leave Drums ticked, press Mute and keep as backing track. Play the first step. Then press Draft a drum chart from the drums.',
    pass: 'Drums gone or faint, the rest sounds like the song, the lesson stays in time. The draft\'s kicks and snares land on the right beats.' },
  { key: 'slow', device: 'windows', name: 'Hand check: backing track and strum-along',
    step: 'Play the slow step with the muted track.',
    pass: 'The slow step sounds clean (no warble that hides the beat) and the level never jumps.' },
  { key: 'S1', device: 'windows', name: 'S1: packaged app separates a real song on a Windows machine', auto: true,
    step: 'Run for you on GitHub\'s Windows machine. Nothing to do here.', pass: '' },
])();

export const rowsFor = (device) => ROWS.filter((r) => r.device === (DEVICES.some((d) => d.id === device) ? device : 'pc'));

// Windows app shell, else a phone (a phone-sized browser that says it is one), else the PC.
export function guessDevice({ shell, userAgent = '', uaData = null, maxTouchPoints = 0 } = {}) {
  if (shell === 'store') return 'windows';
  const mobile = uaData && typeof uaData.mobile === 'boolean' ? uaData.mobile : /Android|iPhone|iPod|Mobile/.test(userAgent);
  return mobile && maxTouchPoints > 0 ? 'phone' : 'pc';
}

// "Chrome 131 on Windows 11", "Safari 17.5 on iPhone, iOS 17.5", "Windows app (Chromium 130) on Windows".
// uaData: navigator.userAgentData's high-entropy answer where the browser has one
// ({ platform, platformVersion, model, brands, fullVersion }); the user-agent string otherwise.
export function describeWhere({ userAgent = '', uaData = null, shell } = {}) {
  const ua = String(userAgent), d = uaData || {};
  const m = (re) => { const x = re.exec(ua); return x ? x[1] : ''; };
  let browser = '';
  if (shell === 'store') { const v = m(/Chrome\/([\d.]+)/); browser = 'Windows app' + (v ? ' (Chromium ' + v + ')' : ''); }
  else if (/Edg\//.test(ua)) browser = 'Edge ' + m(/Edg\/([\d.]+)/).split('.')[0];
  else if (/Firefox\//.test(ua)) browser = 'Firefox ' + m(/Firefox\/([\d.]+)/);
  else if (/Chrome\//.test(ua)) {
    const brand = (Array.isArray(d.brands) ? d.brands : []).find((b) => b && /Chrome$/.test(b.brand));
    browser = 'Chrome ' + (d.fullVersion || (brand && brand.version) || m(/Chrome\/(\d+)/));
  } else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = 'Safari ' + m(/Version\/([\d.]+)/);
  let os = '';
  const pv = String(d.platformVersion || ''), major = parseInt(pv, 10);
  if (/Windows/.test(ua) || d.platform === 'Windows') os = 'Windows' + (pv ? (major >= 13 ? ' 11' : ' 10') : '');
  else if (/Android/.test(ua) || d.platform === 'Android') os = 'Android ' + (pv ? String(major) : m(/Android (\d+)/)) + (d.model ? ', ' + d.model : '');
  else if (/iPhone|iPad|iPod/.test(ua)) os = m(/(iPhone|iPad|iPod)/) + ', iOS ' + m(/OS (\d+(?:_\d+)?)/).replace('_', '.');
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Linux|X11/.test(ua)) os = 'Linux';
  if (!browser.trim() && !os) return 'a browser that did not name itself';
  return (browser.trim() || 'An unnamed browser') + (os ? ' on ' + os.trim() : '');
}

const PIECE_NAMES = { kick: 'Kick', snare: 'Snare', 'hihat-closed': 'Hi-hat closed', 'hihat-open': 'Hi-hat open', 'hihat-pedal': 'Hi-hat pedal', 'tom-high': 'High tom', 'tom-mid': 'Mid tom', 'tom-floor': 'Floor tom', crash: 'Crash', ride: 'Ride' };
const HAT_PARTNER = { 'hihat-closed': 'hihat-open', 'hihat-open': 'hihat-closed' };

// K3's extra facts, read from the saved kit set-up (prefs.kit: midiMaps, hatShared, cc4Only) so
// nobody types them. `device`: the connected MIDI device's name, or null (one saved kit is then
// the kit). `cc4Seen`: true/false when this sitting listened for the pedal's position messages,
// undefined when it did not.
export function kitFacts(kit, { device = null, cc4Seen } = {}) {
  const k = kit && typeof kit === 'object' ? kit : {};
  const maps = k.midiMaps && typeof k.midiMaps === 'object' ? k.midiMaps : {};
  const ccOnly = k.cc4Only && typeof k.cc4Only === 'object' ? k.cc4Only : {};
  const saved = [...new Set([...Object.keys(maps), ...Object.keys(ccOnly)])];
  const dev = device || (saved.length === 1 ? saved[0] : null);
  const head = 'Kit: ' + (dev || 'none connected') + '. Saved pads: ';
  const map = dev && maps[dev] && typeof maps[dev] === 'object' ? maps[dev] : null;
  if (!map && !(dev && ccOnly[dev])) return head + 'none (Hit each pad has not been run).';
  const shared = k.hatShared && typeof k.hatShared === 'object' ? k.hatShared[dev] : undefined;
  const pads = [];
  let pedal = null;
  for (const id of Object.keys(PIECE_NAMES)) {
    const note = Object.keys(map || {}).find((n) => map[n] === id);
    if (id === 'hihat-pedal') { pedal = note === undefined ? null : note; continue; }
    if (note !== undefined) pads.push(PIECE_NAMES[id] + ' ' + note);
    else if (HAT_PARTNER[id] && shared !== undefined && map && map[shared] === HAT_PARTNER[id]) pads.push(PIECE_NAMES[id] + ' ' + shared + ' (shared)');
  }
  let sent;
  if (pedal !== null) sent = 'a note (' + pedal + ')' + (cc4Seen === true ? ' and a position (CC4)' : cc4Seen === false ? '; no position (CC4) seen in this sitting' : '');
  else if (ccOnly[dev] === true) sent = 'a position (CC4) only';
  else sent = 'nothing saved';
  return head + (pads.length ? pads.join(', ') : 'none') + '. Hi-hat pedal sent: ' + sent + '.';
}

// The test song in the copied results: its name, the credit its licence asks for, and how well
// its drum chart was measured to sit on the recording (build/test-song.mjs writes `check`).
export function chartLine(check) {
  const c = check, ms = (x) => Math.round(x) + ' ms';
  if (!c || !Number.isFinite(c.kickMs) || !Number.isFinite(c.snareMs)) return 'Chart timing was not measured.';
  return (c.ok ? 'Chart against the drum stems: ' : 'Chart timing is rough: ') + 'kick ' + ms(c.kickMs) + ', snare ' + ms(c.snareMs) + ' off on average.';
}
export function songLine(song) {
  return song && song.title ? '"' + song.title + '", from ' + song.credit + '. ' + chartLine(song.check) : '';
}

const oneLine = (s) => String(s || '').replace(/\s*\|\s*/g, ' / ').replace(/\s+/g, ' ').trim();

// The text Copy results copies: enough for someone else to write the acceptance-record rows.
// `windowsApp`: the copy is the Windows app (its shell says so), whatever device list is showing.
export function buildResultsText({ commit, device, windowsApp = false, where, today, answers = {}, kit = '', song = null }) {
  const mine = rowsFor(device), order = [...mine, ...ROWS.filter((r) => !mine.includes(r))].filter((r) => !r.auto);
  const done = (r) => !!(answers[r.key] && answers[r.key].result);
  const answered = order.filter(done);
  const lines = [
    'Band Coach real-use results',
    'Copy tested: ' + (windowsApp ? 'Windows app test build' : 'preview') + ' of main at ' + commit,
    'Where: ' + where,
    'Copied: ' + today,
    '',
  ];
  if (!answered.length) lines.push('Nothing answered yet.');
  for (const r of answered) {
    const a = answers[r.key], verdict = (a.result === 'pass' ? 'Pass' : 'Fail') + (r.half ? ' (' + r.half + ' only; ' + r.other + ')' : '');
    lines.push([r.name, verdict, oneLine(a.note) || 'no note', a.at || today].join(' | '));
    if (r.kit && kit) lines.push('  ' + kit);
  }
  const tail = [];
  if (song && device !== 'phone') tail.push('Test song: ' + songLine(song));
  const open = mine.filter((r) => !r.auto && !done(r));
  if (answered.length && open.length) tail.push('Not answered on this device: ' + open.map((r) => r.name + (r.half ? ' (' + r.half + ')' : '')).join('; '));
  if (tail.length) lines.push('', ...tail);
  return lines.join('\n');
}

// What the screen saved (JSON text from storage), with anything unexpected dropped.
export function sanitizeSheet(raw) {
  const out = { device: null, answers: {}, cc4Seen: {} };
  let v = null;
  try { v = typeof raw === 'string' ? JSON.parse(raw) : null; } catch (e) { v = null; }
  if (!v || typeof v !== 'object') return out;
  if (DEVICES.some((d) => d.id === v.device)) out.device = v.device;
  const a = v.answers && typeof v.answers === 'object' ? v.answers : {};
  for (const r of ROWS) {
    const x = a[r.key];
    if (r.auto || !x) continue;
    // result '' is a note typed before Pass or Fail: kept, not an answer.
    if (x.result !== 'pass' && x.result !== 'fail' && !(x.result === '' && typeof x.note === 'string' && x.note)) continue;
    out.answers[r.key] = { result: x.result, note: typeof x.note === 'string' ? x.note.slice(0, 200) : '', at: /^\d{4}-\d{2}-\d{2}$/.test(x.at) ? x.at : '' };
  }
  const c = v.cc4Seen && typeof v.cc4Seen === 'object' ? v.cc4Seen : {};
  for (const k of Object.keys(c)) if (c[k] === true) out.cc4Seen[k] = true;
  return out;
}
