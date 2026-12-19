// Gap 1: "Mute a part" -- the checks before separation starts, the separator's error codes in
// plain words, the kept track's encoding, and the run from a picked file to a kept backing track,
// driven with a fake separator bridge (the real one only exists in the Windows app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { muteOffer, muteErrorKey, muteProblem, keptMono, MUTE_RATE } from '../../src/core/mute-gates.js';
import { muteToBacking, lastMutedDrums } from '../../src/ui/songs/mute-part.js';
import { MAX_BACKING_BYTES } from '../../src/song/backing-store.js';

test('each edition gets the controls only where the separator bridge exists', () => {
  const bridge = { start() {}, cancel() {}, onProgress() {} };
  assert.equal(muteOffer(true, bridge), 'mute');
  assert.equal(muteOffer(true, undefined), 'elsewhere');
  assert.equal(muteOffer(true, {}), 'elsewhere');
  assert.equal(muteOffer(false, bridge), null);
});

test('separator error codes map to translated messages', () => {
  assert.equal(muteErrorKey('model-missing'), 'songs.mute.err.model');
  assert.equal(muteErrorKey('model-hash'), 'songs.mute.err.model');
  assert.equal(muteErrorKey('busy'), 'songs.mute.err.busy');
  assert.equal(muteErrorKey('too-long'), 'songs.backing.tooLong');
  assert.equal(muteErrorKey('cancelled'), 'songs.mute.cancelled');
  assert.equal(muteErrorKey('failed'), 'songs.mute.err.failed');
  assert.equal(muteErrorKey('bad-input'), 'songs.mute.err.failed');
  assert.equal(muteErrorKey('anything else'), 'songs.mute.err.failed');
});

test('checks before separating: one to three parts, 12 minutes, room for the result', () => {
  const ok = { parts: ['drums'], durationSec: 180, freeBytes: 1e9, needBytes: 1e6 };
  assert.equal(muteProblem(ok), null);
  assert.equal(muteProblem({ ...ok, parts: [] }).key, 'songs.mute.pickPart');
  assert.equal(muteProblem({ ...ok, parts: ['drums', 'bass', 'vocals', 'other'] }).key, 'songs.mute.keepOne');
  assert.deepEqual(muteProblem({ ...ok, durationSec: 12 * 60 + 1 }), { key: 'songs.backing.tooLong', params: { minutes: 12 } });
  assert.deepEqual(muteProblem({ ...ok, freeBytes: 5e5, needBytes: 3 * 1024 * 1024 }), { key: 'songs.mute.noRoom', params: { mb: 3 } });
  // No estimate from the browser: nothing to judge by, so the run goes ahead.
  assert.equal(muteProblem({ ...ok, freeBytes: NaN }), null);
});

test('the kept track is mono, and halves its rate only when 44.1 kHz would pass the size cap', () => {
  const l = Float32Array.from([1, 0.5, 0, -1]);
  const r = Float32Array.from([0, 0.5, 1, -1]);
  const a = keptMono(l, r, 44100, 1e6);
  assert.equal(a.rate, 44100);
  assert.deepEqual(Array.from(a.pcm), [0.5, 0.5, 0.5, -1]);
  const b = keptMono(l, r, 44100, 44 + 4 * 2 - 1);
  assert.equal(b.rate, 22050);
  assert.deepEqual(Array.from(b.pcm), [0.5, -0.25]);
  // 12 minutes at 44.1 kHz mono is 63.5 MB, over the 60 MB backing cap; halved it fits.
  const n = 12 * 60 * 44100;
  assert.ok(44 + n * 2 > MAX_BACKING_BYTES);
  assert.ok(44 + (n / 2) * 2 <= MAX_BACKING_BYTES);
});

// ---- the run, with fakes ----
const SONG = { id: 'song-1', title: 'Test', metre: { num: 4, den: 4 } };
const sec = 8;
function fakeBuffer(rate = MUTE_RATE, channels = 2) {
  const len = sec * rate;
  const data = Array.from({ length: channels }, (_, c) => new Float32Array(len).fill(c ? 0.2 : 0.4));
  return { sampleRate: rate, numberOfChannels: channels, duration: sec, length: len, getChannelData: (c) => data[c] };
}
function fakeFile(name = 'song.wav') {
  return { name, type: 'audio/wav', size: 1000, arrayBuffer: async () => new ArrayBuffer(1000) };
}
function fakeBacking({ beatsOk = true } = {}) {
  const kept = [];
  return {
    kept,
    decode: async () => fakeBuffer(),
    readBeats: async () => (beatsOk ? { beats: [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4], downbeats: [0.5, 2.5] } : { beats: [], downbeats: [] }),
    keep: async (song, rec) => { kept.push({ song, rec }); return { ok: true }; },
    align: () => (beatsOk ? { ok: true } : { ok: false, reasonKey: 'songs.backing.noBeat', params: {} }),
  };
}
function fakeBridge({ result, progress = [[1, 4], [4, 4]] } = {}) {
  const calls = [];
  let fn = null;
  return {
    calls,
    cancelled: 0,
    onProgress(f) { fn = f; return () => { fn = null; }; },
    async start(req) {
      calls.push(req);
      progress.forEach(([done, total]) => fn && fn({ done, total }));
      if (result) return result;
      const half = (a) => a.map((x) => x * 0.5);
      return { ok: true, left: half(req.left), right: half(req.right), muted: req.wantMuted ? { left: req.left, right: req.right } : null };
    },
    async cancel() { this.cancelled++; },
  };
}
const run = (over) => muteToBacking({ song: SONG, file: fakeFile(), parts: ['drums'], storage: null, isCancelled: () => false, onStage() {}, ...over });

test('a run keeps the rest as a 16-bit WAV backing, with the beat found on the original mix', async () => {
  const backing = fakeBacking();
  const bridge = fakeBridge();
  const stages = [];
  const r = await run({ backing, bridge, onStage: (s, pct) => stages.push(pct === undefined ? s : s + ' ' + pct) });
  assert.deepEqual(r, { ok: true, name: 'song (parts muted).wav' });
  assert.equal(bridge.calls.length, 1);
  const req = bridge.calls[0];
  assert.equal(req.sampleRate, 44100);
  assert.deepEqual(req.mute, ['drums']);
  assert.equal(req.wantMuted, true, 'the drums alone are kept for a drum chart');
  assert.equal(req.left.length, sec * 44100);
  assert.equal(backing.kept.length, 1);
  const rec = backing.kept[0].rec;
  assert.equal(rec.type, 'audio/wav');
  assert.match(rec.name, /^song .+\.wav$/);
  assert.equal(rec.bytes.byteLength, 44 + sec * 44100 * 2);
  assert.equal(rec.durationSec, sec);
  assert.deepEqual(rec.beats, [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4], 'beats come from the original mix');
  assert.deepEqual(stages, ['reading', 'muting 0', 'muting 25', 'muting 100', 'saving']);
  const drums = lastMutedDrums();
  assert.equal(drums.songId, 'song-1');
  assert.equal(drums.sampleRate, 44100);
  assert.equal(drums.left.length, sec * 44100);
});

test('muting more than the drums asks for no muted part and keeps none for a drum chart', async () => {
  const bridge = fakeBridge();
  const r = await run({ backing: fakeBacking(), bridge, parts: ['drums', 'bass'] });
  assert.equal(r.ok, true);
  assert.equal(bridge.calls[0].wantMuted, false);
  assert.equal(lastMutedDrums(), null);
});

test('a refused check starts nothing and keeps nothing', async () => {
  for (const over of [
    { parts: [] },
    { parts: ['drums', 'bass', 'vocals', 'other'] },
    { storage: { estimate: async () => ({ quota: 1000, usage: 900 }) } },
    { backing: fakeBacking({ beatsOk: false }) },
    { file: { name: 'notes.txt', type: 'text/plain', size: 9, arrayBuffer: async () => new ArrayBuffer(9) } },
  ]) {
    const backing = over.backing || fakeBacking();
    const bridge = fakeBridge();
    const r = await run({ backing, bridge, ...over });
    assert.equal(r.ok, false, JSON.stringify(Object.keys(over)));
    assert.equal(typeof r.reason, 'string');
    assert.equal(bridge.calls.length, 0, 'separation never started');
    assert.equal(backing.kept.length, 0, 'nothing kept');
  }
  const long = fakeBacking();
  long.decode = async () => ({ ...fakeBuffer(), duration: 12 * 60 + 5 });
  const bridge = fakeBridge();
  assert.equal((await run({ backing: long, bridge })).ok, false);
  assert.equal(bridge.calls.length, 0);
});

test('a file that cannot be decoded is refused before separating', async () => {
  const backing = fakeBacking();
  backing.decode = async () => { throw new Error('bad'); };
  const bridge = fakeBridge();
  const r = await run({ backing, bridge });
  assert.equal(r.ok, false);
  assert.equal(bridge.calls.length, 0);
});

test('cancel leaves nothing behind, also when it lands as the separator finishes', async () => {
  const a = fakeBacking();
  const r1 = await run({ backing: a, bridge: fakeBridge({ result: { ok: false, code: 'cancelled' } }) });
  assert.deepEqual(r1, { ok: false, cancelled: true, reason: 'Cancelled. Nothing was kept.' });
  assert.equal(a.kept.length, 0);

  const b = fakeBacking();
  const r2 = await run({ backing: b, bridge: fakeBridge(), isCancelled: () => true });
  assert.equal(r2.cancelled, true);
  assert.equal(b.kept.length, 0);
});

test('separator errors come back in plain words and keep nothing', async () => {
  const backing = fakeBacking();
  const r = await run({ backing, bridge: fakeBridge({ result: { ok: false, code: 'model-hash' } }) });
  assert.equal(r.ok, false);
  assert.match(r.reason, /Microsoft Store/);
  assert.equal(backing.kept.length, 0);
});
