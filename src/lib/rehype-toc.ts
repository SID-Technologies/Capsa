import type { TocEntry } from './markdown';

// Adds `export const toc = [{ id, text, level }]` to every compiled MDX doc:
// its h2s and h3s, in order. Runs after rehype-slug, so the ids are the ones on
// the page. Knowing the headings at build time puts "On this page" in the
// prerendered HTML instead of adding it once scripts have run.

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  data?: unknown;
}

const textOf = (node: HastNode): string =>
  node.type === 'text' ? (node.value ?? '') : (node.children ?? []).map(textOf).join('');

export function collectToc(node: HastNode): TocEntry[] {
  if (node.tagName === 'h2' || node.tagName === 'h3') {
    const id = node.properties?.id;
    return typeof id === 'string'
      ? [{ id, text: textOf(node).trim(), level: Number(node.tagName.slice(1)) }]
      : [];
  }
  return (node.children ?? []).flatMap(collectToc);
}

const literal = (value: string | number) => ({ type: 'Literal', value });

export default function rehypeToc() {
  return (tree: HastNode) => {
    const toc = {
      type: 'ArrayExpression',
      elements: collectToc(tree).map((entry) => ({
        type: 'ObjectExpression',
        properties: Object.entries(entry).map(([name, value]) => ({
          type: 'Property',
          kind: 'init',
          method: false,
          shorthand: false,
          computed: false,
          key: { type: 'Identifier', name },
          value: literal(value),
        })),
      })),
    };
    tree.children?.unshift({
      type: 'mdxjsEsm',
      value: '',
      data: {
        estree: {
          type: 'Program',
          sourceType: 'module',
          comments: [],
          body: [
            {
              type: 'ExportNamedDeclaration',
              specifiers: [],
              source: null,
              declaration: {
                type: 'VariableDeclaration',
                kind: 'const',
                declarations: [
                  { type: 'VariableDeclarator', id: { type: 'Identifier', name: 'toc' }, init: toc },
                ],
              },
            },
          ],
        },
      },
    });
  };
}
