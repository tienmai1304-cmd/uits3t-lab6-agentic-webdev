import { expect, test } from '@playwright/test';

test('/bonus/3 is linked from home, sits between A2 and A4, and shows the example review', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Open Bonus A3' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Pull request reviewer');
  await expect(page.getByRole('table', { name: /^Automated review: \d+ problems/ })).toContainText('forbidden-code');
  const pager = page.getByRole('navigation', { name: 'Bonus pagination' });
  await expect(pager.getByRole('link', { name: '← Bonus A2' })).toHaveAttribute('href', '/bonus/2');
  await expect(pager.getByRole('link', { name: 'Bonus A4 →' })).toHaveAttribute('href', '/bonus/4');
});

test('on a 360 px screen the page does not scroll sideways, the wide table does', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/bonus/3');
  await expect(page.getByRole('table').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
