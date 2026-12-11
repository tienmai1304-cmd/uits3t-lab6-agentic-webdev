import { expect, test } from '@playwright/test';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('auth dialog: keyboard, labels, Esc to close and register flow', async ({ page }) => {
  await page.goto('/exercises/0-1');
  await page.getByRole('button', { name: 'Create account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create account' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Create account' }).click();
  await dialog.getByLabel('Username').fill('tien');
  await dialog.getByLabel('Email').fill('tien@uit.edu.vn');
  await dialog.getByLabel('Password', { exact: true }).fill('supersecret');
  await dialog.getByLabel('Confirm password').fill('supersecret');
  await dialog.getByLabel('Confirm password').press('Enter');
  await expect(page.getByText('Signed in as tien')).toBeVisible();
});

test('feed: delta broadcast prepends once and duplicate _id is ignored', async ({ page }) => {
  await page.goto('/exercises/0-2');
  const posts = page.getByRole('list', { name: 'Evidence feed' }).getByRole('article');
  await expect(posts).toHaveCount(2);
  await page.getByRole('button', { name: 'New post' }).click();
  await expect(posts).toHaveCount(3);
  await page.getByRole('button', { name: 'Duplicate _id' }).click();
  await page.getByRole('button', { name: 'Invalid payload' }).click();
  await expect(posts).toHaveCount(3);
  await expect(page.getByText('rejected: 1')).toBeVisible();
  const verify = posts.first().getByRole('button', { name: 'Verify evidence' });
  await verify.click();
  await expect(posts.first().getByRole('button', { name: 'Remove verification' })).toHaveAttribute('aria-pressed', 'true');
});

test('signed direct upload: sign → PUT to bucket → post saved', async ({ page }) => {
  await page.goto('/exercises/0-1');
  await page.getByRole('button', { name: 'Create account' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Username').fill('uploader');
  await dialog.getByLabel('Email').fill('up@uit.edu.vn');
  await dialog.getByLabel('Password', { exact: true }).fill('supersecret');
  await dialog.getByLabel('Confirm password').fill('supersecret');
  await dialog.getByRole('button', { name: 'Create account' }).click();
  // Client-side navigation keeps the in-memory demo session.
  await page.getByRole('link', { name: 'Ex 1', exact: true }).click();
  await page.getByLabel('Upload verified evidence').setInputFiles({ name: 'e.png', mimeType: 'image/png', buffer: PNG });
  await page.getByLabel('Caption').fill('round 12 scoreboard');
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.getByText('Done — post saved')).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Upload progress' })).toHaveAttribute('value', '100');
});

test('API guardrails answer 401 / 400 as specified', async ({ request }) => {
  const sign = (data: object, headers: Record<string, string> = {}) =>
    request.post('http://127.0.0.1:4000/api/v2/media/sign', { data, headers });
  expect((await sign({ mimeType: 'image/png', size: 10 })).status()).toBe(401);
  const auth = { Authorization: 'Bearer demo-token.demo-123e4567-e89b-12d3-a456-426614174000' };
  expect((await sign({ mimeType: 'image/png', size: 6 * 1024 * 1024 }, auth)).status()).toBe(400);
  expect((await sign({ mimeType: 'image/png', size: 100 }, auth)).status()).toBe(200);
});
