import { useEffect, useLayoutEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { MDXProvider } from '@mdx-js/react';
import { Helmet } from 'react-helmet-async';
import { XStack, YStack, Spinner, Text } from 'tamagui';
import { ArrowLeft, ArrowRight, PencilSimple } from '@phosphor-icons/react';

import { useDoc, useDocMeta, normalizeSlug } from '../../hooks/useDocs';
import { anchorNavProps } from '../../lib/navLink';
import { useNavigation } from '../../hooks/useNavigation';
import { formatDate } from '../../lib/markdown';
import { spaClick } from '../../lib/navLink';
import { sectionId } from '../../lib/navSections';
import mdxComponents from '../../components/markdown/mdxComponents';
import TableOfContents, { MobileTableOfContents } from '../../components/layout/TableOfContents';
import DocFeedback from '../../components/layout/DocFeedback';
import Footer from '../../components/layout/Footer';
import PageActions from '../../components/markdown/PageActions';
import { NotFound } from '../NotFoundPage';
import { track } from '../../lib/analytics';
import { SITE_NAME, docEditUrl } from '../../lib/site';

export default function DocPage() {
  const { '*': rawSlug } = useParams();
  // Trailing-slash URLs (static hosts serve prerendered dirs) keep the slash
  // in the router splat — normalize before any lookups.
  const slug = normalizeSlug(rawSlug);
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const { doc, isLoading, error } = useDoc(slug);
  const meta = useDocMeta(slug);
  const { orderedPages } = useNavigation(slug, pathname);

  useLayoutEffect(() => {
    if (!doc || !hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const raf = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => cancelAnimationFrame(raf);
  }, [doc, hash]);

  useEffect(() => {
    if (error && slug) track('docs_404', { slug });
  }, [error, slug]);

  if (isLoading) {
    return (
      <YStack flex={1} alignItems="center" justifyContent="center" padding="$8">
        <Spinner size="large" />
      </YStack>
    );
  }

  if (error || !doc) return <NotFound />;

  const idx = orderedPages.findIndex((p) => p.slug === slug);
  const prev = idx > 0 ? orderedPages[idx - 1] : undefined;
  const next = idx >= 0 && idx < orderedPages.length - 1 ? orderedPages[idx + 1] : undefined;

  // Frontmatter title (via the manifest) beats the filename-derived one —
  // e.g. "v0.2.0 — …" instead of "V0 2 0" for changelog entries.
  const pageTitle = meta?.title ?? doc.title;

  // Docs / <section> / <page>. Changelog entries belong to their own listing.
  const group = orderedPages[idx]?.group;
  const section =
    doc.category === 'changelog'
      ? { label: 'Changelog', href: '/docs/changelog' }
      : group && { label: group, href: `/docs#${sectionId(group)}` };
  const crumbs = [{ label: 'Docs', href: '/docs' }, ...(section ? [section] : [])];

  return (
    <XStack flex={1} height="100%" minHeight={0}>
      <Helmet>
        <title>{`${pageTitle} — ${SITE_NAME}`}</title>
        {meta?.description && <meta name="description" content={meta.description} />}
        <meta property="og:title" content={pageTitle} />
        {meta?.description && <meta property="og:description" content={meta.description} />}
        <meta property="og:type" content="article" />
      </Helmet>

      {/* Middle column — the ONLY thing that scrolls. */}
      {/* Keyed, so every page starts at the top. */}
      <YStack key={slug} className="sid-doc-content" flex={1} height="100%" minWidth={0} overflow="scroll">
        <XStack justifyContent="center" paddingHorizontal="$5">
          {/* Centered reading column */}
          <YStack flex={1} maxWidth={768} paddingVertical="$7" paddingHorizontal="$3" minWidth={0}>
            {/* Breadcrumb + page actions */}
            <XStack alignItems="center" gap="$2" marginBottom="$4" flexWrap="wrap" rowGap="$2">
              <nav className="sid-crumbs" aria-label="Breadcrumb">
                <ol>
                  {crumbs.map(({ label, href }) => (
                    <li key={href}>
                      <a href={href} onClick={spaClick(() => navigate(href))}>
                        {label}
                      </a>
                    </li>
                  ))}
                  <li aria-current="page">{pageTitle}</li>
                </ol>
              </nav>
              {/* Dated docs (changelog entries) show their date inline. */}
              {meta?.date && (
                <Text fontSize={12} color="$colorPress">
                  · {formatDate(meta.date)}
                </Text>
              )}
              <XStack marginLeft="auto">
                <PageActions slug={slug ?? ''} />
              </XStack>
            </XStack>

            <MobileTableOfContents key={slug} headings={doc.toc} />

            {/* data-pagefind-body scopes the build-time search index to the
                article — without it Pagefind would index the sidebar/nav text
                on every page. Pages lacking the attribute (e.g. the docs
                index) are skipped entirely. */}
            <div data-pagefind-body>
              <MDXProvider components={mdxComponents}>
                <doc.Component />
              </MDXProvider>
            </div>

            {/* When it last changed, and a link to change it (also in PageActions). */}
            <XStack
              justifyContent="space-between"
              alignItems="center"
              flexWrap="wrap"
              gap="$2"
              marginTop="$6"
            >
              {/* Changelog entries already show their release date at the top. */}
              {meta?.updated && !meta.date ? (
                <Text fontSize={12.5} color="$colorPress">
                  Last updated <time dateTime={meta.updated}>{formatDate(meta.updated)}</time>
                </Text>
              ) : (
                <span />
              )}
              <a
                className="sid-edit-link"
                href={docEditUrl(slug ?? '')}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('docs_edit_page', { slug })}
              >
                <PencilSimple size={13} />
                Edit this page on GitHub
              </a>
            </XStack>

            {/* Was this helpful? */}
            <DocFeedback slug={slug ?? ''} />

            {/* Prev / next */}
            {(prev || next) && (
              <XStack marginTop="$6" gap="$3" flexWrap="wrap">
                {prev ? (
                  <YStack
                    {...anchorNavProps(`/docs/${prev.slug}`, () => navigate(`/docs/${prev.slug}`))}
                    flex={1}
                    minWidth={200}
                    borderWidth={1}
                    borderColor="$borderColor"
                    borderRadius="$lg"
                    padding="$3"
                    cursor="pointer"
                    hoverStyle={{ borderColor: '$accentBorder' }}
                  >
                    <XStack alignItems="center" gap="$1.5">
                      <ArrowLeft size={13} />
                      <Text fontSize={11} color="$colorPress">
                        Previous{prev.group !== group && ` in ${prev.group}`}
                      </Text>
                    </XStack>
                    <Text fontSize={14} fontWeight="600" color="$color12" marginTop="$1">
                      {prev.title}
                    </Text>
                  </YStack>
                ) : (
                  <YStack flex={1} minWidth={200} />
                )}
                {next && (
                  <YStack
                    {...anchorNavProps(`/docs/${next.slug}`, () => navigate(`/docs/${next.slug}`))}
                    flex={1}
                    minWidth={200}
                    borderWidth={1}
                    borderColor="$borderColor"
                    borderRadius="$lg"
                    padding="$3"
                    cursor="pointer"
                    alignItems="flex-end"
                    hoverStyle={{ borderColor: '$accentBorder' }}
                  >
                    <XStack alignItems="center" gap="$1.5">
                      <Text fontSize={11} color="$colorPress">
                        Next{next.group !== group && ` in ${next.group}`}
                      </Text>
                      <ArrowRight size={13} />
                    </XStack>
                    <Text fontSize={14} fontWeight="600" color="$color12" marginTop="$1">
                      {next.title}
                    </Text>
                  </YStack>
                )}
              </XStack>
            )}

            <Footer />
          </YStack>
        </XStack>
      </YStack>

      {/* Right TOC column — OUTSIDE the scroll area, so it stays put while the
          middle column scrolls. Its own overflow handles very long TOCs. */}
      <YStack
        className="sid-toc-col"
        width={256}
        height="100%"
        flexShrink={0}
        display="none"
        $lg={{ display: 'flex' }}
      >
        <TableOfContents headings={doc.toc} />
      </YStack>
    </XStack>
  );
}
