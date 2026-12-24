import { expect, test, type BrowserContext, type Page, type Request } from '@playwright/test';
import { targetsBelow44 } from './a11y.helpers';
import { axeViolations } from './pulse.helpers';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/**
 * Demo accounts live in memory and get a random uid. With `accountId` the next one is known, so
 * a test can be the same person in two tabs or after a reload, as Firebase accounts are.
 */
async function open(page: Page, username: string, accountId?: string) {
  await page.goto('/bonus/1');
  await page.getByRole('button', { name: 'Create account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create account' });
  await dialog.getByLabel('Username').fill(username);
  await dialog.getByLabel('Email').fill(`${username}@uit.edu.vn`);
  await dialog.getByLabel('Password', { exact: true }).fill('supersecret');
  await dialog.getByLabel('Confirm password').fill('supersecret');
  if (accountId) {
    await page.evaluate((id) => {
      const real = crypto.randomUUID.bind(crypto);
      crypto.randomUUID = () => {
        crypto.randomUUID = real;
        return id as ReturnType<typeof real>;
      };
    }, accountId);
  }
  await dialog.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`Signed in as ${username}`)).toBeVisible();
  await expect(page.getByText('Loading feed…')).toHaveCount(0);
}

async function compose(page: Page, caption: string) {
  await page.getByLabel('Caption').fill(caption);
  await page.getByLabel(/^Image/).setInputFiles({ name: 'evidence.png', mimeType: 'image/png', buffer: PNG });
}
const postButton = (page: Page) => page.getByRole('button', { name: 'Post evidence' });
const cards = (page: Page, caption: string) => page.getByRole('list', { name: 'Evidence feed' }).getByRole('article').filter({ hasText: caption });
const badge = (page: Page) => page.getByText('Pending sync', { exact: true });

/** What the server really stored. */
async function stored(page: Page, caption: string) {
  const res = await page.request.get('/api/v2/posts?limit=50');
  return ((await res.json()).items as { caption: string }[]).filter((p) => p.caption === caption).length;
}

function recordPosts(target: Page | BrowserContext): string[] {
  const ids: string[] = [];
  (target as Page).on('request', (r: Request) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/v2/posts')) ids.push((r.postDataJSON() as { clientRequestId: string }).clientRequestId);
  });
  return ids;
}

test('offline: the card waits as "Pending sync", goes out once when online, and a reload shows exactly one', async ({ page, context }) => {
  const caption = `Offline proof ${Date.now()}`;
  const sent = recordPosts(page);
  await open(page, 'offline_fan');
  await context.setOffline(true);
  await compose(page, caption);
  await postButton(page).click();
  await expect(cards(page, caption)).toHaveCount(1);
  await expect(badge(page)).toBeVisible();
  await expect(page.getByText('Offline. 1 post is waiting for a connection.')).toBeVisible();
  await expect(postButton(page)).toBeEnabled();
  expect(await axeViolations(page)).toEqual([]);
  expect(sent).toEqual([]);

  await context.setOffline(false);
  await expect(badge(page)).toHaveCount(0);
  await expect(cards(page, caption)).toHaveCount(1);
  await expect(cards(page, caption).getByRole('img')).toHaveAttribute('src', /dev-bucket\/evidence\//);
  expect(sent).toHaveLength(1);

  await open(page, 'offline_fan_2');
  await expect(cards(page, caption)).toHaveCount(1);
  expect(await stored(page, caption)).toBe(1);
});

test('page load: a post left behind is sent after the same person signs in, and never for somebody else', async ({ page, context }) => {
  const caption = `Left behind ${Date.now()}`;
  const account = crypto.randomUUID();
  const sent = recordPosts(page);
  await open(page, 'returning_fan', account);
  await context.setOffline(true);
  await compose(page, caption);
  await postButton(page).click();
  await expect(badge(page)).toBeVisible();
  await page.goto('about:blank');
  await context.setOffline(false);

  await open(page, 'somebody_else');
  await expect(page.getByText('Online. Nothing is waiting.')).toBeVisible();
  await expect(cards(page, caption)).toHaveCount(0);
  expect(sent).toEqual([]);

  await open(page, 'returning_fan', account);
  await expect(cards(page, caption).getByRole('img')).toHaveAttribute('src', /dev-bucket\/evidence\//);
  await expect(cards(page, caption)).toHaveCount(1);
  expect(sent).toHaveLength(1);
  expect(await stored(page, caption)).toBe(1);
});

test('two tabs of one person: one request, and both show the post once', async ({ context }) => {
  const caption = `Two tabs ${Date.now()}`;
  const account = crypto.randomUUID();
  const [a, b] = [await context.newPage(), await context.newPage()];
  const sent = [...[a, b].map(recordPosts)];
  await open(a, 'tab_fan', account);
  await open(b, 'tab_fan', account);
  await context.setOffline(true);
  await compose(a, caption);
  await postButton(a).click();
  // The second tab hears about the queue and would send it too.
  await expect(badge(b)).toBeVisible();

  await context.setOffline(false);
  for (const tab of [a, b]) {
    await expect(badge(tab)).toHaveCount(0);
    await expect(cards(tab, caption)).toHaveCount(1);
  }
  expect(sent.flat()).toHaveLength(1);
  expect(await stored(a, caption)).toBe(1);
});

test('the answer gets lost after the server stored the post: the retry has the same id and adds nothing', async ({ page }) => {
  const caption = `Lost answer ${Date.now()}`;
  const sent = recordPosts(page);
  await open(page, 'unlucky_fan');
  let lose = true;
  await page.route('**/api/v2/posts', async (route) => {
    if (route.request().method() !== 'POST' || !lose) return route.fallback();
    lose = false;
    await route.fetch();
    await route.abort('connectionreset');
  });
  await compose(page, caption);
  await postButton(page).dblclick();
  await expect(cards(page, caption)).toHaveCount(1);
  await expect.poll(() => sent.length).toBe(2);
  await expect(cards(page, caption).getByRole('img')).toHaveAttribute('src', /dev-bucket\/evidence\//);
  await expect(cards(page, caption)).toHaveCount(1);
  expect(new Set(sent).size).toBe(1);
  expect(await stored(page, caption)).toBe(1);
});

test('a refusal is not retried by itself: Retry sends the same id, Discard forgets the post', async ({ page }) => {
  const [first, second] = [`Refused ${Date.now()}`, `Dropped ${Date.now()}`];
  const sent = recordPosts(page);
  await open(page, 'refused_fan');
  let refuse = true;
  await page.route('**/api/v2/posts', (route) =>
    refuse && route.request().method() === 'POST'
      ? route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Not today' }) })
      : route.fallback(),
  );
  const banner = page.getByRole('alert').filter({ hasText: 'could not be published' });
  for (const caption of [first, second]) {
    await compose(page, caption);
    await postButton(page).click();
    await expect(banner).toContainText(caption);
    await expect(cards(page, caption)).toHaveCount(0);
  }
  await expect(banner).toContainText('Not today');
  await page.waitForTimeout(1_500); // longer than the pause before an automatic retry
  expect(sent).toHaveLength(2);
  expect(await axeViolations(page)).toEqual([]);
  expect(await targetsBelow44(page)).toEqual([]);

  await banner.getByRole('button', { name: `Discard “${second}”` }).click();
  await expect(banner).not.toContainText(second);
  refuse = false;
  await banner.getByRole('button', { name: `Retry “${first}”` }).click();
  await expect(banner).toHaveCount(0);
  await expect(cards(page, first)).toHaveCount(1);
  // The card is there before the request goes out, so wait for the stored post.
  await expect.poll(() => stored(page, first)).toBe(1);
  expect(sent).toHaveLength(3);
  expect(sent[2]).toBe(sent[0]);
  expect(await stored(page, second)).toBe(0);
});

test('a slow upload does not hold back navigation', async ({ page }) => {
  await open(page, 'slow_fan');
  await page.route('**/api/v2/media/sign', () => {}); // never answered
  await compose(page, `Slow ${Date.now()}`);
  await postButton(page).click();
  await expect(page.getByRole('button', { name: 'Posting…' })).toBeDisabled();
  await page.getByRole('link', { name: 'Bonus A2 →' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Polyglot persistence');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`petition in ${scheme}: five identical requests count once, and the page has no axe violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, `petition_${scheme}`);
    const repeat = page.getByRole('button', { name: 'Sign with 5 identical requests' });
    await expect(repeat).toBeVisible();
    const answers: { status: number; count: number }[] = [];
    page.on('response', async (r) => {
      if (r.request().method() === 'POST' && r.url().endsWith('/petition')) answers.push({ status: r.status(), count: (await r.json()).petitionCount });
    });
    await repeat.click();
    await expect(page.getByText(/^5 requests, one signature: the server now counts \d+\.$/)).toBeVisible();
    await expect(page.getByText('You signed this petition.')).toBeVisible();
    await expect.poll(() => answers.length).toBe(5);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(await axeViolations(page)).toEqual([]);
    expect(await targetsBelow44(page)).toEqual([]);
  });
}

for (const path of ['/bonus/1', '/homework/1']) {
  test(`${path}: the signed-in feed fits a 360 px screen`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page, 'phone_fan');
    await compose(page, `Phone ${Date.now()}`);
    await postButton(page).click();
    if (path === '/homework/1') await page.getByRole('link', { name: 'HW 1' }).click();
    await expect(page.getByRole('article').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}
