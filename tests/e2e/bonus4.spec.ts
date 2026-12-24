import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Runs one side to its end while typing and clicking, and returns what the page reports. */
async function run(page: Page, mode: 'Naive' | 'Batched') {
  await page.getByRole('button', { name: `Run ${mode.toLowerCase()}` }).click();
  const status = page.getByRole('status');
  await expect(page.getByLabel('Type here while a stream runs')).toBeFocused();
  while (!(await status.textContent())?.includes('finished')) {
    await page.keyboard.type('ab', { delay: 60 });
    await page.getByRole('button', { name: /Or click here/ }).click();
    await page.getByLabel('Type here while a stream runs').focus();
  }
  await expect(status).toContainText(`${mode} run finished`);
  const [, updates, tokens] = /: (\d+) screen updates for (\d+) tokens/.exec((await status.textContent()) ?? '')!;
  const results = page.getByLabel(`${mode} results`);
  const words = await page.getByRole('region', { name: new RegExp(`^${mode}.*streamed text$`) }).evaluate((el) => el.textContent!.trim().split(/\s+/).length);
  return { updates: Number(updates), tokens: Number(tokens), words, seconds: parseFloat((await results.locator('dd').nth(2).textContent())!), slowest: await results.locator('dd').first().textContent() };
}

test('one side runs at a time, each with its own delay, and batching saves renders without losing tokens', async ({ page }) => {
  test.slow();
  await page.goto('/bonus/4');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('INP hardening');
  await expect(page.getByLabel('Naive results')).toContainText('not run yet');

  const naive = await run(page, 'Naive');
  await expect(page.getByLabel('Batched results')).toContainText('not run yet');
  const batched = await run(page, 'Batched');
  console.log(JSON.stringify({ naive, batched, page: await page.getByText(/^Page INP/).textContent() }));

  for (const side of [naive, batched]) {
    expect(side.tokens).toBe(400);
    expect(side.words).toBe(400);
    expect(side.slowest).toMatch(/^(\d+ ms|nothing above 16 ms)$/);
  }
  // No timing limits here, CI machines differ. The number of renders does not depend on speed.
  expect(batched.updates).toBeLessThan(naive.updates);
  await expect(page.getByText(/^Page INP/)).toContainText('ms');
});

test('/bonus/4 is linked from home and has no axe violations', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Open Bonus A4' }).click();
  await expect(page.getByRole('button', { name: 'Run naive' })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
