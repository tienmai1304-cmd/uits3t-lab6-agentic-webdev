import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** Read from disk: Vite refuses to import .env* files into a module, on purpose. */
const template = readFileSync(join(import.meta.dirname, '../../.env.example'), 'utf8');

/** Every VITE_* key of the template, left blank, the way a copied .env.example often is. */
const KEYS = [...template.matchAll(/^#?\s?(VITE_[A-Z0-9_]+)=/gm)].map((m) => m[1]!);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('an empty VITE_* value counts as not set', () => {
  it.each(['', '   '])('the app loads in demo mode when every value is %j', async (blank) => {
    expect(KEYS).toContain('VITE_FIREBASE_API_KEY');
    for (const key of KEYS) vi.stubEnv(key, blank);
    vi.resetModules();
    const { env, firebaseConfig } = await import('./env');
    expect(firebaseConfig()).toBeNull();
    expect(env.VITE_PUSHER_KEY).toBeUndefined();
    expect(env.VITE_SENTRY_DSN).toBeUndefined();
    expect(env.VITE_SENTRY_TRACES_SAMPLE_RATE).toBeUndefined();
  });

  it('a value that is set is still validated', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'not a url');
    vi.resetModules();
    await expect(import('./env')).rejects.toThrow();
  });
});
