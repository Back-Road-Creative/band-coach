// The Run sheet's test song (preview and test builds only): one song of a CC BY 4.0 album,
// published as a file beside the preview, never inside the page and never in a release.
//
//   node build/test-song.mjs --out <dir>      writes <dir>/song.json and <dir>/extraordinary.wav
//
// Source: AlbumDB, "Extraordinary" by Tom McKenzie, CC BY 4.0 (build/test-song.pin.json). The
// song is looked for in this order:
//   1. BAND_COACH_TEST_SONG_STEMS=<folder of the song's stem .wav files>: no network at all;
//   2. the copy the preview already publishes (BAND_COACH_TEST_SONG_URL, by default the live
//      preview's test-song/ folder), when this build's generator made it and its recording
//      matches the size and SHA-256 its own song.json states. That is the cache: Zenodo is asked
//      only when the chart code changed or nothing is published yet;
//   3. Zenodo: only this song's stems, by HTTP range requests, each checked against the CRC-32
//      the zip's directory records, and against the pin file.
// The recording is made without any outside tool (mono, 32 kHz, 16-bit WAV), since the CI
// machines have no ffmpeg. build/test-song-lib.mjs makes it, the chart and the timing check.
//
// It never throws at a caller: { ok: false, reason } means "build without the test song", and the
// Run sheet's Ready check then says the build has none. BAND_COACH_TEST_SONG=off skips it.
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join, posix } from 'node:path';
import { parseZipDirectory } from '../store/scripts/s1-lib.mjs';
import { readWavMono, makeTestSong, manifestProblem, stemGroup, AUDIO_FILE, CREDIT } from './test-song-lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const PIN = JSON.parse(readFileSync(join(here, 'test-song.pin.json'), 'utf8'));
export const PUBLISHED_URL = 'https://back-road-creative.github.io/band-coach/preview/test-song/';
const AGENT = 'band-coach-build (https://github.com/Back-Road-Creative/band-coach)';
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// curl, because it follows the redirects and retries; the bytes come back, or an Error.
const running = new Set();
function curl(args, { run = spawn } = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [], errs = [];
    const p = run('curl', ['-L', '--fail', '-sS', '-A', AGENT, ...args]);
    running.add(p); p.on('close', () => running.delete(p));
    p.stdout.on('data', (c) => chunks.push(c));
    p.stderr.on('data', (c) => errs.push(c));
    p.on('error', (e) => reject(new Error('curl could not run: ' + e.message)));
    p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error('curl exit ' + code + ': ' + Buffer.concat(errs).toString().trim().split('\n').pop()))));
  });
}

// What the pin file asks of a fetched song. Returns the first problem, or null.
export function pinProblem(pin, { folder, stems, seconds, zipBytes, stemCrc32, audioSha256 }) {
  if (folder !== undefined && folder !== pin.folder) return 'the song folder is ' + folder + ', not ' + pin.folder;
  if (stems) {
    const got = [...stems].sort(), want = [...pin.stems].sort();
    if (got.length !== want.length || got.some((s, i) => s !== want[i])) return 'the stems are not the pinned ones: got ' + got.join(', ');
  }
  if (seconds !== undefined && Math.abs(seconds - pin.seconds) > 0.2) return 'the song is ' + seconds.toFixed(1) + ' s long, not the pinned ' + pin.seconds + ' s';
  if (zipBytes !== undefined && pin.zipBytes !== null && zipBytes !== pin.zipBytes) return 'stems_mixed.zip is ' + zipBytes + ' bytes, not the pinned ' + pin.zipBytes;
  if (stemCrc32 && pin.stemCrc32) for (const name of Object.keys(pin.stemCrc32)) if (stemCrc32[name] !== pin.stemCrc32[name]) return name + ' has CRC-32 ' + stemCrc32[name] + ', not the pinned ' + pin.stemCrc32[name];
  if (audioSha256 !== undefined && pin.audioSha256 !== null && audioSha256 !== pin.audioSha256) return 'the recording has SHA-256 ' + audioSha256 + ', not the pinned ' + pin.audioSha256;
  return null;
}

// The copy a preview already publishes: used only when it is whole and this generator's.
export async function fromPublished(base, { pin = PIN, get = (url, max) => curl(['--max-time', String(max), '--retry', '2', url]) } = {}) {
  let manifest;
  try { manifest = JSON.parse((await get(base + 'song.json', 30)).toString('utf8')); } catch (e) { return { ok: false, reason: 'no published copy to reuse (' + e.message + ')' }; }
  const bad = manifestProblem(manifest) || pinProblem(pin, { folder: manifest.source && manifest.source.folder, audioSha256: manifest.audio.sha256 });
  if (bad) return { ok: false, reason: 'the published copy is not reused: ' + bad };
  let audio;
  try { audio = await get(base + AUDIO_FILE, 180); } catch (e) { return { ok: false, reason: 'the published recording could not be fetched (' + e.message + ')' }; }
  if (audio.length !== manifest.audio.bytes || sha256(audio) !== manifest.audio.sha256) return { ok: false, reason: 'the published recording does not match its song.json (' + audio.length + ' bytes)' };
  return { ok: true, manifest, audio, from: 'the published preview' };
}

// The whole fetch from Zenodo gets this long (BAND_COACH_TEST_SONG_TIMEOUT_S), then the build goes on without the song.
const DEADLINE_S = 480;
export function withDeadline(promise, ms, stop) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => { stop(); reject(new Error('took longer than ' + ms / 1000 + ' s')); }, ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

// Keeps each drum stem and one running sum of everything else: the chart needs the drums apart,
// the recording only needs the total.
export function collectStems() {
  const drums = [], names = [];
  let rest = new Float32Array(0), rate = 0, longest = 0;
  return {
    add(name, wav) {
      names.push(name); rate = rate || wav.sampleRate; longest = Math.max(longest, wav.mono.length / wav.sampleRate);
      if (stemGroup(name)) { drums.push({ name, ...wav }); return; }
      if (wav.sampleRate !== rate) throw new Error(name + ' is at ' + wav.sampleRate + ' Hz, the stems before it at ' + rate);
      if (wav.mono.length > rest.length) { const grown = new Float32Array(wav.mono.length); grown.set(rest); rest = grown; }
      for (let i = 0; i < wav.mono.length; i++) rest[i] += wav.mono[i];
    },
    done() {
      drums.sort((a, b) => (a.name < b.name ? -1 : 1));
      return { stems: rest.length ? [...drums, { name: 'everything else', mono: rest, sampleRate: rate }] : drums, names: names.sort(), seconds: longest };
    },
  };
}

function stemsFromFolder(dir) {
  const c = collectStems();
  for (const name of readdirSync(dir).filter((f) => /\.wav$/i.test(f)).sort()) c.add(name, readWavMono(readFileSync(join(dir, name))));
  return c.done();
}

// One song's stems out of the 5 GB zip: its directory (at the end) says where each file is.
async function stemsFromZenodo(pin, log) {
  const range = async (from, to) => {
    const b = await curl(['--retry', '4', '--retry-all-errors', '--max-time', '400', '-r', from + '-' + to, pin.url]);
    if (b.length !== to - from + 1) throw new Error('range ' + from + '-' + to + ' came back as ' + b.length + ' bytes');
    return b;
  };
  const head = (await curl(['--max-time', '60', '-I', pin.url])).toString('utf8');
  const size = Number((head.split(/\r?\n/).filter((l) => /^content-length:/i.test(l)).pop() || '').split(':')[1]);
  if (!(size > 0)) throw new Error('Zenodo did not say how large stems_mixed.zip is');
  const early = pinProblem(pin, { zipBytes: size });
  if (early) throw new Error(early);
  const tail = await range(size - 70000, size - 1);
  let directory;
  const loc = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x06, 0x07]));
  if (loc >= 0) {
    const rec = await range(Number(tail.readBigUInt64LE(loc + 8)), Number(tail.readBigUInt64LE(loc + 8)) + 55);
    directory = await range(Number(rec.readBigUInt64LE(48)), Number(rec.readBigUInt64LE(48)) + Number(rec.readBigUInt64LE(40)) - 1);
  } else {
    const e = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (e < 0) throw new Error('stems_mixed.zip has no directory where one was expected');
    directory = await range(tail.readUInt32LE(e + 16), tail.readUInt32LE(e + 16) + tail.readUInt32LE(e + 12) - 1);
  }
  const entries = parseZipDirectory(directory).filter((e) => /\.wav$/i.test(e.name) && posix.dirname(e.name) === pin.folder && !/(^|\/)\._/.test(e.name));
  const stemCrc32 = Object.fromEntries(entries.map((e) => [posix.basename(e.name), e.crc]));
  const bad = pinProblem(pin, { folder: entries.length ? pin.folder : '(not in the zip)', stems: entries.map((e) => posix.basename(e.name)), stemCrc32 });
  if (bad) throw new Error(bad);
  const collected = collectStems(), queue = entries.slice();
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let e = queue.shift(); e; e = queue.shift()) {
      const raw = await range(e.offset, Math.min(size - 1, e.offset + 30 + 4096 + e.csize - 1));
      const data = raw.subarray(30 + raw.readUInt16LE(26) + raw.readUInt16LE(28)).subarray(0, e.csize);
      const bytes = e.method === 0 ? data : inflateRawSync(data);
      if (crc32(bytes) !== e.crc) throw new Error(e.name + ' does not match its CRC-32');
      collected.add(posix.basename(e.name), readWavMono(bytes));
      log('  fetched ' + posix.basename(e.name));
    }
  }));
  return { ...collected.done(), zipBytes: size, stemCrc32 };
}

export async function addTestSong({ outDir, env = process.env, log = console.log, pin = PIN } = {}) {
  const fail = (reason) => { rmSync(outDir, { recursive: true, force: true }); return { ok: false, reason }; };
  if (env.BAND_COACH_TEST_SONG === 'off') return fail('switched off (BAND_COACH_TEST_SONG=off)');
  try {
    let got = null;
    if (env.BAND_COACH_TEST_SONG_STEMS) {
      const made = await makeTestSong(stemsFromFolder(env.BAND_COACH_TEST_SONG_STEMS).stems, { source: { folder: env.BAND_COACH_TEST_SONG_STEMS, standIn: true } });
      if (!made.ok) return fail(made.reason);
      got = { ...made, audio: Buffer.from(made.audio), from: 'stems in ' + env.BAND_COACH_TEST_SONG_STEMS };
    } else {
      const published = await fromPublished(env.BAND_COACH_TEST_SONG_URL || PUBLISHED_URL, { pin });
      if (published.ok) got = published;
      else {
        log('test song: ' + published.reason + '; fetching it from Zenodo');
        const limit = (Number(env.BAND_COACH_TEST_SONG_TIMEOUT_S) || DEADLINE_S) * 1000;
        const { stems, names, seconds, zipBytes, stemCrc32 } = await withDeadline(stemsFromZenodo(pin, log), limit, () => { for (const p of running) p.kill(); });
        { const { gzipSync } = await import('node:zlib'); const { highPass } = await import('./test-song-lib.mjs');
          const dump = (name, x, sr) => { const hop = Math.max(1, Math.round(sr * 0.00145)), win = hop * 4, n = Math.floor((x.length - win) / hop) + 1, e = new Uint16Array(n); for (let f = 0; f < n; f++) { let q = 0; for (let i = f * hop; i < f * hop + win; i++) q += x[i] * x[i]; e[f] = Math.max(0, Math.round((20 * Math.log10(Math.sqrt(q / win) + 1e-9) + 180) * 300)); } const b = gzipSync(Buffer.from(e.buffer)).toString('base64'); for (let i = 0; i < b.length; i += 8000) log('ENV|' + name + '|' + sr + '|' + hop + '|' + b.slice(i, i + 8000)); };
          const dr = stems.filter((s) => s.name !== 'everything else'); for (const s of dr) dump(s.name, s.mono, s.sampleRate);
          const n = Math.max(...dr.map((s) => s.mono.length)), bus = new Float32Array(n); for (const s of dr) for (let i = 0; i < s.mono.length; i++) bus[i] += s.mono[i]; dump('bus', bus, dr[0].sampleRate);
          const oh = dr.find((s) => /overheads/.test(s.name)); dump('oh6k', highPass(oh.mono, oh.sampleRate, 6000), oh.sampleRate); }
        const bad = pinProblem(pin, { seconds });
        if (bad) return fail(bad);
        const made = await makeTestSong(stems, { source: { record: pin.record, folder: pin.folder, zipBytes, stems: names } });
        if (!made.ok) return fail(made.reason);
        const audio = Buffer.from(made.audio), late = pinProblem(pin, { audioSha256: made.manifest.audio.sha256 });
        if (late) return fail(late);
        if (pin.zipBytes === null || pin.stemCrc32 === null || pin.audioSha256 === null) log('test song: not every pin is recorded yet. For build/test-song.pin.json: ' + JSON.stringify({ zipBytes, stemCrc32, audioSha256: made.manifest.audio.sha256 }));
        got = { ...made, audio, from: 'Zenodo' };
      }
    }
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, AUDIO_FILE), got.audio);
    writeFileSync(join(outDir, 'song.json'), JSON.stringify(got.manifest) + '\n', 'utf8');
    { const j = JSON.stringify({ beats: got.manifest.alignment.beats, bar1: got.manifest.alignment.downbeats, notes: got.manifest.song.parts[0].notes.map((x) => [x.start, x.piece]) }); for (let i = 0; i < j.length; i += 8000) log('MAN|' + j.slice(i, i + 8000)); }
    const c = got.manifest.check;
    log('test song: ' + CREDIT + ', from ' + got.from + '. ' + got.manifest.audio.format + ', ' + got.audio.length + ' bytes, ' + got.manifest.audio.durationSec + ' s. Chart: ' + JSON.stringify(c));
    if (!c.ok) log('test song: the chart did NOT pass its timing check; the Run sheet says so.');
    return { ok: true, manifest: got.manifest, from: got.from };
  } catch (e) {
    return fail(e && e.message ? e.message : String(e));
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const at = process.argv.indexOf('--out'), outDir = at > 0 ? process.argv[at + 1] : null;
  if (!outDir) { console.error('usage: node build/test-song.mjs --out <dir>'); process.exit(2); }
  const r = await addTestSong({ outDir });
  if (!r.ok) { console.error('test song: not made: ' + r.reason); process.exit(1); }
}
