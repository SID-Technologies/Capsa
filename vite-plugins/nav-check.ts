import type { NavConfig, NavGroup } from '../src/navigation';

// Compares src/navigation.ts with the files under content/. Without this, a
// mistyped slug is dropped from the sidebar without a word, and a new page
// nobody added to the sidebar can only be reached by its URL.

interface Page {
  slug: string;
  category: string;
  hidden: boolean;
}

export interface NavProblems {
  /** Slugs or `auto` folders the sidebar names that don't exist. */
  missing: string[];
  /** Pages that exist but aren't in the sidebar. */
  unlisted: string[];
}

export function checkNavigation(nav: NavConfig, pages: Page[]): NavProblems {
  const slugs = new Set(pages.map((p) => p.slug));
  const listed = new Set<string>();
  const missing: string[] = [];

  const visit = (group: NavGroup): void => {
    if (!Array.isArray(group.pages)) {
      const folder = group.pages.auto;
      const found = pages.filter((p) => p.category === folder);
      if (found.length === 0) missing.push(`content/${folder}/ (group "${group.group}")`);
      found.forEach((p) => listed.add(p.slug));
      return;
    }
    for (const page of group.pages) {
      if (typeof page !== 'string') visit(page);
      else if (slugs.has(page)) listed.add(page);
      else missing.push(`content/${page}.mdx (group "${group.group}")`);
    }
  };
  for (const tab of nav.tabs) tab.groups?.forEach(visit);

  const unlisted = pages
    // home.mdx is the landing page; changelog entries have their own listing.
    .filter((p) => !p.hidden && p.slug !== 'home' && p.category !== 'changelog' && !listed.has(p.slug))
    .map((p) => p.slug);

  return { missing, unlisted };
}
