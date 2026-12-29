import { describe, it, expect } from 'vitest';

import { collectToc } from './rehype-toc';

const text = (value: string) => ({ type: 'text', value });
const el = (tagName: string, id: string | undefined, ...children: object[]) => ({
  type: 'element',
  tagName,
  properties: id ? { id } : {},
  children: children as never[],
});

describe('collectToc', () => {
  it('lists h2s and h3s in order, with the text of inline code and links', () => {
    const tree = {
      type: 'root',
      children: [
        el('h1', 'title', text('Title')),
        el('h2', 'the-env-file', text('The '), el('code', undefined, text('.env')), text(' file')),
        el('div', undefined, el('h3', 'nested', text('Nested'))),
        el('h4', 'too-deep', text('Too deep')),
      ],
    };
    expect(collectToc(tree)).toEqual([
      { id: 'the-env-file', text: 'The .env file', level: 2 },
      { id: 'nested', text: 'Nested', level: 3 },
    ]);
  });
});
