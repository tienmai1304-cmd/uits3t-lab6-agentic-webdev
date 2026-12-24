import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Demo auth is in-memory: every test registers a fresh account through the gate dialog. */
async function registerThroughGate(page: Page, username: string) {
  await page.goto('/homework/1');
  const dialog = page.getByRole('dialog', { name: 'Create account' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Username').fill(username);
  await dialog.getByLabel('Email').fill(`${username}@uit.edu.vn`);
  await dialog.getByLabel('Password', { exact: true }).fill('supersecret');
  await dialog.getByLabel('Confirm password').fill('supersecret');
  await dialog.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`Signed in as ${username}`)).toBeVisible();
}

async function compose(page: Page, caption: string) {
  await page.getByLabel('Caption').fill(caption);
  await page.getByLabel(/^Image/).setInputFiles({ name: 'evidence.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Post evidence' }).click();
}

test('signed-out visitors get the auth dialog and the gate is accessible', async ({ page }) => {
  await page.goto('/homework/1');
  await expect(page.getByRole('dialog', { name: 'Create account' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Evidence feed' })).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);
});

test('sign in (demo) → upload → card appears once → verify → axe clean, zero console warnings', async ({ page }) => {
  const consoleProblems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleProblems.push(`${m.type()}: ${m.text()}`);
  });
  const caption = `Round 12 desync proof ${Date.now()}`;

  await registerThroughGate(page, 'himass_fan');
  const carousel = page.getByRole('region', { name: /Incident stories/ });
  await expect(carousel).toHaveAttribute('aria-roledescription', 'carousel');
  await page.getByRole('button', { name: 'Next incident stories' }).click();

  await compose(page, caption);
  const feed = page.getByRole('list', { name: 'Evidence feed' });
  const card = feed.getByRole('article').filter({ hasText: caption });
  // Optimistic card, then the server post (in demo mode the Pusher echo is replayed before our confirm).
  await expect(card).toHaveCount(1);
  await expect(card).not.toHaveAttribute('aria-busy', 'true');
  await expect(card.getByRole('img', { name: caption })).toHaveAttribute('src', /dev-bucket\/evidence\//);
  await page.waitForTimeout(300); // give a late duplicate the chance to show up
  await expect(card).toHaveCount(1);

  const verify = card.getByRole('button', { name: 'Verify evidence' });
  await expect(verify).toHaveAttribute('aria-pressed', 'false');
  await verify.click();
  await expect(verify).toHaveAttribute('aria-pressed', 'true');
  await expect(card.getByText('0 likes · 1 verification')).toBeVisible();

  // The toggle was persisted by PATCH /api/v2/posts/:id/verify, not only flipped locally.
  const api = await page.request.get('/api/v2/posts');
  const items = (await api.json()).items as { caption: string; verifiedBy: string[] }[];
  expect(items.find((p) => p.caption === caption)?.verifiedBy).toHaveLength(1);

  expect(await axeViolations(page)).toEqual([]);

  await card.getByRole('link', { name: 'Open post by @himass_fan' }).click();
  await expect(page).toHaveURL(/\/homework\/1\/post\/[^/]+$/);
  const lightbox = page.getByRole('dialog', { name: 'Evidence by @himass_fan' });
  await expect(lightbox.getByRole('img', { name: caption })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/homework\/1$/);

  expect(consoleProblems).toEqual([]);
});

test('failed upload rolls back into a role=alert banner and Retry publishes it', async ({ page }) => {
  let failNextSign = true;
  await page.route('**/api/v2/media/sign', async (route) => {
    if (failNextSign) {
      failNextSign = false;
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Storage unavailable' }) });
    } else {
      await route.continue();
    }
  });
  const caption = `Retry me ${Date.now()}`;
  await registerThroughGate(page, 'retry_fan');
  await compose(page, caption);

  const banner = page.getByRole('alert').filter({ hasText: 'could not be published' });
  await expect(banner).toContainText('Storage unavailable');
  const feed = page.getByRole('list', { name: 'Evidence feed' });
  await expect(feed.getByRole('article').filter({ hasText: caption })).toHaveCount(0);

  await banner.getByRole('button', { name: `Retry “${caption}”` }).click();
  await expect(banner).toHaveCount(0);
  await expect(feed.getByRole('article').filter({ hasText: caption })).toHaveCount(1);
});
