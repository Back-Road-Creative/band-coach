// Part A prevent test: only the cue list (src/song/cue-list.js) works out WHAT
// to play. A Songs view that picks its own target (from the arrangement's
// placements, every place a pitch can be played, a chord voicing search or a
// raw drum table) could disagree with the cue list and the judge, so it fails
// here. Each exception says why it picks no target.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const rel = (p) => relative(root, p).split('\\').join('/');

// module -> the exports that pick a target ('*' = all of them)
const GUARDED = {
  'src/song/arrange/index.js': ['*'],
  'src/instruments/how/fretboard.js': ['positionsFor'],
  'src/core/theory/chords.js': ['voicingsOnFretboard'],
  'src/instruments/drum-kit.js': ['*'],
  'src/core/drum-table.js': ['*'],
  'src/notation/percussion.js': ['PERCUSSION_SLOTS'],
};
// file -> module -> names allowed, with the reason
const ALLOW = {
  'src/ui/songs.js': {
    'src/song/arrange/index.js': { names: ['arrangeFor', 'songForArrangement'], why: 'builds the arrangement the cue list reads; picks no target itself' },
    'src/instruments/drum-kit.js': { names: ['pieceForMidi'], why: 'names the drum a PLAYED note came from (input), not the drum to play' },
  },
  'src/ui/songs/practice.js': {
    'src/core/drum-table.js': { names: ['DRUMS'], why: 'the judge\'s own lenient rule for drums a microphone cannot name; the cue list\'s accepts are tested equal to it' },
  },
  // Practice (the trainer) builds its own exercises, not songs, so it has no
  // cue list; it reads the same tables the cue list reads (Part E).
  'src/app.js': {
    'src/instruments/drum-kit.js': {
      names: ['pieceForMidi', 'padBleeds', 'kitRepeatStep', 'kitRepeatFor', 'KIT_MAX_TRIES'],
      why: 'input and repeat rules only: which drum a PLAYED note came from, whether a hit is a neighbouring pad\'s bleed, and the repeat-a-failed-bar rule; none picks a drum to play',
    },
    'src/core/drum-table.js': {
      names: ['DRUM', 'DRUMS', 'MIC_KINDS'],
      why: 'the trainer\'s own bars name, key and judge their drums from the one drum table the cue list reads (names, computer keys, what a microphone can name)',
    },
  },
};

// Practice may not work out a string or a fret itself: string numbers, the
// left-handed row and a string item's note come from src/core/strings.js.
const OWN_STRING_MATHS = [
  [/tuning\[\s*\w+\s*-\s*\w+\s*\]/, 'indexes a tuning by its own string arithmetic'],
  [/\bns\s*\+\s*1\s*-\s*s\b/, 'mirrors the strings by its own arithmetic'],
];
const ownStringMaths = (file, src) => OWN_STRING_MATHS.filter(([re]) => re.test(src.replace(/\/\/.*$/gm, ''))).map(([, what]) => `${file} ${what}`);

function guardedImports(file, src) {
  const hits = [];
  for (const m of src.matchAll(/(?:import|export)\s+(?:([\w*{}\s,]+?)\s+from\s+)?['"](\.[^'"]+)['"]/g)) {
    const target = rel(resolve(dirname(join(root, file)), m[2]));
    const rule = GUARDED[target];
    if (!rule) continue;
    const clause = m[1] || '';
    const names = /\*\s+as/.test(clause) ? ['*'] : (clause.match(/\{([^}]*)\}/) || [, ''])[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    if (/^\s*\w+\s*(,|$)/.test(clause)) names.push('default');
    const allow = (ALLOW[file] || {})[target];
    for (const name of names.length ? names : ['(side effect)']) {
      if (rule[0] !== '*' && !rule.includes(name) && name !== '*') continue;
      if (allow && allow.names.includes(name)) continue;
      hits.push(`${file} imports ${name} from ${target}`);
    }
  }
  if (/\.placements\b/.test(src.replace(/\/\/.*$/gm, ''))) hits.push(`${file} reads arrangement placements`);
  return hits;
}

function songsFiles() {
  const dir = join(root, 'src/ui/songs');
  return ['src/ui/songs.js', ...readdirSync(dir).filter((n) => n.endsWith('.js')).map((n) => 'src/ui/songs/' + n)];
}

test('the scan sees imports and placements (a scan that finds nothing proves nothing)', () => {
  assert.deepEqual(guardedImports('src/ui/songs/x.js', "import { positionsFor } from '../../instruments/how/fretboard.js';"), ['src/ui/songs/x.js imports positionsFor from src/instruments/how/fretboard.js']);
  assert.deepEqual(guardedImports('src/ui/songs/x.js', "import * as kit from '../../instruments/drum-kit.js';"), ['src/ui/songs/x.js imports * from src/instruments/drum-kit.js']);
  assert.deepEqual(guardedImports('src/ui/songs/x.js', 'const p = arrangement.placements.get(0);'), ['src/ui/songs/x.js reads arrangement placements']);
  assert.deepEqual(guardedImports('src/ui/songs/x.js', "import { chord } from '../../core/theory/chords.js';"), [], 'building a chord is not picking where to play it');
  assert.equal(guardedImports('src/ui/songs.js', readFileSync(join(root, 'src/ui/songs.js'), 'utf8')).length, 0);
  assert.ok(songsFiles().length > 10);
});

test('no Songs view works out its own target: only the cue list may', () => {
  const hits = songsFiles().flatMap((f) => guardedImports(f, readFileSync(join(root, f), 'utf8')));
  assert.deepEqual(hits, []);
});

test('Practice (src/app.js) works out no target of its own: only the listed table reads, and no string arithmetic', () => {
  assert.deepEqual(ownStringMaths('x.js', 'const m = M.tuning[ns - s] + f;'), ['x.js indexes a tuning by its own string arithmetic'], 'the string check sees the old arithmetic');
  assert.deepEqual(guardedImports('src/app.js', "import { positionsFor } from './instruments/how/fretboard.js';"), ['src/app.js imports positionsFor from src/instruments/how/fretboard.js'], 'the scan resolves app.js paths');
  const src = readFileSync(join(root, 'src/app.js'), 'utf8');
  assert.deepEqual([...guardedImports('src/app.js', src), ...ownStringMaths('src/app.js', src)], []);
});

test('every exception still matches a real import (a stale exception must go)', () => {
  for (const [file, mods] of Object.entries(ALLOW)) {
    const src = readFileSync(join(root, file), 'utf8');
    for (const [mod, { names, why }] of Object.entries(mods)) {
      assert.ok(why.length > 20, 'each exception gives its reason');
      for (const name of names) assert.match(src, new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '[./]+${mod.replace(/^src\//, '')}'`), `${file}: ${name} from ${mod}`);
    }
  }
});
