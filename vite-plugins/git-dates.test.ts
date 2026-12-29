import { describe, it, expect } from 'vitest';

import { parseGitLog } from './git-dates';

describe('parseGitLog', () => {
  it('keeps the newest date for each file', () => {
    const log = [
      '\u00012026-08-18',
      '',
      'guides/theming.mdx',
      '\u00012026-07-10',
      '',
      'guides/theming.mdx',
      'getting-started/quickstart.mdx',
      '',
    ].join('\n');
    const dates = parseGitLog(log);
    expect(dates.get('guides/theming.mdx')).toBe('2026-08-18');
    expect(dates.get('getting-started/quickstart.mdx')).toBe('2026-07-10');
    expect(dates.size).toBe(2);
  });

  it('returns nothing for an empty log', () => {
    expect(parseGitLog('').size).toBe(0);
  });
});
