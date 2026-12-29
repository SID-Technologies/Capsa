import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Check,
  CaretDown,
  MarkdownLogo,
  OpenAiLogo,
  Sparkle,
  PencilSimple,
} from '@phosphor-icons/react';

import { track } from '../../lib/analytics';
import { docEditUrl } from '../../lib/site';

// Mintlify-style content-layer dropdown: copy the page as Markdown, view the
// raw .md, or open it in an LLM. Zero backend, zero token cost — the user's own
// assistant does the work. Every page's Markdown is at its URL plus .md, written
// by the search-index build plugin.

export default function PageActions({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const mdUrl = `/docs/${slug}.md`;
  const pageUrl = typeof window !== 'undefined' ? `${window.location.origin}/docs/${slug}.md` : '';
  const prompt = `Read ${pageUrl} and help me with my questions about it.`;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const copyPage = async () => {
    try {
      const md = await fetch(mdUrl).then((r) => (r.ok ? r.text() : ''));
      await navigator.clipboard.writeText(md || window.location.href);
      setCopied(true);
      track('docs_copy_page', { slug });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
    setOpen(false);
  };

  return (
    <div className="sid-pageactions" ref={ref}>
      <button type="button" className="sid-pageactions-btn sid-pageactions-main" onClick={copyPage}>
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? 'Copied' : 'Copy page'}
      </button>
      <button
        type="button"
        className="sid-pageactions-btn sid-pageactions-caret"
        aria-label="More actions"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <CaretDown size={14} />
      </button>

      {open && (
        <div className="sid-pageactions-menu" role="menu">
          <button type="button" className="sid-pageactions-item" onClick={copyPage}>
            <span>
              <Copy size={15} />
            </span>{' '}
            Copy page as Markdown
          </button>
          <a
            className="sid-pageactions-item"
            href={mdUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <span>
              <MarkdownLogo size={15} />
            </span>{' '}
            View as Markdown
          </a>
          <a
            className="sid-pageactions-item"
            href={`https://chatgpt.com/?q=${encodeURIComponent(prompt)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track('docs_open_in_llm', { slug, llm: 'chatgpt' });
              setOpen(false);
            }}
          >
            <span>
              <OpenAiLogo size={15} />
            </span>{' '}
            Open in ChatGPT
          </a>
          <a
            className="sid-pageactions-item"
            href={`https://claude.ai/new?q=${encodeURIComponent(prompt)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track('docs_open_in_llm', { slug, llm: 'claude' });
              setOpen(false);
            }}
          >
            <span>
              <Sparkle size={15} />
            </span>{' '}
            Open in Claude
          </a>
          <a
            className="sid-pageactions-item"
            href={docEditUrl(slug)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track('docs_edit_page', { slug });
              setOpen(false);
            }}
          >
            <span>
              <PencilSimple size={15} />
            </span>{' '}
            Edit this page
          </a>
        </div>
      )}
    </div>
  );
}
