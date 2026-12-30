import { test, expect, type Page } from '@playwright/test';

// Motion (src/motion.css): what moves, and that it never gets in the way.

const DOC = '/docs/guides/theming';

interface Log {
  glides: string[];
  fades: number;
  skipped: string[];
  spinners: number;
}

// Record highlight slides, page fades and loading spinners as they happen.
async function record(page: Page) {
  await page.addInitScript(() => {
    const log: Log = { glides: [], fades: 0, skipped: [], spinners: 0 };
    (window as unknown as { __log: Log }).__log = log;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.classList.contains('sid-glide')) log.glides.push(this.className);
      return animate.apply(this, args);
    };
    const start = document.startViewTransition?.bind(document);
    document.startViewTransition = (update) => {
      log.fades += 1;
      const transition = start(update);
      transition.ready.catch((err: Error) => log.skipped.push(err.message));
      return transition;
    };
    new MutationObserver(() => {
      if (document.querySelector('[role="progressbar"]')) log.spinners += 1;
    }).observe(document, { childList: true, subtree: true });
  });
}
const readLog = (page: Page) => page.evaluate(() => (window as unknown as { __log: Log }).__log);

const sidebarLink = (page: Page, slug: string) => page.locator(`.sid-sidebar-fixed a[href="/docs/${slug}"]`);

test('changing page fades, and the sidebar highlight slides to the new page', async ({ page }) => {
  await record(page);
  await page.goto(DOC, { waitUntil: 'networkidle' });
  await sidebarLink(page, 'getting-started/quickstart').click();
  await expect(page.locator('#root h1')).toHaveText('Quickstart');

  const mark = page.locator('.sid-sidebar-fixed .sid-glide-page');
  await expect(mark).toHaveCount(1);
  await expect(sidebarLink(page, 'getting-started/quickstart').locator('.sid-glide-page')).toBeVisible();
  expect(await readLog(page)).toEqual({
    glides: ['sid-glide sid-glide-page'],
    fades: 1,
    skipped: [],
    spinners: 0,
  });
});

test('phones fade between pages too, from the menu', async ({ page }) => {
  await record(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(DOC, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const menu = page.locator('.sid-drawer-panel');
  await menu.getByRole('link', { name: 'Quickstart' }).click();
  await expect(page.locator('#root h1')).toHaveText('Quickstart');
  await expect(menu).toBeHidden();
  expect(await readLog(page)).toMatchObject({ fades: 1, skipped: [] });
});

test('every page starts at the top, including one read before', async ({ page }) => {
  await page.goto(DOC, { waitUntil: 'networkidle' });
  const scroller = page.locator('.sid-doc-content');
  for (const [slug, title] of [
    ['getting-started/quickstart', 'Quickstart'],
    ['guides/theming', 'Theming'],
    ['getting-started/quickstart', 'Quickstart'],
  ]) {
    await scroller.evaluate((el) => el.scrollTo(0, 400));
    await sidebarLink(page, slug).click();
    await expect(page.locator('#root h1')).toHaveText(title);
    expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0);
  }
});

test('clicking a second link before the first page arrives goes to the second', async ({ page }) => {
  await page.goto(DOC, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const click = (slug: string) =>
      document.querySelector<HTMLElement>(`.sid-sidebar-fixed a[href="/docs/${slug}"]`)?.click();
    click('getting-started/quickstart');
    click('guides/authentication');
  });
  await expect(page).toHaveURL(/\/guides\/authentication$/);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/guides\/authentication$/);
});

test('closed sidebar groups hide their links from the keyboard and open again', async ({ page }) => {
  await page.goto(DOC, { waitUntil: 'networkidle' });
  const group = page.locator('.sid-sidebar-fixed').getByRole('button', { name: 'Deploy' });
  const link = sidebarLink(page, 'deploy/cloudflare');
  await expect(link).toBeVisible();
  await group.click();
  await expect(link).toBeHidden();
  const box = await page.locator('.sid-sidebar-fixed .sid-collapse[data-closed]').boundingBox();
  expect(box?.height ?? 0).toBeLessThan(200);
  await expect
    .poll(
      async () => (await page.locator('.sid-sidebar-fixed .sid-collapse[data-closed]').boundingBox())?.height,
    )
    .toBe(0);
  await group.click();
  await expect(link).toBeVisible();
});

test('code sample tabs slide their underline', async ({ page }) => {
  await record(page);
  await page.goto('/docs/guides/writing-content', { waitUntil: 'networkidle' });
  const tabs = page.getByRole('tab');
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(1).locator('.sid-glide-underline')).toBeVisible();
  expect((await readLog(page)).glides).toEqual(['sid-glide sid-glide-underline']);
});

test('reduced motion: nothing slides or fades, everything still works', async ({ page }) => {
  await record(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('.sid-reveal-word').first()).toHaveCSS('animation-name', 'none');
  await page.getByRole('link', { name: 'Get started' }).click();
  await expect(page.locator('#root h1')).toHaveText('Quickstart');
  await sidebarLink(page, 'guides/theming').click();
  await expect(page.locator('#root h1')).toHaveText('Theming');
  expect(await readLog(page)).toMatchObject({ glides: [], fades: 0 });
});

test('the landing title reads as one heading, and shows without scripts', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  const title = page.getByRole('heading', { level: 1, name: 'Documentation that ships itself' });
  await expect(title).toBeVisible();
  const words = page.locator('.sid-reveal-word');
  await expect(words).toHaveCount(4);
  await expect(words.last()).toHaveCSS('opacity', '1');
  await context.close();
});
