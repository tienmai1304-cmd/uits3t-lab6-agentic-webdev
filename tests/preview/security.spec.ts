import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { SEED_ID, signIn } from '../e2e/pulse.helpers';

/** Everything the browser blocked, reported by the page itself. */
async function recordViolations(page: Page) {
  const seen: string[] = [];
  await page.exposeFunction('reportViolation', (text: string) => seen.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      void (window as unknown as { reportViolation: (t: string) => void }).reportViolation(`${e.effectiveDirective} ${e.blockedURI} ${location.pathname}`);
    });
  });
  return seen;
}

const PATHS = ['/', '/exercises/0-2', '/homework/1', '/homework/2', '/homework/3', '/bonus/1', '/bonus/2', '/bonus/3', '/bonus/4', '/pulse', '/pulse/dossiers', `/pulse/dossier/${SEED_ID}`, '/pulse/reels', '/pulse/tracker'];

test('every page renders under the production CSP without a single violation', async ({ page }) => {
  test.slow();
  const violations = await recordViolations(page);
  for (const path of PATHS) {
    const res = await page.goto(path);
    expect(res?.headers()['content-security-policy'], path).toContain("default-src 'none'");
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
  }
  expect(violations).toEqual([]);
});

test('the policy is enforced: injected code does not run', async ({ page }) => {
  const violations = await recordViolations(page);
  await page.goto('/pulse');
  const ran = await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.injected = true';
    document.body.append(script);
    return 'injected' in window;
  });
  expect(ran).toBe(false);
  await expect.poll(() => violations.join()).toContain('script-src');
});

test('an offline post is stored, previewed and sent under the CSP', async ({ page, context }) => {
  const violations = await recordViolations(page);
  await page.goto('/bonus/1');
  await page.getByRole('button', { name: 'Create account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create account' });
  await dialog.getByLabel('Username').fill('csp_offline');
  await dialog.getByLabel('Email').fill('csp_offline@uit.edu.vn');
  await dialog.getByLabel('Password', { exact: true }).fill('supersecret');
  await dialog.getByLabel('Confirm password').fill('supersecret');
  await dialog.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('button', { name: 'Post evidence' })).toBeVisible();

  const caption = `CSP offline ${Date.now()}`;
  await context.setOffline(true);
  await page.getByLabel('Caption').fill(caption);
  await page.getByLabel(/^Image/).setInputFiles('apps/api/src/test/fixtures/plain.jpg');
  await page.getByRole('button', { name: 'Post evidence' }).click();
  const card = page.getByRole('list', { name: 'Evidence feed' }).getByRole('article').filter({ hasText: caption });
  await expect(card).toContainText('Pending sync');
  const width = () => card.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth);
  await expect.poll(width).toBeGreaterThan(0);

  await context.setOffline(false);
  await expect(card.getByRole('img')).toHaveAttribute('src', /dev-bucket\/evidence\//);
  await expect.poll(width).toBeGreaterThan(0);
  await expect(card).toHaveCount(1);
  expect(violations).toEqual([]);
});

test('signing in, captions, HUD and a direct upload all work under the CSP', async ({ page }) => {
  const violations = await recordViolations(page);
  await page.goto('/pulse/reels');
  const reel = page.getByRole('article', { name: /20-shot spray/ });
  await reel.scrollIntoViewIfNeeded();
  await expect.poll(() => reel.locator('video').evaluate((v: HTMLVideoElement) => v.textTracks[0]?.cues?.length ?? 0)).toBeGreaterThan(0);

  await signIn(page, 'csp_fan');
  await page.getByRole('button', { name: 'Upload a reel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Upload a reel' });
  const title = `CSP clip ${Date.now()}`;
  await dialog.getByLabel('Title').fill(title);
  await dialog.getByLabel(/^Video/).setInputFiles({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: readFileSync('apps/web/public/pulse/handcam-demo.mp4') });
  await dialog.getByRole('button', { name: 'Publish reel' }).click();
  const mine = page.getByRole('article', { name: title });
  await expect(mine).toBeVisible();
  await expect.poll(() => mine.locator('video').evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
  expect(violations).toEqual([]);
});
