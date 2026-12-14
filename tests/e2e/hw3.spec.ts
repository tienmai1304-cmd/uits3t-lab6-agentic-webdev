import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

const counter = (page: Page) => page.locator('[aria-live="polite"]').filter({ hasText: /in a row for Man Dan FC/ });
const table = (page: Page) => page.getByRole('table', { name: /League table after matchday/ });
const row = (page: Page, club: string) => table(page).getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(club) }) });

test.beforeEach(async ({ page }) => {
  await page.goto('/homework/3');
  await expect(page.getByRole('heading', { level: 1, name: /Streak Tracker/ })).toBeVisible();
});

test('initial state: 5-match losing run, 9th, captioned table, no axe violations', async ({ page }) => {
  await expect(counter(page)).toHaveText(/^5 league defeats in a row for Man Dan FC$/);
  await expect(counter(page)).toHaveAttribute('aria-atomic', 'true');
  await expect(table(page)).toHaveAccessibleName('League table after matchday 11. Bottom 3 are relegated.');
  await expect(row(page, 'Man Dan FC')).toContainText('9th');
  await expect(row(page, 'Man Dan FC')).toContainText('down 1 place');
  await expect(page.getByRole('region', { name: /Fan reactions, use arrow keys/ })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});

test('simulate a loss → counter increments, table and stories update, axe stays clean', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const saltmarsh = row(page, 'Saltmarsh FC');
  await expect(saltmarsh.getByRole('cell').nth(1)).toHaveText('11'); // played
  await expect(page.getByText('Next fixture · matchday 12: Man Dan FC v Saltmarsh FC')).toBeVisible();

  await page.getByRole('button', { name: 'Simulate a loss' }).click();

  await expect(counter(page)).toHaveText(/^6 league defeats in a row for Man Dan FC$/);
  await expect(page.getByRole('status').filter({ hasText: 'Matchday 12 result' })).toHaveText(
    'Matchday 12 result: Man Dan FC 1–2 Saltmarsh FC.',
  );
  await expect(table(page)).toHaveAccessibleName(/after matchday 12/);
  await expect(row(page, 'Man Dan FC').getByRole('cell').nth(1)).toHaveText('11'); // played 10 → 11
  await expect(row(page, 'Man Dan FC').getByRole('cell').last()).toHaveText(/no change/);
  await expect(saltmarsh.getByRole('cell').nth(1)).toHaveText('12');
  await expect(saltmarsh.getByRole('cell').nth(6)).toHaveText('8'); // points 5 → 8
  await expect(page.getByText(/^Furious: Man Dan FC 1–2 Saltmarsh FC/)).toBeVisible();
  await expect(page.getByText('Next fixture · matchday 13', { exact: false })).toBeVisible();

  // A second loss keeps counting (synthetic matchday 13).
  await page.getByRole('button', { name: 'Simulate a loss' }).click();
  await expect(counter(page)).toHaveText(/^7 league defeats in a row/);

  expect(await axeViolations(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('a draw ends the streak and the form guide says so in words', async ({ page }) => {
  await page.getByRole('button', { name: 'Simulate a draw' }).click();
  await expect(counter(page)).toHaveText(/^0 league defeats in a row/);
  const form = page.getByRole('list', { name: /results, oldest first/ });
  await expect(form.getByRole('listitem').last()).toHaveText('Ddrew');
  await expect(page.getByText('Longest this season: 5 defeats', { exact: false })).toBeVisible();
});
