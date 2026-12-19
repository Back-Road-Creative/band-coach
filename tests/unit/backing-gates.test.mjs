// Gap 2 gates, checked before a lesson with a backing track starts:
//   - timing calibrated on the output device actually in use (Bluetooth adds delay);
//   - for a microphone instrument, the mic must not hear the backing track itself (bleed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { outputDeviceKey, needsCalibration, bleedVerdict, backingSegment, BACKING_DEFAULT_LEVEL, levelToGain } from '../../src/core/backing-gates.js';

const devices = [
  { kind: 'audioinput', deviceId: 'default', label: 'Mic', groupId: 'g1' },
  { kind: 'audiooutput', deviceId: 'default', label: 'Default - Headphones (BT)', groupId: 'bt-1' },
  { kind: 'audiooutput', deviceId: 'abc', label: 'Speakers', groupId: 'spk' },
];

test('the output device key follows the device sound is actually going to', () => {
  assert.equal(outputDeviceKey(devices, ''), 'bt-1');
  assert.equal(outputDeviceKey(devices, 'abc'), 'spk');
  assert.equal(outputDeviceKey([], ''), 'default');
  assert.equal(outputDeviceKey([{ kind: 'audiooutput', deviceId: 'default', label: '', groupId: '' }], ''), 'default');
});

test('calibration is asked for once per output device', () => {
  assert.equal(needsCalibration(null, 'bt-1'), true);
  assert.equal(needsCalibration({ spk: 40 }, 'bt-1'), true);
  assert.equal(needsCalibration({ 'bt-1': 210 }, 'bt-1'), false);
  assert.equal(needsCalibration({ 'bt-1': NaN }, 'bt-1'), true);
});

test('bleed: a mic that hears the backing loudly blocks scoring', () => {
  const v = bleedVerdict({ quiet: [0.001, 0.0012, 0.0011], during: [0.03, 0.04, 0.035], judgingGate: 0.008 });
  assert.equal(v.ok, false);
  assert.match(v.message, /headphones/i);
});

test('bleed: on headphones the mic stays near the room level and scoring is allowed', () => {
  const v = bleedVerdict({ quiet: [0.001, 0.0012], during: [0.0013, 0.0011, 0.0014], judgingGate: 0.008 });
  assert.equal(v.ok, true);
});

test('bleed: a track that is heard, but below what the judge listens for, is allowed', () => {
  const v = bleedVerdict({ quiet: [0.001], during: [0.004, 0.005], judgingGate: 0.008 });
  assert.equal(v.ok, true);
});

test('bleed: no readings means the check could not run, and scoring stays blocked', () => {
  const v = bleedVerdict({ quiet: [], during: [], judgingGate: 0.008 });
  assert.equal(v.ok, false);
  assert.match(v.message, /could not check/i);
});

test('the recording plays from the step origin, at the step speed', () => {
  const alignment = { offsetSec: 1.5, bpm: 120, tempoMap: [] };
  const seg = backingSegment({ alignment, originTick: 1920, endTick: 3840, scale: 0.55 });
  assert.equal(seg.fromSec, 1.5 + 2);
  assert.equal(seg.toSec, 1.5 + 4);
  assert.equal(seg.rate, 0.55);
});

test('backing level starts conservative and never above full scale', () => {
  assert.ok(BACKING_DEFAULT_LEVEL <= 0.5);
  assert.equal(levelToGain(0), 0);
  assert.ok(levelToGain(1) <= 1);
  assert.ok(levelToGain(0.5) < 0.5, 'level curve is perceptual, gentler at the low end');
  assert.equal(levelToGain(7), levelToGain(1));
});
