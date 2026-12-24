import { describe, expect, it } from 'vitest';
import { demoAuthAllowed, loadEnv, pusherConfig } from './config.js';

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
