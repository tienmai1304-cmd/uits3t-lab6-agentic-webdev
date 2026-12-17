import { defineConfig, devices } from '@playwright/test';

const channel = process.env.PW_CHANNEL;

/** Tests that need the production build and its headers: `npm run test:preview`. */
export default defineConfig({
  testDir: 'tests/preview',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) } }],
  webServer: {
    command: 'npm run preview:stack',
    url: 'http://localhost:4173/pulse',
    reuseExistingServer: !process.env.CI,
    timeout: 90_000,
  },
});
