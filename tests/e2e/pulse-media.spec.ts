import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { axeViolations, SEED_ID, signIn, watchConsole } from './pulse.helpers';

const MP4 = readFileSync('apps/web/public/pulse/handcam-demo.mp4');

test('reel plays, the HUD follows the video and captions load', async ({ page }) => {
  const problems = watchConsole(page);
  await page.goto('/pulse/reels');
  const reel = page.getByRole('article', { name: /20-shot spray/ });
  const video = reel.locator('video');
  // Other tests upload reels, which push this one down; loading only starts near the viewport.
  await reel.scrollIntoViewIfNeeded();
  await expect(video).toHaveAttribute('preload', 'metadata');

  // Seek while paused: the overlay must match the frame, not only a running clock.
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.currentTime = 2.5;
    await new Promise((r) => v.addEventListener('seeked', r, { once: true }));
  });
  await expect(reel.locator('.hud-text')).toContainText(/2\.(48|5\d) s {2}shots 1[56]\/20/);
  const cues = await video.evaluate((v: HTMLVideoElement) => v.textTracks[0]?.cues?.length);
  expect(cues).toBe(3);

  await video.evaluate((v: HTMLVideoElement) => {
    v.muted = true;
    v.currentTime = 0;
    return v.play();
  });
  await expect(reel.locator('.hud-text')).toContainText('fps shown', { timeout: 10_000 });
  await video.evaluate((v: HTMLVideoElement) => v.pause());
  expect(await axeViolations(page)).toEqual([]);
  expect(problems).toEqual([]);
});

test('upload: the file goes to storage, not to a Pulse API route, and the reel appears', async ({ page }) => {
  const title = `Desk clip ${Date.now()}`;
  const apiBodies: number[] = [];
  let stored = 0;
  page.on('request', (r) => {
    const size = r.postDataBuffer()?.length ?? 0;
    if (r.url().includes('/api/v2/')) apiBodies.push(size);
    if (r.method() === 'PUT') stored += 1;
  });
  await page.goto('/pulse/reels');
  await signIn(page, 'reel_author');
  await page.getByRole('button', { name: 'Upload a reel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Upload a reel' });
  await dialog.getByLabel(/^Video/).setInputFiles({ name: 'fake.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video at all') });
  await dialog.getByLabel('Title').fill(title);
  await dialog.getByRole('button', { name: 'Publish reel' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('This file is not an MP4 video.');
  expect(await axeViolations(page)).toEqual([]);

  await dialog.getByLabel(/^Video/).setInputFiles({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: MP4 });
  await dialog.getByRole('button', { name: 'Publish reel' }).click();
  await expect(dialog).toBeHidden({ timeout: 15_000 });
  const reel = page.getByRole('article', { name: title });
  await expect(reel).toBeVisible();
  await expect(reel.locator('source')).toHaveAttribute('src', /\/dev-bucket\/reels\/demo-.*\.mp4$/);
  expect(stored).toBe(1);
  expect(Math.max(...apiBodies)).toBeLessThan(5_000);
});

test('petition: a signature whose answer was lost can be sent again safely', async ({ page }) => {
  await page.goto(`/pulse/dossier/${SEED_ID}`);
  await signIn(page, 'petition_fan');
  const panel = page.getByRole('region', { name: 'Petition' });
  const read = async () => Number((await panel.locator('strong').innerText()).replace(/\D/g, ''));
  const before = await read();

  // The server stores the signature, but the answer is lost on the way back.
  let lost = false;
  await page.route('**/petition', async (route) => {
    if (route.request().method() !== 'POST' || lost) return route.continue();
    lost = true;
    await route.fetch();
    await route.abort('connectionreset');
  });
  await panel.getByRole('button', { name: 'Sign the petition' }).click();
  await expect(panel.getByRole('alert')).toContainText('will not count you twice');
  await panel.getByRole('button', { name: 'Try again' }).click();
  await expect(panel.getByText('You signed this petition.')).toBeVisible();
  // Other tests may sign at the same time, so ask the server instead of assuming before + 1 exactly.
  expect(await read()).toBeGreaterThanOrEqual(before + 1);
  const stored = (await (await page.request.get(`/api/v2/pulse/dossiers/${SEED_ID}`)).json()) as { petitionCount: number };
  expect(stored.petitionCount).toBeGreaterThanOrEqual(before + 1);
  expect(await axeViolations(page)).toEqual([]);
});

test('tracker: a simulated loss updates the tracker and the home page', async ({ page }) => {
  await page.goto('/pulse/tracker');
  await page.getByRole('button', { name: 'Simulate a loss' }).click();
  await expect(page.getByText(/6\s+league defeats in a row/)).toBeVisible();
  await page.getByRole('navigation', { name: 'Pulse' }).getByRole('link', { name: 'Home' }).click();
  await expect(page.getByText(/have lost 6 league matches in a row/)).toBeVisible();
});
