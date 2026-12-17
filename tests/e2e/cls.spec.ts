import { expect, test } from '@playwright/test';

/**
 * Regression test for layout shift on long, lazily loaded routes: when the page
 * becomes taller than the viewport a classic scrollbar appears, and without
 * `scrollbar-gutter: stable` the centred frame jumps sideways (Lighthouse CLS ≈ 0.8).
 */
// Playwright hides scrollbars in headless Chromium; Lighthouse (and users) do not.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

for (const route of ['/homework/2', '/homework/3', '/exercises/2-2', '/pulse', '/pulse/dossiers']) {
  test(`${route} keeps cumulative layout shift under 0.1 while loading`, async ({ page }) => {
    await page.setViewportSize({ width: 1350, height: 940 });
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
          if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(route);
    await expect(page.locator('.exercise-pager, .dossier-card').first()).toBeVisible();
    await page.waitForTimeout(500);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls).toBeLessThan(0.1);
  });
}
