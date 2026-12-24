import { expect, test, type Page } from '@playwright/test';
import { LAB_PAGES, targetsBelow44, walkWithTab } from './a11y.helpers';
import { axeViolations } from './pulse.helpers';

/** Opens a page and waits until its lazy parts are there. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByText(/^(Loading|Checking session)/)).toHaveCount(0);
  // Homework 1 asks a visitor to sign in with a dialog.
  if (path === '/homework/1') await expect(page.getByRole('dialog')).toBeVisible();
}

for (const path of LAB_PAGES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`WCAG 2.2 AA: ${path} in ${scheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      expect(await axeViolations(page)).toEqual([]);
      if (path === '/homework/1') {
        await page.keyboard.press('Escape');
        expect(await axeViolations(page)).toEqual([]);
      }
    });
  }

  test(`${path}: 44 px targets, and Tab reaches everything with a visible ring and no trap`, async ({ page }) => {
    await open(page, path);
    if (path === '/homework/1') await page.keyboard.press('Escape');
    expect(await targetsBelow44(page)).toEqual([]);
    expect(await walkWithTab(page)).toEqual({ missed: [], withoutRing: [], cameRound: true });

    await page.setViewportSize({ width: 360, height: 740 });
    expect(await targetsBelow44(page)).toEqual([]);
  });
}

const DIALOGS = [
  ['/exercises/0-1', 'Create account'],
  ['/homework/1', 'Sign in'],
  ['/bonus/1', 'Create account'],
  ['/bonus/2', 'Create account'],
  ['/bonus/4', 'Create account'],
  ['/pulse', 'Sign in'],
] as const;

for (const [path, opener] of DIALOGS) {
  test(`${path}: the "${opener}" dialog keeps focus inside, Esc closes it and focus goes back`, async ({ page }) => {
    await page.goto(path);
    const dialog = page.getByRole('dialog');
    if (path === '/homework/1') {
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
    }
    const button = page.getByRole('button', { name: opener, exact: true });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    expect(await targetsBelow44(page)).toEqual([]);
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab');
      // Between the last and the first control the browser's own toolbar has its turn: then it is <body>.
      expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement!.closest('dialog') !== null)).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`the signed-in feed in ${scheme}: no axe violations, 44 px targets, no trap`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/homework/1');
    const dialog = page.getByRole('dialog', { name: 'Create account' });
    await dialog.getByLabel('Username').fill('keyboard_fan');
    await dialog.getByLabel('Email').fill('keyboard_fan@uit.edu.vn');
    await dialog.getByLabel('Password', { exact: true }).fill('supersecret');
    await dialog.getByLabel('Confirm password').fill('supersecret');
    await dialog.getByLabel('Confirm password').press('Enter');
    await expect(page.getByRole('region', { name: 'Incident stories' })).toBeVisible();
    await expect(page.getByText(/^Loading/)).toHaveCount(0);
    expect(await axeViolations(page)).toEqual([]);
    expect(await targetsBelow44(page)).toEqual([]);
    expect(await walkWithTab(page)).toEqual({ missed: [], withoutRing: [], cameRound: true });
  });
}
