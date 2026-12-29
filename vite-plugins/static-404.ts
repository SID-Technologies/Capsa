import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

// Makes `vite preview` answer like the static hosts Capsa deploys to: when the
// build has a 404.html, a URL with no file gets that page and a 404 status. Vite
// alone serves index.html with a 200, which hides broken links in local testing.

const isFile = (file: string) => existsSync(file) && statSync(file).isFile();

/** Whether a static host would find a file for this URL path. */
export function hasFile(outDir: string, pathname: string): boolean {
  let path: string;
  try {
    path = decodeURIComponent(pathname).replace(/\/+$/, '');
  } catch {
    return false;
  }
  const base = resolve(outDir, `.${path || '/'}`);
  if (base !== resolve(outDir) && !base.startsWith(resolve(outDir) + sep)) return false;
  return [base, `${base}.html`, join(base, 'index.html')].some(isFile);
}

export function static404Plugin(): Plugin {
  return {
    name: 'capsa-static-404',
    configurePreviewServer(server) {
      const outDir = resolve(server.config.root, server.config.build.outDir);
      server.middlewares.use((req, res, next) => {
        const notFound = join(outDir, '404.html');
        const { pathname } = new URL(req.url ?? '/', 'http://localhost');
        if (!existsSync(notFound) || hasFile(outDir, pathname)) return next();
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(readFileSync(notFound));
      });
    },
  };
}
