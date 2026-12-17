import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        extends: './apps/web/vite.config.ts',
        test: {
          name: 'web',
          root: './apps/web',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}', 'security/**/*.test.ts'],
          setupFiles: ['./src/test/setup.ts'],
          // Vitest stubs CSS by default; `?raw` imports (token contrast test) need the real text.
          css: { include: [/\.css\?raw$/] },
        },
      },
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['apps/api/src/**/*.test.ts', 'packages/*/src/**/*.test.ts'],
        },
      },
    ],
  },
});
