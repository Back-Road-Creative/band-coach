// The development suite outgrew one CI job: 17m41s on 2026-10-20, 26.4 min on
// 2026-12-20 (run 50665091205), against a 30-minute limit. build/ci-plan.mjs now
// splits the development files across parallel jobs by the seconds each file
// took in CI (tests/ci-timings.json). These tests hold the split to two things:
// every file runs exactly once, and the measured split fits each job's budget.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEVELOPMENT_SHARDS, LANE_TIMEOUT, SETUP_SECONDS, developmentFiles, shardFiles, shardManifest, planLanes, planSelection,
} from '../../build/ci-plan.mjs';

const timings = JSON.parse(readFileSync(new URL('../ci-timings.json', import.meta.url), 'utf8'));
const all = ['test:root', 'test:build', 'test:char', 'test:unit'];

test('every development file runs in exactly one shard', () => {
  const files = developmentFiles(all);
  assert.ok(files.length > 500, `found only ${files.length} development files`);
  assert.ok(files.every((f) => /^tests\/(?:[^/]+|build\/[^/]+|characterization\/[^/]+|unit\/[^/]+|unit\/notation\/[^/]+)\.test\.mjs$/.test(f)), 'only the four development families');
  assert.ok(!files.some((f) => f.startsWith('tests/release/')), 'release acceptance has its own job');
  const shards = shardFiles(files, timings.seconds, DEVELOPMENT_SHARDS);
  assert.equal(shards.length, DEVELOPMENT_SHARDS);
  const ran = shards.flatMap((s) => s.files);
  assert.equal(ran.length, files.length, 'no file runs twice');
  assert.deepEqual([...ran].sort(), [...files].sort(), 'no file is left out');
  for (const s of shards) assert.ok(s.files.length > 0, `shard ${s.index} is empty`);
});

test('the split is by the numbers: longest file first, each to the lightest shard', () => {
  const seconds = { a: 10, b: 9, c: 5, d: 4, e: 1 };
  const shards = shardFiles(['e', 'd', 'c', 'b', 'a'], seconds, 2);
  assert.deepEqual(shards.map((s) => s.files), [['a', 'd', 'e'], ['b', 'c']], 'each shard starts its longest file first');
  assert.deepEqual(shards.map((s) => s.seconds), [15, 14]);
  assert.deepEqual(shards.map((s) => s.index), [1, 2]);
  assert.deepEqual(shardFiles(['a', 'b', 'c', 'd', 'e'], seconds, 2), shards, 'input order does not matter');
});

test('a file with no measurement is estimated at the mean of the measured ones', () => {
  const shards = shardFiles(['new', 'a', 'b'], { a: 10, b: 2 }, 2);
  assert.deepEqual(shards.map((s) => s.files), [['a'], ['new', 'b']]);
  assert.deepEqual(shards.map((s) => s.seconds), [10, 8]);
});

test('the measured split keeps every development job under 15 minutes and inside its time alarm', () => {
  const shards = shardFiles(developmentFiles(all), timings.seconds, DEVELOPMENT_SHARDS);
  const concurrency = timings.measured.testConcurrency;
  for (const s of shards) {
    const minutes = (s.seconds / concurrency + SETUP_SECONDS) / 60;
    assert.ok(minutes < 15, `development-${s.index} is estimated at ${minutes.toFixed(1)} min; add a shard (DEVELOPMENT_SHARDS) or speed up its files`);
    assert.ok(minutes < 0.8 * LANE_TIMEOUT.development, `development-${s.index} would trip its 80% time alarm`);
  }
  // No single file may be longer than a job can hold, or no split helps.
  const longest = Math.max(...Object.values(timings.seconds));
  assert.ok(longest / 60 < 0.8 * LANE_TIMEOUT.development);
});

test('the timings name real files and record where they were measured', () => {
  const files = new Set(developmentFiles(all));
  const stale = Object.keys(timings.seconds).filter((f) => !files.has(f));
  assert.deepEqual(stale, [], 'drop timings of files that no longer exist');
  for (const key of ['run', 'commit', 'date', 'testConcurrency']) assert.ok(timings.measured[key], `measured.${key}`);
  assert.ok(Object.values(timings.seconds).every((s) => typeof s === 'number' && s >= 0));
});

test('a shard manifest fingerprints exactly the files it ran, in any order', () => {
  const m = shardManifest(2, 3, ['b', 'a']);
  assert.deepEqual({ ...m, sha256: undefined }, { index: 2, of: 3, count: 2, sha256: undefined });
  assert.match(m.sha256, /^[0-9a-f]{64}$/);
  assert.equal(shardManifest(2, 3, ['a', 'b']).sha256, m.sha256);
  assert.notEqual(shardManifest(2, 3, ['a']).sha256, m.sha256);
});

test('lanes: one per development shard plus release, never more shards than files', () => {
  const full = planLanes(planSelection(['test:all']), developmentFiles(all));
  assert.equal(full.shards, DEVELOPMENT_SHARDS);
  assert.deepEqual(full.lanes.map((l) => l.name), [...Array.from({ length: DEVELOPMENT_SHARDS }, (_, i) => `development-${i + 1}`), 'release']);
  for (const l of full.lanes) assert.equal(l.timeout, LANE_TIMEOUT[l.lane]);
  const root = planLanes(planSelection(['test:root']), developmentFiles(['test:root']));
  assert.equal(root.shards, Math.min(DEVELOPMENT_SHARDS, developmentFiles(['test:root']).length));
  assert.deepEqual(root.lanes.map((l) => l.lane), Array(root.shards).fill('development'));
  const rel = planLanes(planSelection(['test:release']), []);
  assert.equal(rel.shards, 0);
  assert.deepEqual(rel.lanes.map((l) => l.name), ['release']);
});
