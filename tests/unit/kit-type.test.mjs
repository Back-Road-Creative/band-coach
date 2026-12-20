// Part D of the play-view plan: kit type (acoustic or electronic), layouts as one data table, and help
// words that fit the kit type. The acoustic words are settled and must not change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitLayout, kitRegions, pieceAt, describeHit, KIT_ASPECT } from '../../src/instruments/how/drum-kit.js';
import { KIT_PRESETS, sanitizeKitPrefs } from '../../src/instruments/how/kit-presets.js';
import { PIECES } from '../../src/instruments/drum-kit.js';
import { sanitizeDB } from '../../src/core/sanitize-db.js';
import { exportProgress, importProgress } from '../../src/core/progress-file.js';
import { en, es, t, setLocale } from '../../src/core/i18n.js';

const IDS = PIECES.map(p => p.id);
const EKIT = 'electronic-4-3';
const at = opts => Object.fromEntries(kitLayout(opts).map(p => [p.id, p]));

test('the presets are one data table: standard, compact and the 4-drum 3-cymbal electronic kit, each named in both languages', () => {
  assert.deepEqual(Object.keys(KIT_PRESETS), ['standard', 'compact', EKIT]);
  for (const id of Object.keys(KIT_PRESETS)) {
    assert.equal(typeof en['kit.' + id], 'string', id + ' has an English name');
    assert.equal(typeof es['kit.' + id], 'string', id + ' has a Spanish name');
    for (const pid of Object.keys(KIT_PRESETS[id].pieces || {})) assert.ok(IDS.includes(pid), id + ': ' + pid + ' is a real piece');
  }
  assert.equal(en['kit.' + EKIT], '4 drums, 3 cymbals (electronic)');
});

test('Standard and Compact keep exactly the layouts existing users have', () => {
  const standard = at(), compact = at({ preset: 'compact' });
  assert.deepEqual(KIT_PRESETS.standard.pieces || {}, {});
  for (const id of IDS) for (const k of ['x', 'y', 'r', 'w', 'h']) {
    const want = { 'tom-high': { x: 0.59, r: 0.10 }, 'tom-mid': { x: 0.81, r: 0.10 }, kick: { y: 0.77, w: 0.18, h: 0.30 } }[id];
    assert.equal(compact[id][k], want && want[k] !== undefined ? want[k] : standard[id][k], 'compact ' + id + '.' + k);
  }
  assert.deepEqual([standard.snare.x, standard.snare.y, standard.snare.r, standard.ride.r], [0.465, 0.66, 0.135, 0.16]);
});

test('the electronic preset matches the kit: snare front left, toms top centre, floor tom right, hi-hat left, crash top left, ride right, kick centre bottom', () => {
  const k = at({ preset: EKIT });
  assert.deepEqual(Object.keys(k).sort(), [...IDS].sort());
  for (const p of Object.values(k)) {
    const rx = p.r !== undefined ? p.r : p.w / 2, ry = p.r !== undefined ? p.r : p.h / 2;
    assert.ok(p.x - rx >= 0 && p.x + rx <= KIT_ASPECT && p.y - ry >= 0 && p.y + ry <= 1, p.id + ' sits inside the frame');
  }
  assert.ok(k.snare.x < k.kick.x && k.snare.y > k['tom-high'].y, 'snare front left of the kick');
  assert.ok(k['tom-high'].x < k['tom-mid'].x && k['tom-high'].y === k['tom-mid'].y && k['tom-high'].y < 0.4, 'high and mid tom side by side at the top');
  assert.ok(Math.abs((k['tom-high'].x + k['tom-mid'].x) / 2 - k.kick.x) < 0.05, 'the rack toms are centred over the kick');
  assert.ok(k['tom-floor'].x > k.kick.x + k.kick.w / 2 && k['tom-floor'].x < k.ride.x, 'floor tom on the right');
  assert.ok(k['hihat-closed'].x < k.snare.x && k['hihat-pedal'].x === k['hihat-closed'].x && k['hihat-pedal'].y > k['hihat-closed'].y, 'hi-hat on the left with its pedal under it');
  assert.ok(k.crash.x < k['tom-high'].x && k.crash.y < k['tom-high'].y, 'crash up and to the left of the toms');
  assert.ok(k.ride.x > k['tom-mid'].x && k.ride.y < k['tom-floor'].y, 'ride on the right, set back');
  assert.ok(Math.abs(k.kick.x - KIT_ASPECT / 2) < 0.05 && k.kick.y > 0.65, 'kick centre bottom');
  assert.ok(k.kick.h < at().kick.h, 'a kick pad, not a bass drum');
  // Three 6" toms, one 8" snare, three 10" cymbals: same-size pieces are drawn the same size.
  assert.ok(k['tom-high'].r === k['tom-mid'].r && k['tom-mid'].r === k['tom-floor'].r && k['tom-high'].r < k.snare.r);
  assert.ok(k.crash.r === k.ride.r && k.ride.r === k['hihat-closed'].r && k.snare.r < k.crash.r);
});

test('every visible piece stays hittable for every preset, both hands', () => {
  const box = { x: 0, y: 0, w: 320, h: 200 };
  for (const preset of Object.keys(KIT_PRESETS)) for (const leftHanded of [false, true]) {
    const opts = { preset, leftHanded };
    const regions = kitRegions(box, opts);
    assert.equal(regions.length, IDS.length);
    for (const r of regions) assert.equal(pieceAt(r.cx, r.cy, box, opts), r.id, preset + '/' + leftHanded + ': ' + r.id);
  }
});

test('kit type and preset are sanitized: electronic is kept, anything else falls back without adding a field', () => {
  assert.deepEqual(sanitizeKitPrefs({ type: 'electronic', preset: EKIT }), { preset: EKIT, leftHanded: false, hiddenPieces: [], type: 'electronic' });
  for (const type of ['acoustic', 'Electronic', 1, null, {}, '__proto__']) assert.equal('type' in sanitizeKitPrefs({ type }), false, String(type));
  for (const preset of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'pads', 3]) assert.equal(sanitizeKitPrefs({ preset }).preset, 'standard', String(preset));
  assert.deepEqual(sanitizeKitPrefs(undefined), { preset: 'standard', leftHanded: false, hiddenPieces: [] }, 'a fresh profile is unchanged');
});

test('kit type and the new preset survive profile restore and a progress-file round trip', () => {
  const deps = { MODS: { kbd: {} }, MOD_IDS: ['kbd'], WIND_KINDS: {}, VOICE_KINDS: {}, LOCALES: [], NOTATE_MOD_IDS: [], sanitizeModel: x => x, sanitizePanelData: () => ({}), skillMap: {} };
  const kit = { preset: EKIT, leftHanded: false, hiddenPieces: [], type: 'electronic' };
  assert.deepEqual(sanitizeDB({ prefs: { kit: { ...kit } } }, 0, 0, deps).prefs.kit, kit);
  const db = { v: 1, mods: {}, sessions: [], prefs: { mod: 'drum-kit', kit }, custom: [] };
  const back = importProgress(JSON.stringify(exportProgress(db, { appVersion: '1', now: () => 1 })));
  assert.equal(back.ok, true);
  assert.deepEqual(back.db.prefs.kit, kit);
});

const sides = (lh) => ({ left: t('kit.side.' + (lh ? 'right' : 'left')), right: t('kit.side.' + (lh ? 'left' : 'right')) });

test('acoustic help words are exactly the settled ones, for every preset (compact keeps its kick pad line)', () => {
  for (const preset of Object.keys(KIT_PRESETS)) for (const type of [undefined, 'acoustic']) for (const lh of [false, true]) for (const id of IDS) {
    const key = id === 'kick' && preset !== 'standard' ? 'kit.desc.kick-compact' : 'kit.desc.' + id;
    assert.equal(describeHit(id, { preset, type, leftHanded: lh }), t(key, sides(lh)), preset + '/' + type + '/' + id);
  }
  assert.equal(describeHit('hihat-closed'), 'Hi-hat, closed: the pair of cymbals on your left, held shut with your left foot down on the pedal; tap the top cymbal with a stick (the right stick crosses over in a basic beat).');
});

test('electronic help words describe pads with pedals, and never a rim shot, a bell, a bass drum or a pair of cymbals', () => {
  for (const preset of Object.keys(KIT_PRESETS)) for (const lh of [false, true]) for (const id of IDS) {
    assert.equal(describeHit(id, { preset, type: 'electronic', leftHanded: lh }), t('kit.edesc.' + id, sides(lh)), preset + '/' + id);
  }
  for (const table of [en, es]) for (const id of IDS) {
    const s = table['kit.edesc.' + id];
    assert.equal(typeof s, 'string', id);
    assert.doesNotMatch(s, /\brim|\bbell|bass drum|pair of cymbals|aro|campana|par de platos|tambor grande/i, id);
  }
  for (const id of IDS) assert.notEqual(es['kit.edesc.' + id], en['kit.edesc.' + id], id + ' is translated');
  assert.match(en['kit.edesc.hihat-closed'], /pad/);
  assert.match(en['kit.edesc.hihat-closed'], /pedal/);
  assert.match(en['kit.edesc.kick'], /^Kick pad: .*pedal/);
  setLocale('es');
  try { assert.match(describeHit('kick', { type: 'electronic' }), /^Pad de bombo: /); } finally { setLocale('en'); }
});
