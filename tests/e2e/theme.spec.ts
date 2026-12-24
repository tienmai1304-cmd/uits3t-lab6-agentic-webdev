import { expect, test, type Page } from '@playwright/test';

const theme = (page: Page) => page.locator('html');
const toggle = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Dark theme' });

test('lab pages and Pulse share one saved choice', async ({ page }) => {
  await page.goto('/');
  await expect(theme(page)).toHaveAttribute('data-theme', 'light');
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('link', { name: 'Open S3T Pulse' }).click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.pulse')).toHaveAttribute('data-theme', 'dark');
  await toggle(page).click();

  await page.goto('/homework/1');
  await expect(theme(page)).toHaveAttribute('data-theme', 'light');
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
});

test('without a choice the page follows the system live, and an old Pulse value does not count', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pulse.theme', '"dark"'));
  await page.emulateMedia({ colorScheme: 'light' });
  for (const path of ['/', '/pulse']) {
    await page.goto(path);
    await expect(theme(page)).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(theme(page)).toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(theme(page)).toHaveAttribute('data-theme', 'light');
  }
  expect(await page.evaluate(() => localStorage.getItem('theme.choice'))).toBeNull();
});

test('the theme is set before React renders anything', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('theme.choice', '"dark"');
    new MutationObserver((_, observer) => {
      if (!document.querySelector('#root > *')) return;
      observer.disconnect();
      (window as unknown as { atFirstRender: string | undefined }).atFirstRender = document.documentElement.dataset.theme;
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { atFirstRender: string }).atFirstRender)).toBe('dark');
});
