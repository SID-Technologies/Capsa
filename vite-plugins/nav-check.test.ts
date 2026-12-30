import { describe, it, expect } from 'vitest';

import { checkNavigation } from './nav-check';
import type { NavConfig, NavGroup } from '../src/navigation';

const nav = (...groups: NavGroup[]): NavConfig => ({ tabs: [{ tab: 'Docs', groups }] });
const page = (slug: string, hidden = false) => ({
  slug,
  category: slug.includes('/') ? slug.split('/')[0] : 'general',
  hidden,
});

describe('checkNavigation', () => {
  it('passes when every page is listed, by slug, folder or nested group', () => {
    const config = nav(
      { group: 'Start', pages: ['start/intro', { group: 'More', pages: ['start/more'] }] },
      { group: 'Guides', pages: { auto: 'guides' } },
    );
    const pages = [page('start/intro'), page('start/more'), page('guides/a'), page('guides/b')];
    expect(checkNavigation(config, pages)).toEqual({ missing: [], unlisted: [] });
  });

  it('reports slugs and folders that do not exist', () => {
    const config = nav(
      { group: 'Start', pages: ['start/intor'] },
      { group: 'Guides', pages: { auto: 'guide' } },
    );
    expect(checkNavigation(config, []).missing).toEqual([
      'content/start/intor.mdx (group "Start")',
      'content/guide/ (group "Guides")',
    ]);
  });

  it('reports pages nobody can reach from the sidebar', () => {
    const config = nav({ group: 'Start', pages: ['start/intro'] });
    const pages = [page('start/intro'), page('start/orphan')];
    expect(checkNavigation(config, pages).unlisted).toEqual(['start/orphan']);
  });

  it('leaves out drafts, the landing page and changelog entries', () => {
    const pages = [page('start/draft', true), page('home'), page('changelog/v1')];
    expect(checkNavigation(nav(), pages).unlisted).toEqual([]);
  });
});
