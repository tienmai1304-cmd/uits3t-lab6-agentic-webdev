import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cloudinaryConfig, csv, demoAuthAllowed, loadEnv, pusherConfig } from './config.js';
import { selectStorage } from './media/index.js';

describe('demo auth', () => {
  it.each([
    [{}, true],
    [{ NODE_ENV: 'production' }, false],
    [{ NODE_ENV: 'production', ALLOW_DEMO_AUTH: 'false' }, false],
    [{ NODE_ENV: 'production', ALLOW_DEMO_AUTH: 'true' }, true],
    [{ ALLOW_DEMO_AUTH: 'false' }, false],
  ])('%j → %s', (source, allowed) => {
    expect(demoAuthAllowed(loadEnv(source))).toBe(allowed);
  });
});

it('Pusher stays off until all four values are set', () => {
  const all = { PUSHER_APP_ID: '1', PUSHER_KEY: 'k', PUSHER_SECRET: 's', PUSHER_CLUSTER: 'ap1' };
  expect(pusherConfig(loadEnv(all))).toEqual({ appId: '1', key: 'k', secret: 's', cluster: 'ap1' });
  expect(pusherConfig(loadEnv({ ...all, PUSHER_SECRET: undefined }))).toBeNull();
});

describe('an empty value counts as not set', () => {
  /** Every key of the template, left blank, the way a copied .env.example often is. */
  const template = readFileSync(fileURLToPath(new URL('../.env.example', import.meta.url)), 'utf8');
  const keys = [...template.matchAll(/^#?\s?([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]!);

  it.each(['', '   '])('the API starts in demo mode when every template value is %j', (blank) => {
    expect(keys).toContain('R2_ENDPOINT');
    const env = loadEnv({ ...Object.fromEntries(keys.map((k) => [k, blank])), HOST: blank });
    expect(env.PORT).toBe(4000);
    expect(env.HOST).toBe('127.0.0.1');
    expect(env.PUBLIC_API_URL).toBe('http://127.0.0.1:4000');
    expect(csv(env.CORS_ORIGINS)).toEqual(['http://localhost:5173', 'http://localhost:4173']);
    expect(env.R2_ENDPOINT).toBeUndefined();
    expect(env.MONGODB_URI).toBeUndefined();
    expect(env.PULSE_CHANGE_STREAM).toBe('false');
    expect(demoAuthAllowed(env)).toBe(true);
    expect(pusherConfig(env)).toBeNull();
    expect(cloudinaryConfig(env)).toBeNull();
    expect(selectStorage(env).driver.name).toBe(selectStorage(loadEnv({})).driver.name);
  });

  it('a value that is set is still validated', () => {
    expect(() => loadEnv({ R2_ENDPOINT: 'not a url' })).toThrow();
  });
});
