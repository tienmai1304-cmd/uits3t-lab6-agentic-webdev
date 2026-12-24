import { expect, test, type Page } from '@playwright/test';
import { targetsBelow44, walkWithTab } from './a11y.helpers';
import { axeViolations } from './pulse.helpers';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function signUp(page: Page, username: string) {
  await page.goto('/bonus/2');
  await page.getByRole('button', { name: 'Create account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create account' });
  await dialog.getByLabel('Username').fill(username);
  await dialog.getByLabel('Email').fill(`${username}@uit.edu.vn`);
  await dialog.getByLabel('Password', { exact: true }).fill('supersecret');
  await dialog.getByLabel('Confirm password').fill('supersecret');
  await dialog.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`Signed in as ${username}`)).toBeVisible();
}

/** Somebody else's post, made the way the app does it: sign, upload, store. */
async function addPost(page: Page, caption: string): Promise<string> {
  const headers = { Authorization: `Bearer demo-token.demo-${crypto.randomUUID()}` };
  const signed = await (await page.request.post('/api/v2/media/sign', { headers, data: { mimeType: 'image/png', size: PNG.length } })).json();
  const upload = await page.request.put(signed.uploadUrl, { headers: { 'Content-Type': 'image/png' }, data: PNG });
  expect(upload.ok()).toBe(true);
  const res = await page.request.post('/api/v2/posts', { headers, data: { username: 'spammer', caption, mediaUrl: signed.publicUrl } });
  expect(res.status()).toBe(201);
  return (await res.json())._id;
}
const feedIds = async (page: Page) => ((await (await page.request.get('/api/v2/posts?limit=50')).json()).items as { _id: string }[]).map((p) => p._id);

async function openDesk(page: Page, username: string) {
  await signUp(page, username);
  await page.getByRole('button', { name: 'Become a moderator in this demo' }).click();
  await expect(page.getByRole('heading', { name: 'Moderation log' })).toBeVisible();
  await expect(page.getByText(/^Loading/)).toHaveCount(0);
}

test('a moderator hides a post and restores it: the public feed follows, the log keeps both', async ({ page }) => {
  const caption = `Spam ${crypto.randomUUID().slice(0, 8)}`;
  const id = await addPost(page, caption);
  expect(await feedIds(page)).toContain(id);
  await openDesk(page, 'mod_fan');

  await page.getByRole('button', { name: `Hide “${caption}”` }).click();
  const dialog = page.getByRole('dialog', { name: 'Hide this post' });
  await dialog.getByLabel('Reason').fill(`advertising ${id}`);
  await dialog.getByRole('button', { name: 'Hide post' }).click();
  const restore = page.getByRole('button', { name: `Restore “${caption}”` });
  await expect(restore).toBeVisible();
  // Closing the dialog gives the focus back to the button that opened it.
  await expect(restore).toBeFocused();
  expect(await feedIds(page)).not.toContain(id);
  expect((await page.request.get(`/api/v2/posts/${id}`)).status()).toBe(404);

  await restore.click();
  await page.getByRole('dialog', { name: 'Restore this post' }).getByLabel('Reason').fill(`mistake ${id}`);
  await page.getByRole('button', { name: 'Restore post' }).click();
  await expect(page.getByRole('button', { name: `Hide “${caption}”` })).toBeVisible();
  expect(await feedIds(page)).toContain(id);

  const rows = page.getByRole('region', { name: /Newest first/ }).getByRole('row').filter({ hasText: id });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Restored');
  await expect(rows.nth(1)).toContainText('Hidden');
});

test('without the role the page shows no tools and the API answers 403', async ({ page }) => {
  await signUp(page, 'plain_fan');
  await expect(page.getByRole('button', { name: 'Become a moderator in this demo' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Moderation log' })).toHaveCount(0);
  const headers = { Authorization: `Bearer demo-token.demo-${crypto.randomUUID()}` };
  expect((await page.request.get('/api/v2/moderation/log', { headers })).status()).toBe(403);
  expect((await page.request.put('/api/v2/moderation/posts/x/visibility', { headers, data: { hidden: true, reason: 'spam' } })).status()).toBe(403);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the moderation tools in ${scheme}: no axe violations, 44 px targets, no trap, nothing cut off at 360 px`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const caption = `Check ${crypto.randomUUID().slice(0, 8)}`;
    await addPost(page, caption);
    await openDesk(page, 'keys_fan');
    await page.getByRole('button', { name: `Hide “${caption}”` }).click();
    expect(await axeViolations(page)).toEqual([]);
    expect(await targetsBelow44(page)).toEqual([]);
    await page.getByLabel('Reason').fill('spam');
    await page.getByRole('button', { name: 'Hide post' }).click();
    await expect(page.getByRole('button', { name: `Restore “${caption}”` })).toBeVisible();
    await expect(page.getByRole('region', { name: /Newest first/ })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
    expect(await targetsBelow44(page)).toEqual([]);
    expect(await walkWithTab(page)).toEqual({ missed: [], withoutRing: [], cameRound: true });

    await page.setViewportSize({ width: 360, height: 740 });
    expect(await targetsBelow44(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    // Short words in the tables stay in one piece.
    const lines = await page.getByRole('cell', { name: 'Hidden', exact: true }).first().evaluate((cell) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return range.getClientRects().length;
    });
    expect(lines).toBe(1);
  });
}
