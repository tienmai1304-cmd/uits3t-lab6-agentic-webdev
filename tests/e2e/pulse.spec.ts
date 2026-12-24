import { expect, test } from '@playwright/test';
import { axeViolations, SEED_ID, signIn, smallTargets, watchConsole } from './pulse.helpers';

const ROUTES = [
  ['/pulse', /Check the evidence/],
  ['/pulse/dossiers', 'Dossiers'],
  [`/pulse/dossier/${SEED_ID}`, /Handcam and telemetry comparison/],
  ['/pulse/reels', 'Handcam reels'],
  ['/pulse/tracker', /Man Dan FC/],
] as const;

for (const [path, heading] of ROUTES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${path} in ${scheme}: no axe violations, small targets, overflow or console noise`, async ({ page }) => {
      const problems = watchConsole(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await expect(page.getByText(/^Loading/)).toHaveCount(0);
      await expect(page.locator('.pulse')).toHaveAttribute('data-theme', scheme);
      expect(await axeViolations(page)).toEqual([]);
      expect(await smallTargets(page)).toEqual([]);

      await page.setViewportSize({ width: 360, height: 740 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      expect(await axeViolations(page)).toEqual([]);
      expect(problems).toEqual([]);
    });
  }
}

test('keyboard only: skip link, arrow keys through the list, Enter opens a dossier', async ({ page }) => {
  await page.goto('/pulse/dossiers');
  await expect(page.getByRole('article').first()).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  const links = page.locator('.dossier-link');
  for (let i = 0; i < 6 && !(await links.first().evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(links.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(links.last()).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/pulse\/dossier\/[0-9a-f]{24}$/);
  await expect(page.getByRole('main')).toBeFocused();
});

test('evidence is a side column when the dossier is wide and a drawer when it is narrow', async ({ page }) => {
  await page.goto(`/pulse/dossier/${SEED_ID}`);
  const drawer = page.getByRole('complementary', { name: 'Evidence' });
  await expect(drawer).toBeVisible();
  await expect(page.getByRole('button', { name: /^Evidence \(/ })).toBeHidden();

  // Narrow the container only: the viewport stays wide, so a media query would not react.
  await page.locator('.dossier-container').evaluate((el) => ((el as HTMLElement).style.width = '420px'));
  const toggle = page.getByRole('button', { name: /^Evidence \(/ });
  await expect(toggle).toBeVisible();
  await expect(drawer).toBeHidden();
  await toggle.click();
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'Evidence', exact: true })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(toggle).toBeFocused();
});

test('create → edit → send to review → delete a dossier', async ({ page }) => {
  const title = `Away final recording ${Date.now()}`;
  await page.goto('/pulse/dossiers');
  await signIn(page, 'dossier_author');
  await page.getByRole('button', { name: 'New dossier' }).click();
  const form = page.getByRole('dialog', { name: 'New dossier' });
  await form.getByLabel('Title').fill(title);
  await form.getByLabel('Summary').fill('Original file, recorded from the stands.');
  await form.getByRole('button', { name: 'Add evidence item' }).click();
  await form.getByLabel('Name').fill('Phone recording');
  await form.getByLabel('What it shows').fill('The last two minutes.');
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Create dossier' }).click();

  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Phone recording' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit dossier' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit dossier' });
  await edit.getByLabel('Title').fill(`${title} (final cut)`);
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: `${title} (final cut)` })).toBeVisible();
  await page.getByRole('button', { name: 'Send to review' }).click();
  await expect(page.getByText('Under review')).toBeVisible();

  await page.getByRole('button', { name: 'Delete dossier' }).click();
  await page.getByRole('dialog', { name: 'Delete this dossier?' }).getByRole('button', { name: 'Delete dossier' }).click();
  await expect(page).toHaveURL(/\/pulse\/dossiers$/);
  await expect(page.getByRole('link', { name: title })).toHaveCount(0);
});
