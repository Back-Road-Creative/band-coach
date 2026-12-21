// Checks on the GitHub Pages site pages.yml is about to publish (.github/workflows/pages.yml):
// the live copy at /band-coach/ and the preview of main at /band-coach/preview/.
//
//   node build/live-site.mjs check --site <dir> --asset <band-coach.html> --tag vX.Y.Z [--preview <dir>]
//     The live part is the release: index.html with the phone-copy additions taken back out is
//     byte for byte the release's published band-coach.html (the asset), version.json reads the
//     tag's version and sw.js caches under it. With --preview, that folder is a preview build.
//   node build/live-site.mjs same-as-live --site <dir> --tag vX.Y.Z [--url <live base URL>]
//     A push to main must not change the live site: the live site must read this release, and
//     every live file built here must equal the one served now. The served version.json (which
//     carries the release's own deploy time) is then kept as it is.
// Each prints ::error:: lines and exits 1 on a problem. tests/unit/live-site.test.mjs covers it.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appNames } from '../src/core/app-names.js';

export const LIVE_URL = 'https://back-road-creative.github.io/band-coach/';
// Every file the phone copy writes but version.json, which is checked on its own.
export const LIVE_FILES = ['index.html', 'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png'];
const LIVE_CACHE_PREFIX = appNames(false).cachePrefix;
const PREVIEW_CACHE_PREFIX = appNames(true).cachePrefix;

const CSP_META = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/;
const PWA_HEAD = /<link rel="manifest" href="\.\/manifest\.webmanifest"><meta name="theme-color" content="#[0-9a-fA-F]{6}"><link rel="apple-touch-icon" href="\.\/icon-192\.png">/;
const SW_SCRIPT_START = "<script>if ('serviceWorker' in navigator";

// Undoes build/pages.mjs's three additions to the release file (the CSP meta after the charset,
// the manifest/theme/icon tags before the document's own </head>, the worker registration before
// its own </body>). Throws when one is not where pages.mjs puts it.
export function releaseHtmlFromPagesIndex(indexHtml) {
  let html = indexHtml;
  const csp = CSP_META.exec(html);
  if (!csp || csp.index > html.indexOf('</head>')) throw new Error('index.html has no Content-Security-Policy meta in its own <head>');
  html = html.slice(0, csp.index) + html.slice(csp.index + csp[0].length);
  const head = PWA_HEAD.exec(html);
  if (!head || head.index + head[0].length !== html.indexOf('</head>')) throw new Error('index.html has no phone-copy tags just before its own </head>');
  html = html.slice(0, head.index) + html.slice(head.index + head[0].length);
  const bodyEnd = html.lastIndexOf('</body>');
  const start = html.lastIndexOf(SW_SCRIPT_START, bodyEnd);
  if (bodyEnd === -1 || start === -1) throw new Error('index.html has no service-worker registration before its own </body>');
  const script = html.slice(start, bodyEnd);
  if (!script.endsWith('</script>') || script.indexOf('<script', 1) !== -1) throw new Error('the service-worker registration is not the last thing before </body>');
  return html.slice(0, start) + html.slice(bodyEnd);
}

const versionOf = (tag) => { const m = /^v(\d+\.\d+\.\d+)$/.exec(String(tag)); return m ? m[1] : null; };
const read = (dir, f) => readFileSync(join(dir, f));

export function checkLiveSite({ siteDir, assetFile, tag }) {
  const problems = [];
  const version = versionOf(tag);
  if (!version) return [`${tag} is not a release tag (vX.Y.Z)`];
  for (const f of [...LIVE_FILES, 'version.json']) if (!existsSync(join(siteDir, f))) problems.push(`the live part has no ${f}`);
  if (problems.length) return problems;
  let v = null;
  try { v = JSON.parse(read(siteDir, 'version.json').toString('utf8')).version; } catch (e) { problems.push('version.json is not JSON'); }
  if (v !== null && v !== version) problems.push(`version.json reads ${v}, not ${version}`);
  if (!read(siteDir, 'sw.js').toString('utf8').includes(`const CACHE_NAME = ${JSON.stringify(LIVE_CACHE_PREFIX + version)};`)) problems.push(`sw.js does not cache under ${LIVE_CACHE_PREFIX + version}`);
  try {
    const release = Buffer.from(releaseHtmlFromPagesIndex(read(siteDir, 'index.html').toString('utf8')), 'utf8');
    if (!release.equals(readFileSync(assetFile))) problems.push(`index.html is not the published band-coach.html of ${tag} (with the phone-copy additions taken out it differs from ${assetFile})`);
  } catch (e) {
    problems.push('index.html: ' + e.message);
  }
  return problems;
}

export function checkPreview({ previewDir }) {
  const problems = [];
  for (const f of LIVE_FILES) if (!existsSync(join(previewDir, f))) problems.push(`the preview has no ${f}`);
  if (problems.length) return problems;
  if (!/<meta name="band-coach-preview" content="[0-9a-f]{7}">/.test(read(previewDir, 'index.html').toString('utf8'))) problems.push('the preview index.html has no band-coach-preview meta: it is not a preview build');
  if (existsSync(join(previewDir, 'version.json'))) problems.push('the preview has a version.json: only the live copy may answer the update check');
  const sw = read(previewDir, 'sw.js').toString('utf8').match(/const CACHE_NAME = (".*");/);
  if (!sw || !JSON.parse(sw[1]).startsWith(PREVIEW_CACHE_PREFIX)) problems.push(`the preview sw.js does not cache under ${PREVIEW_CACHE_PREFIX}: it could delete or be deleted with the live cache`);
  try { if (!/Preview/.test(JSON.parse(read(previewDir, 'manifest.webmanifest').toString('utf8')).name)) problems.push('the preview manifest is not named as the preview'); } catch (e) { problems.push('the preview manifest is not JSON'); }
  return problems;
}

async function getBytes(url, fetchImpl) {
  const res = await fetchImpl(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function sameAsLive({ siteDir, baseUrl = LIVE_URL, tag, attempts = 5, delayMs = 10000, fetchImpl = fetch }) {
  const version = versionOf(tag);
  if (!version) return { problems: [`${tag} is not a release tag (vX.Y.Z)`] };
  let live = null, lastError = null;
  for (let i = 0; i < attempts && !live; i++) {
    try {
      const files = {};
      for (const f of ['version.json', ...LIVE_FILES]) files[f] = await getBytes(new URL(f, baseUrl).href, fetchImpl);
      live = files;
    } catch (e) {
      lastError = e;
      if (i + 1 < attempts) await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  if (!live) return { problems: [`could not read the live site at ${baseUrl} (${lastError && lastError.message}); nothing is published over a site that cannot be compared`] };
  let liveVersion = null;
  try { liveVersion = JSON.parse(live['version.json'].toString('utf8')).version; } catch (e) { /* reported below */ }
  if (liveVersion !== version) {
    return { problems: [`the live site reads ${liveVersion}, but the latest release is ${tag}. A push to main never changes which release is live. To put ${tag} live, run pages on that tag (Actions, pages, Run workflow, choose the tag ${tag}); to keep ${liveVersion}, withdraw ${tag} first (docs/release-recovery.md).`] };
  }
  const problems = [];
  for (const f of LIVE_FILES) if (!read(siteDir, f).equals(live[f])) problems.push(`${f} differs from the live one: the rebuilt ${tag} is not what is live, so this push would change the live site`);
  if (!problems.length) writeFileSync(join(siteDir, 'version.json'), live['version.json']);
  return { problems };
}

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = args(process.argv.slice(2));
  let problems;
  if (a._[0] === 'check' && a.site && a.asset && a.tag) {
    problems = checkLiveSite({ siteDir: a.site, assetFile: a.asset, tag: a.tag });
    if (a.preview) problems.push(...checkPreview({ previewDir: a.preview }));
  } else if (a._[0] === 'same-as-live' && a.site && a.tag) {
    problems = (await sameAsLive({ siteDir: a.site, tag: a.tag, baseUrl: a.url || LIVE_URL })).problems;
  } else {
    console.error('usage: live-site.mjs check --site <dir> --asset <file> --tag vX.Y.Z [--preview <dir>]\n       live-site.mjs same-as-live --site <dir> --tag vX.Y.Z [--url <base>]');
    process.exit(2);
  }
  for (const p of problems) console.error('::error::' + p);
  if (!problems.length) console.log(`${a._[0]}: ok for ${a.tag}`);
  process.exit(problems.length ? 1 : 0);
}
