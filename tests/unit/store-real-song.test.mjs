// S1 (real-use row): the packaged Windows app separates a REAL recording. On a workflow_dispatch
// run with real_song set, store-package.yml builds a mix from a CC BY 4.0 multitrack album's stems
// (store/scripts/s1-song.mjs), the packaged app mutes the drums (--smoke-test with BC_SMOKE_SONG),
// and store/scripts/s1-score.mjs scores the result against the true drumless mix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const wav = require('../../store/lib/wav.js');
const smoke = require('../../store/lib/smoke.js');
const { isDrumStem, sdrDb, residualDb, loudestWindow, parseZipDirectory } = await import('../../store/scripts/s1-lib.mjs');
const workflow = readFileSync(new URL('../../.github/workflows/store-package.yml', import.meta.url), 'utf8');
const mainJs = readFileSync(new URL('../../store/main.js', import.meta.url), 'utf8');

test('a 16-bit stereo WAV round-trips; mono reads as both sides', () => {
  const n = 1000, left = new Float32Array(n), right = new Float32Array(n);
  for (let i = 0; i < n; i++) { left[i] = Math.sin(i / 7) * 0.5; right[i] = Math.cos(i / 5) * 0.25; }
  const back = wav.readWav(wav.writeWav16({ left, right, sampleRate: 44100 }));
  assert.equal(back.sampleRate, 44100);
  assert.equal(back.left.length, n);
  for (let i = 0; i < n; i += 37) { assert.ok(Math.abs(back.left[i] - left[i]) < 1e-4); assert.ok(Math.abs(back.right[i] - right[i]) < 1e-4); }
  const mono = wav.readWav(wav.writeWav16({ left, sampleRate: 22050 }));
  assert.equal(mono.sampleRate, 22050);
  assert.deepEqual(Array.from(mono.left.slice(0, 5)), Array.from(mono.right.slice(0, 5)));
});

test('24-bit and float WAVs read too; anything else is refused by name', () => {
  const hdr = (fmt, bits, ch, dataBytes) => {
    const b = Buffer.alloc(44 + dataBytes);
    b.write('RIFF', 0); b.writeUInt32LE(36 + dataBytes, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
    b.writeUInt16LE(fmt, 20); b.writeUInt16LE(ch, 22); b.writeUInt32LE(44100, 24); b.writeUInt32LE(44100 * ch * bits / 8, 28);
    b.writeUInt16LE(ch * bits / 8, 32); b.writeUInt16LE(bits, 34); b.write('data', 36); b.writeUInt32LE(dataBytes, 40);
    return b;
  };
  const b24 = hdr(1, 24, 1, 3); b24.writeIntLE(4194304, 44, 3); // 0.5
  assert.ok(Math.abs(wav.readWav(b24).left[0] - 0.5) < 1e-6);
  const f32 = hdr(3, 32, 1, 4); f32.writeFloatLE(-0.25, 44);
  assert.equal(wav.readWav(f32).left[0], -0.25);
  assert.throws(() => wav.readWav(hdr(1, 8, 1, 1)), /8-bit/);
  assert.throws(() => wav.readWav(Buffer.from('not a wav file at all, sorry........................')), /RIFF/);
});

test('drum stems are told from the rest by name', () => {
  for (const n of ['Kick In.wav', 'SNARE top.wav', 'Drums_OH_L.wav', 'hi-hat.wav', 'Toms.wav', 'Overheads.wav', 'Drum Room.wav', 'Cymbals.wav', 'Floor Tom.wav', 'HH.wav', 'Perc Shaker.wav', 'Tambourine.wav']) assert.equal(isDrumStem(n), true, n);
  for (const n of ['Bass DI.wav', 'Lead Vocal.wav', 'Acoustic Gtr.wav', 'Piano.wav', 'Atom Pad.wav', 'Ohm synth.wav', 'Room Piano.wav', 'Strings.wav']) assert.equal(isDrumStem(n), false, n);
});

test('SDR, residual and the loudest window', () => {
  const ref = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 9));
  const est = ref.map((x) => x * 0.9);
  assert.ok(Math.abs(sdrDb([ref], [est]) - 20) < 0.01, 'a 10% error is 20 dB');
  assert.ok(residualDb([ref], [ref]) < -200);
  const x = new Float32Array(1000); for (let i = 600; i < 700; i++) x[i] = 1;
  const at = loudestWindow(x, 200, 50);
  assert.ok(at >= 500 && at <= 600, 'window covers the burst: ' + at);
});

const base = { loaded: true, pageErrors: [], midi: 'ok, inputs 0', separation: { ok: true, nullDb: -140, progress: 1 }, long: { ok: true, seconds: 80, samples: 31752000, expected: 31752000, peakMB: 2000 } };
test('a requested real song must separate at full length; not requested, it is not judged', () => {
  assert.equal(smoke.smokeExitCode(base), 0);
  assert.equal(smoke.smokeExitCode({ ...base, songRequested: true, song: { ok: true, samples: 100, expected: 100, seconds: 9 } }), 0);
  assert.equal(smoke.smokeExitCode({ ...base, songRequested: true, song: null }), 9);
  assert.equal(smoke.smokeExitCode({ ...base, songRequested: true, song: { ok: false, code: 'failed' } }), 9);
  assert.equal(smoke.smokeExitCode({ ...base, songRequested: true, song: { ok: true, samples: 99, expected: 100 } }), 9);
});

test('main.js reads BC_SMOKE_SONG only in the smoke check and goes through the separator service', () => {
  const smokeFn = mainJs.slice(mainJs.indexOf('function runSmokeTest'));
  assert.match(smokeFn, /BC_SMOKE_SONG/);
  assert.equal(mainJs.slice(0, mainJs.indexOf('function runSmokeTest')).includes('BC_SMOKE_SONG'), false);
  assert.match(smokeFn, /separatorService\(\)\.start\(/);
});

test('the real-song steps run only on a dispatch that asks for them, with each fetched file checked', () => {
  assert.match(workflow, /real_song:/);
  const steps = workflow.split(/\n      - name: /).filter((s) => s.startsWith('S1 '));
  assert.equal(steps.length, 4);
  assert.ok(steps.some((s) => /s1-song\.mjs/.test(s)) && steps.some((s) => /BC_SMOKE_SONG/.test(s)) && steps.some((s) => /s1-score\.mjs/.test(s)));
  for (const s of steps) assert.match(s, /if: .*github\.event_name == 'workflow_dispatch'.*inputs\.real_song/, s.slice(0, 60));
  const lib = readFileSync(new URL('../../store/scripts/s1-song.mjs', import.meta.url), 'utf8');
  // Changed 2026-12-19: the 5 GB zip took over 30 minutes to download whole, so one song is fetched by
  // range and each file is checked against the CRC-32 in the zip's directory instead of a whole-file MD5.
  assert.match(lib, /crc32\(bytes\) !== e\.crc/);
  assert.match(lib, /zenodo\.org\/records\/19683001/);
});

test('a zip directory is read, zip64 fields included', async () => {
  const { execFileSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'bc-zip-'));
  writeFileSync(join(dir, 'a.txt'), 'hello hello hello hello');
  writeFileSync(join(dir, 'b.bin'), Buffer.alloc(10, 7));
  execFileSync('python3', ['-c', "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]+'/t.zip','w',zipfile.ZIP_DEFLATED);z.write(sys.argv[1]+'/a.txt','s/a.txt');z.write(sys.argv[1]+'/b.bin','s/b.bin');z.close()", dir]);
  const zip = readFileSync(join(dir, 't.zip'));
  const e = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const entries = parseZipDirectory(zip.subarray(zip.readUInt32LE(e + 16), zip.readUInt32LE(e + 16) + zip.readUInt32LE(e + 12)));
  assert.deepEqual(entries.map((x) => x.name), ['s/a.txt', 's/b.bin']);
  assert.equal(entries[0].usize, 23);
  assert.equal(entries[0].method, 8);
  assert.equal(entries[1].offset > 0, true);
  // zip64: a hand-made entry whose sizes and offset sit in the extra field
  const name = Buffer.from('big.wav'), extra = Buffer.alloc(28);
  extra.writeUInt16LE(1, 0); extra.writeUInt16LE(24, 2); extra.writeBigUInt64LE(6000000000n, 4); extra.writeBigUInt64LE(5000000000n, 12); extra.writeBigUInt64LE(4500000000n, 20);
  const h = Buffer.alloc(46); h.writeUInt32LE(0x02014b50, 0); h.writeUInt32LE(0xffffffff, 20); h.writeUInt32LE(0xffffffff, 24); h.writeUInt16LE(name.length, 28); h.writeUInt16LE(extra.length, 30); h.writeUInt32LE(0xffffffff, 42);
  const [big] = parseZipDirectory(Buffer.concat([h, name, extra]));
  assert.deepEqual([big.usize, big.csize, big.offset], [6000000000, 5000000000, 4500000000]);
});
