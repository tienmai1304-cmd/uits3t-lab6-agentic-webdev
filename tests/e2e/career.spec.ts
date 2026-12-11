import { expect, test } from '@playwright/test';

test('career self-audit persists across reloads and reveals answers on demand', async ({ page }) => {
  await page.goto('/exercises/3-2');
  await page.getByLabel(/write a failing test before fixing a bug/).check();
  await expect(page.getByText(/Readiness: 1\/10/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/write a failing test before fixing a bug/)).toBeChecked();

  const answer = page.getByText(/prependUnique/);
  await expect(answer).toBeHidden();
  await page.getByText('Show reference answer').nth(1).click();
  await expect(answer).toBeVisible();
});
