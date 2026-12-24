import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { securityHeadersPlugin } from './security/plugin.ts';

/**
 * Modes that must always run the app in demo mode: Vitest ("test") and the local Playwright,
 * preview and Lighthouse runs ("demo"). They read no .env file at all, so real keys in
 * .env.local never reach a test. A plain `vite build` (Netlify) still reads the environment.
 */
const DEMO_MODES: ReadonlySet<string> = new Set(['test', 'demo']);

export default defineConfig(({ mode }) => ({
  ...(DEMO_MODES.has(mode) ? { envDir: false as const } : {}),
  plugins: [react(), securityHeadersPlugin()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
}));
