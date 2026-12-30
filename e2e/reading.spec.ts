import { test, expect, type Page } from '@playwright/test';

// Finding your way around a page: contents list, breadcrumb, menu, index.

const PHONE = { width: 390, height: 800 };
const DOC = '/docs/guides/theming';

test('contents list is in the static HTML, not added by scripts', async ({ request }) => {
  const html = await (await request.get(DOC)).text();
  const root = html.split('<div id="root">')[1] ?? '';
  expect(root).toContain('aria-label="On this page"');
  expect(root).toContain('href="#pin-a-theme-for-your-brand"');
});

test('contents list marks the section being read', async ({ page }) => {
  await page.goto(`${DOC}#fonts`, { waitUntil: 'networkidle' });
  await page.locator('.sid-toc a[href="#how-theming-works"]').click();
  await expect(page.locator('.sid-toc a[aria-current]')).toHaveText('How theming works');
  await expect(page).toHaveURL(/#how-theming-works$/);
});

test('phones get the contents list as a menu that closes on use', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(DOC, { waitUntil: 'networkidle' });
  await expect(page.locator('.sid-toc')).toBeHidden();
  const menu = page.locator('.sid-toc-mobile');
  await menu.locator('summary').click();
  await menu.locator('a[href="#fonts"]').click();
  await expect(menu.locator('ul')).toBeHidden();
  await expect(page.locator('h2#fonts')).toBeInViewport();
});

test('breadcrumb links to the docs index and the page’s section', async ({ page }) => {
  await page.goto(DOC, { waitUntil: 'networkidle' });
  const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
  await expect(crumbs.getByRole('listitem')).toHaveText(['Docs', 'Guides', 'Theming']);
  await crumbs.getByRole('link', { name: 'Guides' }).click();
  await expect(page).toHaveURL(/\/docs#guides$/);
  await expect(page.locator('section#guides h2')).toBeInViewport();
});

test('pages show the date they last changed', async ({ page }) => {
  await page.goto(DOC);
  await expect(page.locator('time')).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
});

test('phone menu: sections, focus, Escape', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(DOC, { waitUntil: 'networkidle' });
  const menu = page.locator('.sid-drawer-panel');
  await expect(menu).toBeHidden(); // hidden outright, so nothing in it takes focus

  const opener = page.getByRole('button', { name: 'Open navigation' });
  await opener.click();
  await expect(menu).toBeVisible();
  await expect(menu).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(opener).toBeFocused();

  // The top bar has no room for section tabs on a phone; the menu has them.
  await opener.click();
  await menu.getByRole('link', { name: 'Changelog', exact: true }).first().click();
  await expect(page).toHaveURL(/\/docs\/changelog$/);
  await expect(menu).toBeHidden();
  await expect(opener).toBeVisible();
});

test('sidebar groups open and close from the keyboard', async ({ page }) => {
  await page.goto(DOC, { waitUntil: 'networkidle' });
  const group = page.locator('.sid-sidebar').first().getByRole('button', { name: 'Deploy' });
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  // A real <button>, without the browser's button look.
  await expect(group).toHaveCSS('border-top-width', '0px');
  await expect(group).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await group.focus();
  await page.keyboard.press('Enter');
  await expect(group).toHaveAttribute('aria-expanded', 'false');
});

// Something wider than the screen makes the whole page slide sideways on a
// phone. Docs scroll inside a column, so check that too, not just the window.
async function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    ['html', '.sid-doc-content', '.sid-index', '.sid-notfound'].filter((selector) => {
      const el = document.querySelector(selector);
      return el && el.scrollWidth > el.clientWidth + 1;
    }),
  );
}

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`nothing is wider than a ${width}px screen`, async ({ page, request }) => {
    const manifest = (await (await request.get('/docs-manifest.json')).json()) as { slug: string }[];
    await page.setViewportSize({ width, height: 800 });
    for (const path of [
      '/',
      '/docs',
      '/docs/changelog',
      '/nope',
      ...manifest.map((m) => `/docs/${m.slug}`),
    ]) {
      await page.goto(path);
      expect(await overflowing(page), path).toEqual([]);
    }
  });
}
