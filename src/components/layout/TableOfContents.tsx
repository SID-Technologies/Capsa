import { useEffect, useState } from 'react';
import type { FC, MouseEvent } from 'react';

import type { TocEntry } from '../../lib/markdown';
import { prefersReducedMotion } from '../../lib/reducedMotion';
import { GlideMark } from '../motion/GlideMark';

interface TableOfContentsProps {
  headings: TocEntry[];
}

function jumpTo(id: string) {
  return (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    window.history.pushState(null, '', `#${id}`);
  };
}

const Links: FC<TableOfContentsProps & { activeId?: string | null; onPick?: () => void }> = ({
  headings,
  activeId,
  onPick,
}) => (
  <ul>
    {headings.map(({ id, text, level }) => (
      <li key={id}>
        {id === activeId && <GlideMark group="toc" className="sid-glide-toc" />}
        <a
          href={`#${id}`}
          className="sid-toc-link"
          data-level={level}
          aria-current={id === activeId ? 'location' : undefined}
          onClick={(e) => {
            // Close the phone menu first: the page is shorter once it has.
            onPick?.();
            jumpTo(id)(e);
          }}
        >
          {text}
        </a>
      </li>
    ))}
  </ul>
);

// Right column (wide screens). It sits outside the scrolling column, so it stays
// put without `position: sticky`. The headings come from the build (see
// lib/rehype-toc.ts), so the list is in the prerendered HTML.
const TableOfContents: FC<TableOfContentsProps> = ({ headings }) => {
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    setActiveId(null);
    const elements = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const firstVisible = headings.find((h) => visible.has(h.id));
        if (firstVisible) setActiveId(firstVisible.id);
      },
      { rootMargin: '0px 0px -70% 0px', threshold: 0 },
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [headings]);

  if (headings.length === 0) return null;
  return (
    <nav className="sid-toc" aria-label="On this page">
      <p className="sid-toc-title">On this page</p>
      <Links headings={headings} activeId={activeId} />
    </nav>
  );
};

/** The same list as a closed menu above the article, where the column is hidden. */
export const MobileTableOfContents: FC<TableOfContentsProps> = ({ headings }) => {
  const [open, setOpen] = useState(false);
  if (headings.length < 2) return null;
  return (
    <details className="sid-toc-mobile" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>On this page</summary>
      <Links headings={headings} onPick={() => setOpen(false)} />
    </details>
  );
};

export default TableOfContents;
