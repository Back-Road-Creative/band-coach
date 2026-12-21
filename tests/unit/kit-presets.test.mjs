import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitLayout, kitRegions, pieceAt, KIT_ASPECT, describeHit } from '../../src/instruments/how/drum-kit.js';
import { computeHow } from '../../src/ui/fingerings/how.js';
import { instrumentSetup } from '../../src/ui/fingerings/setup.js';
import drumKit from '../../src/instruments/drum-kit.js';
import { sanitizeDB } from '../../src/core/sanitize-db.js';
import { sanitizeKitPrefs, learnPad, LEARN_VERSION, isMidiKit } from '../../src/instruments/how/kit-presets.js';

test('left-handed kits mirror every hit region and the teaching directions', () => {
  const right = kitLayout(), left = kitLayout({ leftHanded: true });
  right.forEach((p, i) => {
    assert.equal(left[i].id, p.id);
    assert.equal(left[i].x, KIT_ASPECT - p.x);
    assert.equal(left[i].y, p.y);
  });
  assert.match(describeHit('kick', { leftHanded: true }), /left foot/);
  assert.match(describeHit('hihat-closed', { leftHanded: true }), /on your right/);
});

test('compact e-kit brings rack toms together and reduces the kick tower', () => {
  const map = opts => Object.fromEntries(kitLayout(opts).map(p => [p.id, p]));
  const standard = map(), compact = map({ preset: 'compact' });
  assert.ok(compact['tom-mid'].x - compact['tom-high'].x < standard['tom-mid'].x - standard['tom-high'].x);
  assert.ok(compact.kick.h < standard.kick.h);
  assert.deepEqual(Object.keys(compact), Object.keys(standard));
});

test('hidden pieces are absent from hit tests; required lesson pieces remain playable', () => {
  const box = { x: 5, y: 9, w: 560, h: 400 }, opts = { hiddenPieces: ['ride'] };
  const ride = kitRegions(box).find(p => p.id === 'ride');
  assert.equal(pieceAt(ride.cx, ride.cy, box, opts), null);
  assert.ok(!kitLayout(opts).some(p => p.id === 'ride'));
  assert.equal(pieceAt(ride.cx, ride.cy, box, opts, ['ride']), 'ride');
});

test('every visible piece remains hittable for both presets and handednesses', () => {
  const box = { x: 0, y: 0, w: 320, h: 200 };
  for (const preset of ['standard', 'compact']) for (const leftHanded of [false, true]) {
    const opts = { preset, leftHanded, hiddenPieces: ['crash'] };
    for (const r of kitRegions(box, opts)) assert.equal(pieceAt(r.cx, r.cy, box, opts), r.id);
  }
});

test('profile restore keeps valid kit preferences and drops malformed fields', () => {
  const deps = { MODS: { kbd: {} }, MOD_IDS: ['kbd'], WIND_KINDS: {}, VOICE_KINDS: {}, LOCALES: [], NOTATE_MOD_IDS: [], sanitizeModel: x => x, sanitizePanelData: () => ({}), skillMap: {} };
  const run = kit => sanitizeDB({ prefs: { kit } }, 0, 0, deps).prefs.kit;
  const prefs = { preset: 'compact', leftHanded: true, hiddenPieces: ['ride', 'crash'] };
  assert.deepEqual(run(JSON.parse(JSON.stringify(prefs))), prefs);
  assert.deepEqual(run({ preset: 'constructor', leftHanded: 'yes', hiddenPieces: ['ride', 'ride', '__proto__', 3] }), { preset: 'standard', leftHanded: false, hiddenPieces: ['ride'] });
  for (const bad of [null, 1, 'compact', [], undefined]) assert.deepEqual(run(bad), { preset: 'standard', leftHanded: false, hiddenPieces: [] });
});

test('How to play and Songs use the same saved kit layout, including the selected hidden target', () => {
  const kit = { preset: 'compact', leftHanded: true, hiddenPieces: ['ride', 'crash'] };
  const setup = instrumentSetup(drumKit, { prefs: { kit } });
  assert.deepEqual(setup.kit, kit);
  const how = computeHow(drumKit, 51, setup);
  assert.deepEqual(how.layout, kitLayout(kit, ['ride']));
  assert.ok(how.layout.some(p => p.id === 'ride'));
  assert.ok(!how.layout.some(p => p.id === 'crash'));
  assert.match(how.description, /on your left/);
});

test('placements keep valid offsets, drop out-of-frame or unknown ones, and are omitted when empty', () => {
  const ok = { snare: { x: 0.5, y: 0.5, scale: 1.2 }, ride: { x: 1.3, y: 0.2, scale: 1 } };
  assert.deepEqual(sanitizeKitPrefs({ placements: JSON.parse(JSON.stringify(ok)) }).placements, ok);
  const bad = sanitizeKitPrefs({ placements: { snare: { x: 2.5, y: 0.5 }, kick: { x: 0.5, y: -0.1 }, crash: { x: 'a', y: 0.3 }, __proto__: { x: 0.5, y: 0.5 }, constructor: { x: 0.5, y: 0.5 }, nope: { x: 0.5, y: 0.5 }, ride: { x: 0.9, y: 0.4, scale: 40 }, 'tom-mid': { x: 0.9, y: 0.4 }, 'tom-high': null } });
  assert.deepEqual(bad.placements, { ride: { x: 0.9, y: 0.4, scale: 1.6 }, 'tom-mid': { x: 0.9, y: 0.4, scale: 1 } });
  for (const raw of [{}, { placements: {} }, { placements: [] }, { placements: 'x' }, { placements: { snare: { x: 9, y: 9 } } }]) assert.equal('placements' in sanitizeKitPrefs(raw), false);
});

test('a placed piece moves and resizes in the layout, mirrors with left-handed, and the hit test follows it', () => {
  const placements = { snare: { x: 0.3, y: 0.4, scale: 1.5 } };
  const find = (opts, id = 'snare') => kitLayout(opts).find(p => p.id === id);
  assert.deepEqual([find({ placements }).x, find({ placements }).y], [0.3, 0.4]);
  assert.ok(Math.abs(find({ placements }).r - find({}).r * 1.5) < 1e-9);
  assert.ok(Math.abs(find({ placements, leftHanded: true }).x - (KIT_ASPECT - 0.3)) < 1e-9);
  const kick = find({ placements: { kick: { x: 0.7, y: 0.7, scale: 0.8 } } }, 'kick');
  assert.ok(Math.abs(kick.w - find({}, 'kick').w * 0.8) < 1e-9 && Math.abs(kick.h - find({}, 'kick').h * 0.8) < 1e-9);
  const box = { x: 0, y: 0, w: 560, h: 400 }, opts = { placements };
  const moved = kitRegions(box, opts).find(r => r.id === 'snare'), home = kitRegions(box).find(r => r.id === 'snare');
  assert.equal(pieceAt(moved.cx, moved.cy, box, opts), 'snare');
  assert.notEqual(pieceAt(home.cx, home.cy, box, opts), 'snare');
});

test('profile restore keeps valid placements and drops bad ones', () => {
  const deps = { MODS: { kbd: {} }, MOD_IDS: ['kbd'], WIND_KINDS: {}, VOICE_KINDS: {}, LOCALES: [], NOTATE_MOD_IDS: [], sanitizeModel: x => x, sanitizePanelData: () => ({}), skillMap: {} };
  const run = kit => sanitizeDB({ prefs: { kit } }, 0, 0, deps).prefs.kit;
  const placements = { snare: { x: 0.5, y: 0.5, scale: 1 } };
  assert.deepEqual(run({ placements: JSON.parse(JSON.stringify(placements)) }).placements, placements);
  assert.equal('placements' in run({ placements: { snare: { x: 5, y: 5 } } }), false);
});

test('a saved pad list counts only with the current learn stamp; older or unstamped lists and their flags are dropped', () => {
  const flags = { hatShared: { 'K': 42 }, cc4Only: { 'K': true } };
  const old = sanitizeKitPrefs({ preset: 'compact', placements: { kick: { x: 0.5, y: 0.5, scale: 1 } }, midiMaps: { K: { 38: 'tom-high', 48: 'ride', 42: 'hihat-closed' } }, ...flags });
  assert.deepEqual(Object.keys(old).sort(), ['hiddenPieces', 'leftHanded', 'placements', 'preset']);
  assert.equal(sanitizeKitPrefs({ midiMaps: { K: { 38: 'snare' } }, learnVersion: LEARN_VERSION - 1 }).midiMaps, undefined);
  const kept = sanitizeKitPrefs({ midiMaps: { K: { 38: 'snare', 42: 'hihat-closed' } }, ...flags, learnVersion: LEARN_VERSION });
  assert.deepEqual(kept.midiMaps, { K: { 38: 'snare', 42: 'hihat-closed' } });
  assert.equal(kept.learnVersion, LEARN_VERSION);
  assert.deepEqual(kept.cc4Only, { K: true });
  assert.equal(sanitizeKitPrefs({ learnVersion: LEARN_VERSION }).learnVersion, undefined, 'a stamp never exists without a list');
  assert.deepEqual(learnPad({ 38: 'snare' }, 'ride', 48), { 38: 'snare', 48: 'ride' });
});

// Fix pass 2, item 14: a layout row may say what kind of kit it is. Picking the electronic layout
// sets the kit type to Electronic (one choice, not two); an acoustic layout forces nothing, so a
// learner who said Electronic keeps it.
test('picking a layout: the electronic one sets the kit type, an acoustic one leaves it alone', async () => {
  const { KIT_PRESETS, presetChoice } = await import('../../src/instruments/how/kit-presets.js');
  assert.equal(KIT_PRESETS['electronic-4-3'].type, 'electronic');
  // Changed 21 Dec 2026 (screen fixes C3): "Compact electronic kit" is an electronic kit too, so picking it sets the type.
  assert.deepEqual(Object.keys(KIT_PRESETS).filter((id) => KIT_PRESETS[id].type), ['compact', 'electronic-4-3'], 'the two electronic rows say a type');
  assert.deepEqual(presetChoice('electronic-4-3'), { preset: 'electronic-4-3', type: 'electronic' });
  assert.deepEqual(presetChoice('standard'), { preset: 'standard' });
  assert.deepEqual(presetChoice('compact'), { preset: 'compact', type: 'electronic' });
  assert.deepEqual(sanitizeKitPrefs({ type: 'electronic', ...presetChoice('standard') }), { preset: 'standard', leftHanded: false, hiddenPieces: [], type: 'electronic' });
});

// #638: a MIDI port is a drum kit (so Songs stops counting the microphone's
// unnamed onsets as hits) only when its pads were learned (Hit each pad saves a
// list per device name) or it has sent a note on the GM drum channel (10). A
// MIDI keyboard beside an acoustic kit is not one.
test('a connected MIDI port counts as a drum kit only when learned or heard on channel 10', () => {
  const kit = { midiMaps: { 'Roland TD-07': { 38: 'snare' } }, learnVersion: LEARN_VERSION };
  assert.equal(isMidiKit(kit, { name: 'Roland TD-07', drumChannel: false }), true, 'learned by name');
  assert.equal(isMidiKit(kit, { name: '  Roland TD-07  ', drumChannel: false }), true, 'names are trimmed as when learned');
  assert.equal(isMidiKit(kit, { name: 'Digital Piano', drumChannel: false }), false, 'a keyboard with no learned pads');
  assert.equal(isMidiKit(kit, { name: 'Digital Piano', drumChannel: true }), true, 'it sent a drum-channel note');
  assert.equal(isMidiKit(undefined, { name: 'Roland TD-07' }), false);
  assert.equal(isMidiKit({ midiMaps: { __proto__: null } }, { name: '__proto__' }), false);
  assert.equal(isMidiKit(kit, null), false);
});
