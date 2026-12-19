// S1 real-song check, step 1: build a real mix with known parts.
// Source: AlbumDB, the ten-song indie album "Extraordinary" by Tom McKenzie, published with its
// stems under CC BY 4.0 (https://zenodo.org/records/19683001, stems_mixed.zip). One song's mixed
// stems are summed: every stem -> mix.wav, the non-drum stems -> truth-nodrums.wav, the drum stems
// -> truth-drums.wav (one common gain, so the three stay exactly consistent).
// Usage: node s1-song.mjs <work dir> [song folder pattern, default "01"]
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';
import { isDrumStem } from './s1-lib.mjs';

const { readWav, writeWav16 } = createRequire(import.meta.url)('../lib/wav.js');
const URL_ZIP = 'https://zenodo.org/records/19683001/files/stems_mixed.zip?download=1';
const URL_API = 'https://zenodo.org/api/records/19683001/files/stems_mixed.zip/content';
const MD5 = 'a6ddc38004047879622542f41ab691ed';
const work = process.argv[2];
const pattern = new RegExp(process.argv[3] || '(^|[^0-9])0?1([^0-9]|$)');
if (!work) throw new Error('usage: s1-song.mjs <work dir> [song pattern]');
mkdirSync(work, { recursive: true });
const zip = join(work, 'stems_mixed.zip');

if (!existsSync(zip)) {
  // curl with a named user agent: Zenodo answers Node's default fetch with 403.
  const agent = 'band-coach-ci (https://github.com/Back-Road-Creative/band-coach)';
  let lastError;
  for (const url of [URL_API, URL_ZIP]) {
    try { execFileSync('curl', ['-L', '--fail', '--retry', '3', '-sS', '-A', agent, '-o', zip, url], { stdio: 'inherit' }); lastError = null; break; } catch (e) { lastError = e; }
  }
  if (lastError) throw new Error('download failed: ' + lastError.message);
}
const md5 = createHash('md5');
await pipeline(createReadStream(zip), md5);
const got = md5.digest('hex');
if (got !== MD5) throw new Error('stems_mixed.zip MD5 ' + got + ' is not the pinned ' + MD5);
console.log('stems_mixed.zip MD5 ok');

const entries = execFileSync('tar', ['-tf', zip], { encoding: 'utf8', maxBuffer: 64 << 20 }).split(/\r?\n/).filter((e) => /\.wav$/i.test(e) && !/(^|\/)(\._|__MACOSX)/.test(e));
const byDir = new Map();
for (const e of entries) { const d = posix.dirname(e); byDir.set(d, [...(byDir.get(d) || []), e]); }
console.log('song folders:'); for (const [d, list] of byDir) console.log('  ' + d + ' (' + list.length + ' wav)');
const dir = [...byDir.keys()].filter((d) => pattern.test(posix.basename(d))).sort()[0];
if (!dir) throw new Error('no song folder matches ' + pattern);
const files = byDir.get(dir);
console.log('using ' + dir); for (const f of files) console.log('  ' + (isDrumStem(posix.basename(f)) ? 'DRUMS ' : 'rest  ') + posix.basename(f));
const drums = files.filter((f) => isDrumStem(posix.basename(f)));
if (!drums.length || drums.length === files.length) throw new Error('could not tell drum stems from the rest');
const out = join(work, 'stems');
mkdirSync(out, { recursive: true });
execFileSync('tar', ['-xf', zip, '-C', out, ...files], { stdio: 'inherit' });

const MAX = 12 * 60 * 44100;
const sums = { rest: [new Float32Array(0), new Float32Array(0)], drums: [new Float32Array(0), new Float32Array(0)] };
const add = (acc, w) => {
  const n = Math.min(MAX, Math.max(acc[0].length, w.left.length));
  const grow = (a) => { if (a.length >= n) return a; const b = new Float32Array(n); b.set(a); return b; };
  acc[0] = grow(acc[0]); acc[1] = grow(acc[1]);
  for (let i = 0; i < Math.min(n, w.left.length); i++) { acc[0][i] += w.left[i]; acc[1][i] += w.right[i]; }
};
for (const f of files) {
  const w = readWav(readFileSync(join(out, ...f.split('/'))));
  if (w.sampleRate !== 44100) throw new Error(f + ' is ' + w.sampleRate + ' Hz, not 44100');
  add(isDrumStem(posix.basename(f)) ? sums.drums : sums.rest, w);
}
const n = Math.max(sums.rest[0].length, sums.drums[0].length);
const pad = (a) => { const b = new Float32Array(n); b.set(a); return b; };
const rest = sums.rest.map(pad), dr = sums.drums.map(pad);
const mix = rest.map((r, c) => r.map((x, i) => x + dr[c][i]));
let peak = 0;
for (const ch of mix) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(ch[i]));
const g = 0.89 / peak;
const scaled = (chs) => ({ left: chs[0].map((x) => x * g), right: chs[1].map((x) => x * g), sampleRate: 44100 });
writeFileSync(join(work, 'mix.wav'), writeWav16(scaled(mix)));
writeFileSync(join(work, 'truth-nodrums.wav'), writeWav16(scaled(rest)));
writeFileSync(join(work, 'truth-drums.wav'), writeWav16(scaled(dr)));
writeFileSync(join(work, 'song.json'), JSON.stringify({ source: 'AlbumDB (Tom McKenzie, "Extraordinary"), CC BY 4.0, https://zenodo.org/records/19683001', folder: dir, seconds: n / 44100, stems: files.length, drumStems: drums.map((f) => posix.basename(f)), gain: g }, null, 2));
console.log('wrote mix.wav: ' + (n / 44100).toFixed(1) + ' s from ' + files.length + ' stems (' + drums.length + ' drum stems)');
