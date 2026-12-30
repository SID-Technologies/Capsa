import { Fragment } from 'react';
import type { CSSProperties, FC } from 'react';

/** Words that rise into focus one after another, in under half a second (motion.css). */
export const RevealText: FC<{ text: string }> = ({ text }) => {
  const words = text.split(/\s+/).filter(Boolean);
  const step = Math.min(0.04, 0.48 / Math.max(words.length, 1));
  return words.map((word, i) => (
    <Fragment key={`${word}-${i}`}>
      {i > 0 && ' '}
      <span className="sid-reveal-clip" aria-hidden="true">
        <span className="sid-reveal-word" style={{ '--reveal-delay': `${i * step}s` } as CSSProperties}>
          {word}
        </span>
      </span>
    </Fragment>
  ));
};
