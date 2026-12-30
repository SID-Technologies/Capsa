import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { hasFile } from './static-404';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'capsa-404-'));
  mkdirSync(join(dir, 'docs', 'guide'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), '');
  writeFileSync(join(dir, 'docs', 'guide', 'index.html'), '');
  writeFileSync(join(dir, 'docs', 'flat.html'), '');
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('hasFile', () => {
  it.each(['/', '/index.html', '/docs/guide', '/docs/guide/', '/docs/flat'])('finds %s', (path) => {
    expect(hasFile(dir, path)).toBe(true);
  });

  it.each(['/nope', '/docs', '/docs/guide/nope', '/%E0%A4%A', '/../../etc/passwd'])(
    'has nothing at %s',
    (path) => {
      expect(hasFile(dir, path)).toBe(false);
    },
  );
});
