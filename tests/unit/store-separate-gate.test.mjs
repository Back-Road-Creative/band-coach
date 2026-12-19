// store/lib/separate/gate.js: what the main process accepts from the page
// before a separation starts. The page is never trusted: audio comes only as
// equal-length Float32Array samples at 44100 Hz, capped at 12 minutes; nothing
// that looks like a file path, no extra keys, one job at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const { validateStartRequest, createJobLock, MAX_SAMPLES, SAMPLE_RATE } = require('../../store/lib/separate/gate.js');

const ok = (over = {}) => ({ left: new Float32Array(100), right: new Float32Array(100), sampleRate: 44100, mute: ['drums'], wantMuted: false, ...over });

test('limits: 44100 Hz and 12 minutes', () => {
  assert.equal(SAMPLE_RATE, 44100);
  assert.equal(MAX_SAMPLES, 12 * 60 * 44100);
});

test('a well-formed request is accepted and passed on as-is', () => {
  const req = ok({ mute: ['bass', 'vocals', 'other'], wantMuted: true });
  const v = validateStartRequest(req);
  assert.equal(v.ok, true);
  assert.equal(v.value.left, req.left);
  assert.deepEqual(v.value.mute, ['bass', 'vocals', 'other']);
  assert.equal(v.value.wantMuted, true);
});

test('Float32Arrays from another realm (as IPC delivers them) are accepted', () => {
  const foreign = vm.runInNewContext('new Float32Array(10)');
  assert.equal(validateStartRequest(ok({ left: foreign, right: vm.runInNewContext('new Float32Array(10)') })).ok, true);
});

const bad = [
  ['not an object', 'C:\\Users\\me\\song.mp3'],
  ['null', null],
  ['an array', [new Float32Array(1)]],
  ['a file path for left', ok({ left: 'C:\\Users\\me\\song.mp3' })],
  ['a file URL for right', ok({ right: 'file:///C:/song.wav' })],
  ['a plain array of samples', ok({ left: [0, 0, 0], right: [0, 0, 0] })],
  ['a Float64Array', ok({ left: new Float64Array(100), right: new Float64Array(100) })],
  ['an ArrayBuffer', ok({ left: new ArrayBuffer(400) })],
  ['a DataView', ok({ left: new DataView(new ArrayBuffer(400)) })],
  ['an object pretending to be a Float32Array', ok({ left: { length: 100, 0: 0 } })],
  ['different lengths', ok({ right: new Float32Array(99) })],
  ['empty audio', ok({ left: new Float32Array(0), right: new Float32Array(0) })],
  ['another sample rate', ok({ sampleRate: 48000 })],
  ['a sample rate as a string', ok({ sampleRate: '44100' })],
  ['no mute list', ok({ mute: undefined })],
  ['an empty mute list', ok({ mute: [] })],
  ['all four stems muted', ok({ mute: ['drums', 'bass', 'vocals', 'other'] })],
  ['a repeated stem', ok({ mute: ['drums', 'drums'] })],
  ['an unknown stem', ok({ mute: ['piano'] })],
  ['a stem path', ok({ mute: ['../drums'] })],
  ['mute as a string', ok({ mute: 'drums' })],
  ['wantMuted as a string', ok({ wantMuted: 'yes' })],
  ['wantMuted missing', (() => { const r = ok(); delete r.wantMuted; return r; })()],
  ['an extra key (a path)', ok({ path: 'C:\\song.mp3' })],
  ['an extra key (modelDir)', ok({ modelDir: 'C:\\evil' })],
  ['a NaN sample', ok({ left: Float32Array.from([0, NaN, 0]), right: new Float32Array(3) })],
  ['an infinite sample', ok({ left: new Float32Array(3), right: Float32Array.from([Infinity, 0, 0]) })],
  ['a class instance', Object.assign(new (class Req {})(), ok())],
];
for (const [name, req] of bad) {
  test(`refused with bad-input: ${name}`, () => {
    assert.deepEqual(validateStartRequest(req), { ok: false, code: 'bad-input' });
  });
}

test('longer than 12 minutes is refused with too-long, and 12 minutes exactly is fine', () => {
  // A view of one shared buffer keeps memory down.
  const buf = new ArrayBuffer((MAX_SAMPLES + 1) * 4);
  const over = new Float32Array(buf);
  assert.deepEqual(validateStartRequest(ok({ left: over, right: over })), { ok: false, code: 'too-long' });
  const exact = new Float32Array(buf, 0, MAX_SAMPLES);
  assert.equal(validateStartRequest(ok({ left: exact, right: exact })).ok, true);
});

test('the job lock lets one job run and answers busy to the next until it is released', () => {
  const lock = createJobLock();
  assert.equal(lock.busy, false);
  assert.equal(lock.acquire(), true);
  assert.equal(lock.busy, true);
  assert.equal(lock.acquire(), false);
  lock.release();
  assert.equal(lock.busy, false);
  assert.equal(lock.acquire(), true);
});
