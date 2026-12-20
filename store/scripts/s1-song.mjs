// S1 real-song check, step 1: build a real mix with known parts.
// Source: AlbumDB, the ten-song indie album "Extraordinary" by Tom McKenzie, published with its
// stems under CC BY 4.0 (https://zenodo.org/records/19683001, stems_mixed.zip). One song's mixed
// stems are summed: every stem -> mix.wav, the non-drum stems -> truth-nodrums.wav, the drum stems
// -> truth-drums.wav (one common gain, so the three stay exactly consistent).
// Usage: node s1-song.mjs <work dir> [song folder pattern]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { inflateRawSync, crc32 } from 'node:zlib';
import { createRequire } from 'node:module';
import { dirname, join, posix } from 'node:path';
import { isDrumStem, parseZipDirectory } from './s1-lib.mjs';

const { readWav, writeWav16 } = createRequire(import.meta.url)('../lib/wav.js');
const URL_API = 'https://zenodo.org/api/records/19683001/files/stems_mixed.zip/content';
// Zenodo lists this file's MD5 as a6ddc38004047879622542f41ab691ed; only part of it is fetched
// here, so the pin is its exact size plus each fetched file's CRC-32 from the zip's directory.
const ZIP_BYTES = Number(process.env.S1_ZIP_BYTES || 0) || null;
const work = process.argv[2];
const pattern = process.argv[3] ? new RegExp(process.argv[3]) : null;
if (!work) throw new Error('usage: s1-song.mjs <work dir> [song folder pattern]');
const out = join(work, 'stems');
mkdirSync(out, { recursive: true });

// The zip is 5 GB and Zenodo serves it slowly, so only one song's files are fetched, with HTTP range
// requests: the zip's directory (at its end) says where each file is, and each fetched file is
// checked against the CRC-32 the directory records for it.
const agent = 'band-coach-ci (https://github.com/Back-Road-Creative/band-coach)';
const range = (from, to) => new Promise((resolve, reject) => {
  const chunks = [];
  const p = spawn('curl', ['-L', '--fail', '--retry', '4', '--retry-all-errors', '-sS', '-A', agent, '-r', from + '-' + to, URL_API]);
  p.stdout.on('data', (c) => chunks.push(c));
  p.stderr.on('data', (c) => process.stderr.write(c));
  p.on('error', reject);
  p.on('close', (code) => {
    const b = Buffer.concat(chunks);
    if (code !== 0 || b.length !== to - from + 1) reject(new Error('range ' + from + '-' + to + ' failed (curl ' + code + ', ' + b.length + ' bytes)'));
    else resolve(b);
  });
});
const size = Number(execFileSync('curl', ['-L', '--fail', '-sS', '-I', '-A', agent, URL_API], { encoding: 'utf8' }).split(/\r?\n/).filter((l) => /^content-length:/i.test(l)).pop().split(':')[1]);
if (ZIP_BYTES && size !== ZIP_BYTES) throw new Error('stems_mixed.zip is ' + size + ' bytes, not the pinned ' + ZIP_BYTES);
const tail = await range(size - 70000, size - 1);
const directory = await (async () => {
  const loc = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x06, 0x07]));
  if (loc >= 0) {
    const at = Number(tail.readBigUInt64LE(loc + 8));
    const rec = await range(at, at + 55);
    return range(Number(rec.readBigUInt64LE(48)), Number(rec.readBigUInt64LE(48)) + Number(rec.readBigUInt64LE(40)) - 1);
  }
  const e = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  return range(tail.readUInt32LE(e + 16), tail.readUInt32LE(e + 16) + tail.readUInt32LE(e + 12) - 1);
})();
const all = parseZipDirectory(directory).filter((e) => /\.wav$/i.test(e.name) && !/(^|\/)(\._|__MACOSX)/.test(e.name));
const byDir = new Map();
for (const e of all) { const d = posix.dirname(e.name); byDir.set(d, [...(byDir.get(d) || []), e]); }
const total = (list) => list.reduce((a, e) => a + e.csize, 0);
const usable = (list) => { const d = list.filter((e) => isDrumStem(posix.basename(e.name))).length; return d > 0 && d < list.length; };
console.log('song folders:'); for (const [d, list] of byDir) console.log('  ' + d + ' (' + list.length + ' wav, ' + Math.round(total(list) / 1e6) + ' MB' + (usable(list) ? '' : ', no drum/rest split') + ')');
// The named song, or the smallest one that has both drum stems and others.
const dir = [...byDir.keys()].filter((d) => usable(byDir.get(d)) && (!pattern || pattern.test(d))).sort((a, b) => total(byDir.get(a)) - total(byDir.get(b)))[0];
if (!dir) throw new Error('no usable song folder' + (pattern ? ' matches ' + pattern : ''));
const entries = byDir.get(dir);
const files = entries.map((e) => e.name);
console.log('using ' + dir); for (const f of files) console.log('  ' + (isDrumStem(posix.basename(f)) ? 'DRUMS ' : 'rest  ') + posix.basename(f));
const drums = files.filter((f) => isDrumStem(posix.basename(f)));
const queue = entries.slice();
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let e = queue.shift(); e; e = queue.shift()) {
    const raw = await range(e.offset, Math.min(size - 1, e.offset + 30 + 4096 + e.csize - 1));
    const data = raw.subarray(30 + raw.readUInt16LE(26) + raw.readUInt16LE(28)).subarray(0, e.csize);
    const bytes = e.method === 0 ? data : inflateRawSync(data);
    if (crc32(bytes) !== e.crc) throw new Error(e.name + ' does not match its CRC-32');
    const to = join(out, ...e.name.split('/'));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, bytes);
    console.log('  fetched ' + posix.basename(e.name));
  }
}));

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
writeFileSync(join(work, 'song.json'), JSON.stringify({ source: 'AlbumDB (Tom McKenzie, "Extraordinary"), CC BY 4.0, https://zenodo.org/records/19683001', zipBytes: size, folder: dir, seconds: n / 44100, stems: files.length, drumStems: drums.map((f) => posix.basename(f)), gain: g }, null, 2));
console.log('wrote mix.wav: ' + (n / 44100).toFixed(1) + ' s from ' + files.length + ' stems (' + drums.length + ' drum stems)');
