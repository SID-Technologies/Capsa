import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';

import { preloadDoc } from '../hooks/useDocs';
import { prefersReducedMotion } from './reducedMotion';

// Longest a click waits for the next page's code before going there anyway.
const PRELOAD_MS = 200;
let latestClick = 0;

/** Load the page a link points to, so it appears whole instead of as a spinner. */
async function preload(href: string): Promise<void> {
  const { pathname } = new URL(href);
  const slug = pathname === '/' ? 'home' : pathname.match(/^\/docs\/(.+)$/)?.[1];
  if (!slug) return;
  // A failed load is reported by the page itself.
  const loaded = preloadDoc(decodeURIComponent(slug)).catch(() => {});
  await Promise.race([loaded, new Promise((done) => setTimeout(done, PRELOAD_MS))]);
}

async function go(href: string, navigateTo: () => void): Promise<void> {
  const click = ++latestClick;
  await preload(href);
  if (click !== latestClick) return; // another link was clicked meanwhile

  const samePage = new URL(href).pathname === window.location.pathname;
  if (samePage || !document.startViewTransition || prefersReducedMotion()) {
    navigateTo();
    return;
  }
  const transition = document.startViewTransition(() => flushSync(navigateTo));
  // Rejects when the browser skips the fade (a hidden tab, say). Nothing to do.
  transition.ready.catch(() => {});
}

// Nav elements render as real <a href> so prerendered pages are crawlable and
// cmd/ctrl/middle-click open-in-new-tab works — while plain left clicks stay
// client-side (no full reload) and fade from one page to the next (motion.css).
export function spaClick(navigateTo: () => void) {
  return (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return; // let the browser handle new-tab/window/download clicks
    }
    e.preventDefault();
    void go((e.currentTarget as HTMLAnchorElement).href, navigateTo);
  };
}

/** Spread onto a Tamagui stack to render it as an SPA-friendly anchor. */
export function anchorNavProps(href: string, navigateTo: () => void) {
  return {
    tag: 'a',
    href,
    className: 'sid-nav-link',
    onClick: spaClick(navigateTo),
  } as const;
}
