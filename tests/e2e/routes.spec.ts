import { expect, test } from '@playwright/test';

const ROUTES = [
  ['0-1', 'React 19 createRoot'],
  ['0-2', 'Native FormData'],
  ['1-1', 'Replacing GridFS'],
  ['1-2', 'Express 5 Signing API'],
  ['2-1', 'Custom MCP Server'],
  ['2-2', 'ToolLoopAgent'],
  ['3-1', 'AGENTS.md Standard'],
  ['3-2', 'Job-Winning'],
] as const;

test('home lists every exercise and links to its route', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /Open exercise/ })).toHaveCount(ROUTES.length);
});

for (const [slug, title] of ROUTES) {
  test(`/exercises/${slug} renders without console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
    });
    await page.goto(`/exercises/${slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
    expect(errors).toEqual([]);
  });
}

const HOMEWORK = [
  ['1', 'Media Social Platform'],
  ['2', 'MCP Server'],
  ['3', 'Streak Tracker'],
] as const;

test('home links every homework route', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Open homework/ })).toHaveCount(HOMEWORK.length);
});

for (const [slug, title] of HOMEWORK) {
  test(`/homework/${slug} renders without console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
    });
    await page.goto(`/homework/${slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
    expect(errors).toEqual([]);
  });
}

test('unknown routes show the 404 page', async ({ page }) => {
  await page.goto('/exercises/9-9');
  await expect(page.getByRole('heading', { name: /404/ })).toBeVisible();
  await page.goto('/homework/9');
  await expect(page.getByRole('heading', { name: /404/ })).toBeVisible();
});
