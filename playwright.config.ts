import { defineConfig, devices } from '@playwright/test';

const channel = process.env.PW_CHANNEL; // e.g. "chrome" to reuse a local Chrome

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // All pages come unbundled from one dev server. With a worker per two threads (the default) the
  // first pages of a run took over 15 s on a 16-thread machine and ran into the 5 s limits.
  ...(process.env.CI ? {} : { workers: 4 }),
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) } }],
  webServer: [
    {
      command: 'npm run start -w @lab6/api',
      url: 'http://127.0.0.1:4000/api/health',
      reuseExistingServer: !process.env.CI,
      env: { ALLOW_DEMO_AUTH: 'true' },
    },
    {
      // Demo mode: no .env file is read, so real keys never reach the tests.
      command: 'npm run dev -w @lab6/web -- --strictPort --mode demo',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
    },
  ],
});
