import { execFileSync } from 'node:child_process';

// The date each doc last changed, from git: shown as "Last updated" on the page
// and written as the sitemap's <lastmod>.
//
// Hosts like Cloudflare Pages build from a shallow clone, where git only knows
// about the latest commit and every file looks like it changed on the day of
// the deploy. So on a shallow clone, try once to fetch the full history, and if
// that fails report no dates at all rather than wrong ones. The same goes for
// builds without git (e.g. the Docker image, which has no .git folder).

const run = (cwd: string, args: string[]): string =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 256 * 1024 * 1024,
  });

const isShallow = (cwd: string) => run(cwd, ['rev-parse', '--is-shallow-repository']).trim() === 'true';

const COMMIT = '\u0001';

/**
 * Parse `git log --format=<COMMIT>%cs --name-only` (newest first) into
 * path → date of the newest commit that touched it.
 */
export function parseGitLog(log: string): Map<string, string> {
  const dates = new Map<string, string>();
  let date = '';
  for (const line of log.split('\n')) {
    if (line.startsWith(COMMIT)) date = line.slice(1).trim();
    else if (line && !dates.has(line)) dates.set(line, date);
  }
  return dates;
}

/** Path relative to `dir` → "YYYY-MM-DD". Empty when git can't answer truthfully. */
export function lastCommitDates(dir: string): Map<string, string> {
  try {
    if (isShallow(dir)) {
      run(dir, ['fetch', '--unshallow', '--quiet']);
      if (isShallow(dir)) return new Map();
    }
    // One pass over the history, instead of one git process per page.
    return parseGitLog(
      run(dir, [
        '-c',
        'core.quotePath=false',
        'log',
        `--format=${COMMIT}%cs`,
        '--name-only',
        '--relative',
        '--',
        '.',
      ]),
    );
  } catch {
    return new Map();
  }
}
