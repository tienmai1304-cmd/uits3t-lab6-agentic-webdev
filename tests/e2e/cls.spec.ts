import { expect, test } from '@playwright/test';

/**
 * Regression test for layout shift on long, lazily loaded routes: when the page
 * becomes taller than the viewport a classic scrollbar appears, and without
 * `scrollbar-gutter: stable` the centred frame jumps sideways (Lighthouse CLS ≈ 0.8).
 */
// Playwright hides scrollbars in headless Chromium; Lighthouse (and users) do not.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

// Content arriving and fonts swapping cost little each, but add up to much more when they share a frame.
// With the delayed API below they never do, so the Pulse pages get a stricter limit than Google's 0.1.
const ROUTES = [
  ['/homework/2', 0.1],
  ['/homework/3', 0.1],
  ['/exercises/2-2', 0.1],
  ['/pulse', 0.05],
  ['/pulse/dossiers', 0.05],
  ['/pulse/reels', 0.05],
  ['/pulse/dossier/64b000000000000000000001', 0.05],
] as const;

for (const [route, limit] of ROUTES) {
  test(`${route} keeps cumulative layout shift under ${limit} while loading`, async ({ page }) => {
    await page.setViewportSize({ width: 1350, height: 940 });
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
          if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    // A fast local API answers before the first paint and hides shifts that real users get.
    await page.route('**/api/v2/**', async (r) => {
      await new Promise((done) => setTimeout(done, 600));
      await r.continue();
    });
    await page.goto(route);
    await expect(page.locator('.exercise-pager, .dossier-card, .reel-video, .petition').first()).toBeVisible();
    await page.waitForTimeout(500);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls).toBeLessThan(limit);
  });
}
