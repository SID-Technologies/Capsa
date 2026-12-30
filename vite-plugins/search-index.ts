import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve, sep } from 'node:path';
import GithubSlugger from 'github-slugger';
import matter from 'gray-matter';
import type { Plugin, ResolvedConfig } from 'vite';

import { navigation } from '../src/navigation';
import { lastCommitDates } from './git-dates';
import { checkNavigation } from './nav-check';
import type { NavProblems } from './nav-check';
import { escapeHtml, pageHtml, withMarkdownLink } from './page-html';
import type { ManifestEntry } from './page-html';

// Build-time docs index. Walks the content/ tree and emits two files:
//   • search-index.json  — full records (headings + body) for in-memory search
//   • docs-manifest.json — slim records for nav, SEO meta, and the sitemap
// Both are kept fresh on content edits during dev.
//
// It also owns the static HTML head: __CAPSA_*__ placeholders in index.html
// are filled from VITE_SITE_* env vars (dev + build), and on build every doc
// route gets its own dist/docs/<slug>/index.html with the page's real title,
// description, and OpenGraph tags. Link-preview bots don't execute JS, so
// per-route head tags are what make shared docs links unfurl correctly —
// static hosts (Cloudflare Pages, nginx) serve the per-route file when
// present.
//
// Every page is also published as Markdown at its URL plus .md, for the "Copy
// page" action and for AI agents (llms.txt links to these copies).
//
// Frontmatter (gray-matter) supplies optional title/description/order/hidden/
// product. Heading ids use github-slugger — the same lib rehype-slug uses — so
// search-result deep links land on the real rendered anchors.

export interface SearchHeading {
  text: string;
  id: string;
}

export type { ManifestEntry };

export interface SearchEntry extends ManifestEntry {
  headings: SearchHeading[];
  excerpt: string;
  body: string; // lowercased plain text, for body matching
  hidden: boolean;
}

interface Options {
  contentDir: string;
  outFile: string; // search-index.json
  manifestFile: string; // docs-manifest.json
  sitemapFile?: string; // sitemap.xml (public deploys)
  siteUrl?: string; // base URL for sitemap + llms entries
  llmsFile?: string; // llms.txt (curated index for AI agents)
  llmsFullFile?: string; // llms-full.txt (concatenated content)
  pagesDir?: string; // per-page raw markdown, served at /docs/<slug>.md
  rssFile?: string; // feed.xml — RSS of dated changelog entries (public deploys)
  siteTitle?: string;
}

// Pure helpers below are exported for unit testing (see search-index.test.ts).
export function titleFromFilename(filename: string): string {
  return filename
    .replace(/\.mdx?$/, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.mdx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

// Reduce markdown/MDX to plain text for indexing: drop fenced code, inline
// code, images, link syntax, headings markers, emphasis, blockquotes, tables.
export function toPlainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ') // fenced code blocks
    .replace(/`[^`]*`/g, ' ') // inline code
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links → text
    .replace(/^#{1,6}\s+/gm, '') // heading markers
    .replace(/^[>\-*+|]\s?/gm, ' ') // blockquote/list/table markers
    .replace(/[*_~]/g, '') // emphasis
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractHeadings(md: string): SearchHeading[] {
  // Skip fenced code so "# comment" lines inside code don't become headings.
  const noFence = md.replace(/```[\s\S]*?```/g, '');
  const slugger = new GithubSlugger();
  const headings: SearchHeading[] = [];
  const re = /^(#{2,3})\s+(.+)$/gm; // h2/h3 mirror the on-page TOC
  let m: RegExpExecArray | null;
  while ((m = re.exec(noFence)) !== null) {
    const text = m[2].replace(/[*_`~]/g, '').trim();
    headings.push({ text, id: slugger.slug(text) });
  }
  return headings;
}

// First real prose paragraph — skips the H1/title, headings, code, tables.
export function extractExcerpt(raw: string): string {
  const noFence = raw.replace(/```[\s\S]*?```/g, '');
  for (const block of noFence.split(/\n\s*\n/)) {
    const line = block.trim();
    if (!line) continue;
    if (line.startsWith('#') || line.startsWith('|') || line.startsWith('>')) continue;
    return toPlainText(line).slice(0, 200);
  }
  return '';
}

// Parse one doc's raw file content into a SearchEntry, given its path relative
// to contentDir (POSIX separators). Pure — split from buildEntry's disk read so
// slug/category/date/default logic can be unit tested without touching the fs.
export function parseEntry(rel: string, raw: string): SearchEntry {
  const { data: fm, content } = matter(raw);
  const slug = rel.replace(/\.mdx?$/, '');
  const parts = slug.split('/');
  const category = parts.length > 1 ? parts[0] : 'general';
  const filename = parts[parts.length - 1];

  const description = typeof fm.description === 'string' ? fm.description : extractExcerpt(content);

  // gray-matter parses unquoted YAML dates into Date objects — normalize both
  // forms to ISO YYYY-MM-DD.
  const date =
    typeof fm.date === 'string'
      ? fm.date
      : fm.date instanceof Date
        ? fm.date.toISOString().slice(0, 10)
        : undefined;

  return {
    slug,
    title: typeof fm.title === 'string' ? fm.title : titleFromFilename(filename),
    category,
    description,
    order: typeof fm.order === 'number' ? fm.order : Number.MAX_SAFE_INTEGER,
    product: typeof fm.product === 'string' ? fm.product : category,
    date,
    hidden: fm.hidden === true,
    headings: extractHeadings(content),
    excerpt: extractExcerpt(content),
    body: toPlainText(content).toLowerCase(),
  };
}

function buildEntry(contentDir: string, file: string): SearchEntry {
  const raw = readFileSync(file, 'utf-8');
  const rel = relative(contentDir, file).replace(/\\/g, '/');
  return parseEntry(rel, raw);
}

export interface SitemapPage {
  path: string; // "/", "/docs/guides/theming"
  lastmod?: string; // left out when unknown — a wrong date is worse than none
}

export function buildSitemapXml(siteUrl: string, pages: SitemapPage[]): string {
  const base = siteUrl.replace(/\/$/, '');
  const urls = pages
    .map(
      ({ path, lastmod }) =>
        `  <url><loc>${base}${path}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** The landing page, the docs index, the changelog listing, then every doc. */
export function sitemapPages(visible: ManifestEntry[], home?: { updated?: string }): SitemapPage[] {
  const changelog = visible.filter((e) => e.category === 'changelog');
  const newest = (entries: ManifestEntry[]) =>
    entries
      .map((e) => e.updated ?? '')
      .sort()
      .pop() || undefined;
  return [
    ...(home ? [{ path: '/', lastmod: home.updated }] : []),
    { path: '/docs', lastmod: newest(visible) },
    ...(changelog.length > 0 ? [{ path: '/docs/changelog', lastmod: newest(changelog) }] : []),
    ...visible.map((e) => ({ path: `/docs/${e.slug}`, lastmod: e.updated })),
  ];
}

// RSS 2.0 feed of dated changelog entries (newest first). Emitted only on
// public deploys (needs absolute URLs, like the sitemap). Whether the last
// generate() emitted a feed is tracked so transformIndexHtml can advertise it.
let rssEmitted = false;
export const hasRss = () => rssEmitted;

export function buildRssXml(siteUrl: string, siteTitle: string, entries: SearchEntry[]): string {
  const base = siteUrl.replace(/\/$/, '');
  const items = entries
    .map(
      (e) =>
        `    <item>\n` +
        `      <title>${escapeHtml(e.title)}</title>\n` +
        `      <link>${base}/docs/${e.slug}</link>\n` +
        `      <guid>${base}/docs/${e.slug}</guid>\n` +
        `      <pubDate>${new Date(`${e.date}T00:00:00Z`).toUTCString()}</pubDate>\n` +
        `      <description>${escapeHtml(e.description)}</description>\n` +
        `    </item>`,
    )
    .join('\n');
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0">\n` +
    `  <channel>\n` +
    `    <title>${escapeHtml(siteTitle)} Changelog</title>\n` +
    `    <link>${base}/docs/changelog</link>\n` +
    `    <description>${escapeHtml(`Release notes and updates for ${siteTitle}.`)}</description>\n` +
    `${items}\n` +
    `  </channel>\n` +
    `</rss>\n`
  );
}

function writeRss(rssFile: string, siteUrl: string, siteTitle: string, entries: SearchEntry[]): void {
  mkdirSync(dirname(rssFile), { recursive: true });
  writeFileSync(rssFile, buildRssXml(siteUrl, siteTitle, entries), 'utf-8');
}

// llms.txt — a curated, link-first index for AI coding assistants (the emerging
// standard shipped by Anthropic, Vercel, etc.). llms-full.txt concatenates the
// actual prose for agents that want the whole corpus in one fetch.
function writeLlms(opts: Options, visible: SearchEntry[]): void {
  const { contentDir, siteUrl, siteTitle = 'Documentation', llmsFile, llmsFullFile } = opts;
  const base = siteUrl ? siteUrl.replace(/\/$/, '') : '';
  const url = (slug: string) => `${base}/docs/${slug}`;

  // Group by category, preserving the manifest's (order, title) sort.
  const byCat = new Map<string, SearchEntry[]>();
  for (const e of visible) {
    if (!byCat.has(e.category)) byCat.set(e.category, []);
    byCat.get(e.category)!.push(e);
  }

  if (llmsFile) {
    const lines: string[] = [`# ${siteTitle}`, '', `> Developer documentation. ${visible.length} pages.`, ''];
    for (const [cat, entries] of byCat) {
      lines.push(`## ${titleFromFilename(cat)}`, '');
      for (const e of entries) {
        lines.push(`- [${e.title}](${url(e.slug)}.md)${e.description ? `: ${e.description}` : ''}`);
      }
      lines.push('');
    }
    mkdirSync(dirname(llmsFile), { recursive: true });
    writeFileSync(llmsFile, lines.join('\n'), 'utf-8');
  }

  if (llmsFullFile) {
    const parts: string[] = [`# ${siteTitle}`, ''];
    for (const e of visible) {
      let body = '';
      try {
        body = matter(readFileSync(join(contentDir, `${e.slug}.mdx`), 'utf-8')).content.trim();
      } catch {
        /* skip unreadable */
      }
      parts.push(`---`, `URL: ${url(e.slug)}`, '', body, '');
    }
    mkdirSync(dirname(llmsFullFile), { recursive: true });
    writeFileSync(llmsFullFile, parts.join('\n'), 'utf-8');
  }
}

function generate(opts: Options): { count: number; nav: NavProblems } {
  const { contentDir, outFile, manifestFile, sitemapFile, siteUrl } = opts;
  const dates = lastCommitDates(contentDir);
  const all = walk(contentDir).map((f) => ({
    ...buildEntry(contentDir, f),
    updated: dates.get(relative(contentDir, f).replace(/\\/g, '/')),
  }));
  // content/home.mdx is the reserved landing page (rendered at `/`, see
  // src/App.tsx) — it is NOT a doc: exclude it from search, the manifest,
  // llms.txt, per-page md, and /docs/* routes. Drafts (hidden: true) are
  // excluded from search and nav alike.
  const home = all.find((e) => e.slug === 'home');
  const visible = all.filter((e) => !e.hidden && e.slug !== 'home');
  visible.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(visible), 'utf-8');

  // Slim manifest: nav + SEO + sitemap don't need headings/body.
  const manifest: ManifestEntry[] = visible.map(
    ({ slug, title, category, description, order, product, date, updated }) => ({
      slug,
      title,
      category,
      description,
      order,
      product,
      ...(date ? { date } : {}),
      ...(updated ? { updated } : {}),
    }),
  );
  mkdirSync(dirname(manifestFile), { recursive: true });
  writeFileSync(manifestFile, JSON.stringify(manifest), 'utf-8');

  if (sitemapFile && siteUrl) {
    mkdirSync(dirname(sitemapFile), { recursive: true });
    writeFileSync(sitemapFile, buildSitemapXml(siteUrl, sitemapPages(visible, home)), 'utf-8');
  } else if (sitemapFile) {
    rmSync(sitemapFile, { force: true }); // left over from a build that had a URL
  }

  rssEmitted = false;
  if (opts.rssFile && siteUrl) {
    const changelog = visible
      .filter((e) => e.category === 'changelog' && e.date)
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
    if (changelog.length > 0) {
      writeRss(opts.rssFile, siteUrl, opts.siteTitle ?? 'Documentation', changelog);
      rssEmitted = true;
    }
  }

  writeLlms(opts, visible);

  // Per-page raw markdown (frontmatter stripped) for the "Copy page" / "View as
  // markdown" actions — one file per doc so the client fetches only what it needs.
  if (opts.pagesDir) {
    for (const e of visible) {
      try {
        const md = matter(readFileSync(join(contentDir, `${e.slug}.mdx`), 'utf-8')).content.trim();
        const dest = join(opts.pagesDir, `${e.slug}.md`);
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, `${md}\n`, 'utf-8');
      } catch {
        /* skip unreadable */
      }
    }
  }

  return { count: visible.length, nav: checkNavigation(navigation, all) };
}

/**
 * Deploy files that need the site's absolute URL: the sitemap line in robots.txt,
 * and a header naming the HTML page as the canonical copy of each .md file, so
 * the two never compete in search results.
 */
export function withSitemapLine(robots: string, siteUrl: string): string {
  if (/^sitemap:/im.test(robots)) return robots;
  return `${robots.trimEnd()}\n\nSitemap: ${siteUrl.replace(/\/$/, '')}/sitemap.xml\n`;
}

export const markdownCanonicalHeader = (siteUrl: string): string =>
  `\n# Markdown copies: the HTML page is the canonical one.\n/docs/*.md\n` +
  `  Link: <${siteUrl.replace(/\/$/, '')}/docs/:splat>; rel="canonical"\n`;

export function searchIndexPlugin(options: Options): Plugin {
  const isContentFile = (p: string) => p.startsWith(options.contentDir + sep) && /\.mdx?$/.test(p);
  let resolved: ResolvedConfig | undefined;

  return {
    name: 'capsa-search-index',
    configResolved(config) {
      resolved = config;
    },
    buildStart() {
      const { count, nav } = generate(options);
      this.info?.(`search-index: indexed ${count} docs`);
      if (nav.unlisted.length > 0) {
        this.warn(
          `not in the sidebar (src/navigation.ts), so only reachable by URL: ${nav.unlisted.join(', ')}. ` +
            'Add them, or set `hidden: true` in their frontmatter.',
        );
      }
      if (nav.missing.length > 0) {
        const message = `src/navigation.ts lists pages that don't exist: ${nav.missing.join(', ')}`;
        if (resolved?.command === 'build') this.error(message);
        else this.warn(message);
      }
    },
    // Fill the __CAPSA_*__ head placeholders from env (dev and build alike).
    transformIndexHtml(html) {
      const env = resolved?.env ?? {};
      const siteName = env.VITE_SITE_NAME || options.siteTitle || 'Capsa';
      const description =
        env.VITE_SITE_DESCRIPTION || `${siteName} documentation — guides and API reference.`;
      let out = html
        .replaceAll('__CAPSA_SITE_NAME__', escapeHtml(siteName))
        .replaceAll('__CAPSA_SITE_DESCRIPTION__', escapeHtml(description))
        .replaceAll('__CAPSA_PINNED_THEME__', env.VITE_DEFAULT_THEME_STYLE || '');
      // Advertise the changelog feed when generate() emitted one this build.
      if (rssEmitted) {
        out = out.replace(
          '</head>',
          `  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(siteName)} Changelog" href="/feed.xml" />\n  </head>`,
        );
      }
      return out;
    },
    // After the bundle is on disk, stamp out one HTML file per doc route so
    // link unfurls and search snippets see real per-page metadata.
    closeBundle() {
      if (!resolved || resolved.command !== 'build') return;
      const outDir = resolve(resolved.root, resolved.build.outDir);
      let shell: string;
      try {
        shell = readFileSync(join(outDir, 'index.html'), 'utf-8');
      } catch {
        return; // no client HTML emitted (e.g. non-client build)
      }
      const env = resolved.env ?? {};
      const siteName = env.VITE_SITE_NAME || options.siteTitle || 'Capsa';
      const siteUrl = options.siteUrl || env.VITE_SITE_URL;
      const manifest: ManifestEntry[] = JSON.parse(readFileSync(options.manifestFile, 'utf-8'));
      for (const entry of manifest) {
        const html = withMarkdownLink(pageHtml(shell, entry, siteName, siteUrl), entry.slug);
        // Emit both directory-index and flat-file forms: static hosts resolve
        // the extensionless /docs/<slug> as either <slug>/index.html (nginx,
        // Cloudflare) or <slug>.html (sirv/vite preview, some CDNs).
        const dirDest = join(outDir, 'docs', entry.slug, 'index.html');
        mkdirSync(dirname(dirDest), { recursive: true });
        writeFileSync(dirDest, html, 'utf-8');
        writeFileSync(join(outDir, 'docs', `${entry.slug}.html`), html, 'utf-8');
      }
      this.info?.(`search-index: emitted ${manifest.length} per-route HTML pages`);

      if (siteUrl) {
        const edit = (file: string, change: (text: string) => string) => {
          const dest = join(outDir, file);
          const text = existsSync(dest) ? readFileSync(dest, 'utf-8') : '';
          writeFileSync(dest, change(text), 'utf-8');
        };
        edit('robots.txt', (text) => withSitemapLine(text || 'User-agent: *\nAllow: /\n', siteUrl));
        edit('_headers', (text) => text + markdownCanonicalHeader(siteUrl));
      }
    },
    configureServer(server) {
      const regen = (p: string) => {
        if (!isContentFile(p)) return;
        try {
          const { count } = generate(options);
          server.config.logger.info(`search-index: regenerated (${count} docs)`);
        } catch (e) {
          server.config.logger.error(`search-index: ${(e as Error).message}`);
        }
      };
      // Ensure the content dir is watched even though it isn't imported as a module.
      try {
        if (statSync(options.contentDir).isDirectory()) {
          server.watcher.add(options.contentDir);
        }
      } catch {
        /* content dir missing — nothing to watch */
      }
      server.watcher.on('add', regen);
      server.watcher.on('change', regen);
      server.watcher.on('unlink', regen);
    },
  };
}
