// Checks every link in the built site (dist/): each internal href must have a
// file, and each #fragment must match an id on the page it points at.
//
// check-links.mjs reads the MDX source, so it can't see links made by
// components, by src/navigation.ts, or to a heading that was since renamed.
// Needs a prerendered build: run `pnpm build` first.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (!existsSync(join(dist, '404.html'))) {
  console.error('✗ dist/ has no prerendered site to check — run `pnpm build` first');
  process.exit(1);
}

const isFile = (f) => existsSync(f) && statSync(f).isFile();
const pages = readdirSync(dist, { recursive: true })
  .map((f) => join(dist, String(f)))
  // Every doc is written twice (x.html and x/index.html); check one of them.
  .filter((f) => f.endsWith('.html') && !isFile(join(f.replace(/\.html$/, ''), 'index.html')));

const routeOf = (file) =>
  '/' +
  relative(dist, file)
    .replace(/\\/g, '/')
    .replace(/(^|\/)index\.html$/, '')
    .replace(/\.html$/, '');

/** The file a static host serves for a path, or undefined. */
const fileFor = (path) => {
  const base = join(dist, decodeURIComponent(path).replace(/\/$/, ''));
  return [base, join(base, 'index.html'), `${base}.html`].find(isFile);
};

const idCache = new Map();
const idsIn = (file) => {
  if (!idCache.has(file)) {
    const html = readFileSync(file, 'utf-8');
    idCache.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  }
  return idCache.get(file);
};

const broken = new Set();
for (const page of pages) {
  const from = routeOf(page);
  const html = readFileSync(page, 'utf-8').replace(/<(script|style)[\s\S]*?<\/\1>/g, '');
  for (const [, raw] of html.matchAll(/<(?:a|link)\b[^>]*?\shref="([^"]*)"/g)) {
    const href = raw.replace(/&amp;/g, '&').replace(/&#x27;/g, "'");
    if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue; // another site, mailto:, …
    const url = new URL(href, `http://site${from}`);
    const target = fileFor(url.pathname);
    if (!target) broken.add(`${from} → ${href} (no such page)`);
    else if (
      url.hash &&
      target.endsWith('.html') &&
      !idsIn(target).has(decodeURIComponent(url.hash.slice(1)))
    )
      broken.add(`${from} → ${href} (no such heading)`);
  }
}

if (broken.size > 0) {
  console.error(`✗ ${broken.size} broken link(s) in dist/:`);
  for (const b of broken) console.error(`  ${b}`);
  process.exit(1);
}
console.log(`✓ no broken links in the built site (${pages.length} pages checked)`);
