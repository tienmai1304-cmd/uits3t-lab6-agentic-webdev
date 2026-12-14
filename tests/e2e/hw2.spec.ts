import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/homework/2');
  await expect(page.getByRole('heading', { level: 1, name: /MCP Server/ })).toBeVisible();
});

test('tool cards show permission badges and the recorded run, with no axe violations', async ({ page }) => {
  for (const name of ['scan_env_secrets', 'audit_wcag_route', 'propose_a11y_patch']) {
    await expect(page.getByRole('heading', { level: 3, name, exact: true })).toBeVisible();
  }
  await expect(page.getByText('Read-only', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Mutating · needs approval')).toBeVisible();

  const run = page.getByRole('list', { name: 'Recorded agent run' });
  await expect(run.getByText(/paused for a human/)).toHaveCount(3);
  await expect(run.getByText(/^Report for/)).toBeVisible();

  // Raw outputs are collapsed; opening one must stay accessible too.
  await run.getByText('Raw output of audit_wcag_route').click();
  await expect(run.getByRole('region', { name: 'Raw output of audit_wcag_route' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});

test('approval demo is keyboard operable and a denial is reported as not written', async ({ page }) => {
  const approve = page.getByRole('button', { name: 'Approve patch' });
  await approve.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('Approved: applyUnifiedDiff writes src/PostTools.tsx');
  await expect(page.getByRole('heading', { name: /Patch 2 of 3/ })).toBeVisible();

  await page.getByRole('button', { name: 'Deny patch' }).click();
  await expect(page.getByRole('status')).toContainText('not written and the patch is not retried');
  await approve.click();

  await expect(page.getByText('2 patches written, 1 denied and left untouched.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset approval demo' })).toBeFocused();
  const decisions = page.getByRole('list', { name: 'Your decisions' }).getByRole('listitem');
  await expect(decisions).toHaveText([
    'written button-name in src/PostTools.tsx',
    'not written image-name in src/PostTools.tsx',
    'written link-name in src/PostTools.tsx',
  ]);
  expect(await axeViolations(page)).toEqual([]);
});

test('the page has no console errors and passes axe on a narrow viewport', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole('heading', { name: /Patch 1 of 3/ })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  expect(errors).toEqual([]);
});
