import { describe, expect, it, vi } from 'vitest';

describe('VITE_SENTRY_* env parsing', () => {
  it('treats an empty DSN as missing and coerces the sample rate', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_SENTRY_DSN', '');
    vi.stubEnv('VITE_SENTRY_TRACES_SAMPLE_RATE', '0.3');
    const { env } = await import('./env');
    expect(env.VITE_SENTRY_DSN).toBeUndefined();
    expect(env.VITE_SENTRY_TRACES_SAMPLE_RATE).toBe(0.3);
    vi.unstubAllEnvs();
  });

  it('rejects a DSN that is not a URL', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_SENTRY_DSN', 'not-a-url');
    await expect(import('./env')).rejects.toThrow();
    vi.unstubAllEnvs();
  });
});
