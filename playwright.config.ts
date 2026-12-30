import { defineConfig } from '@playwright/test';

// E2E smoke tests run against the production build via `vite preview`.
// Run `pnpm build` first (CI does; locally the preview server fails fast with
// a clear error if dist/ is missing). Uses the installed Google Chrome
// (channel: 'chrome') so no browser download is needed locally or in CI —
// GitHub's ubuntu runners ship Chrome stable. Port taken? Set E2E_PORT.
const port = Number(process.env.E2E_PORT || 4173);

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `pnpm preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    // Another project's preview may be on the port: fail instead of testing it.
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
