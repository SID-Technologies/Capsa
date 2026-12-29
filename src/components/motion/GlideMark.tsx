import { useLayoutEffect, useRef } from 'react';

import { prefersReducedMotion } from '../../lib/reducedMotion';

// Where each group's mark just was. An entry lives only until the end of the
// React commit that removed the mark, so a mark never slides in from a page
// the reader left earlier.
const lastRect = new Map<string, DOMRect>();

/**
 * The highlight on the selected item of a list. Render one inside the selected
 * item (which needs `position: relative`): when the selection changes, the new
 * item's mark starts from where the old one was and springs into place. It's a
 * plain element, so it's in the prerendered HTML. `group` names the list.
 */
export function GlideMark({ group, className }: { group: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const from = lastRect.get(group);
    const to = el.getBoundingClientRect();
    const moved = from && (from.x !== to.x || from.y !== to.y || from.width !== to.width);
    // Zero width: the list is hidden at this screen size.
    if (from?.width && to.width && moved && !prefersReducedMotion()) {
      const spring = getComputedStyle(el).getPropertyValue('--motion-spring').trim();
      const easing = CSS.supports('transition-timing-function', spring) ? spring : 'ease-out';
      const start = {
        transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)`,
        width: `${from.width}px`,
        height: `${from.height}px`,
      };
      const end = { transform: 'none', width: `${to.width}px`, height: `${to.height}px` };
      // Same length as --motion-spring-time.
      el.animate([start, end], { duration: 580, easing });
    }

    return () => {
      lastRect.set(group, el.getBoundingClientRect());
      queueMicrotask(() => lastRect.delete(group));
    };
  }, [group]);

  return <span ref={ref} className={`sid-glide ${className}`} aria-hidden="true" />;
}
