// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveConfig } from 'vite';
import { readHeaderEnv } from './plugin';

const configFile = fileURLToPath(new URL('../vite.config.ts', import.meta.url));

/** A throwaway project folder whose .env.local holds fake keys, so the real one is never involved. */
let root = '';
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'lab6-env-'));
  writeFileSync(
    join(root, '.env.local'),
    ['VITE_FIREBASE_API_KEY=fake-firebase-key', 'VITE_PUSHER_KEY=fake-pusher-key', 'VITE_PUSHER_CLUSTER=zz1', 'UPLOAD_ORIGIN=https://fake-bucket.example.com'].join('\n'),
  );
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const resolve = (mode: string, command: 'build' | 'serve') => resolveConfig({ configFile, root, mode, logLevel: 'silent' }, command);

describe('env files and the build mode', () => {
  it('a normal production build reads the env files (Netlify relies on this)', async () => {
    const config = await resolve('production', 'build');
    expect(config.env.VITE_FIREBASE_API_KEY).toBe('fake-firebase-key');
    expect(readHeaderEnv(config).UPLOAD_ORIGIN).toBe('https://fake-bucket.example.com');
  });

  it.each([
    ['test', 'serve'],
    ['demo', 'build'],
    ['demo', 'serve'],
  ] as const)('mode %s (%s) ignores every env file', async (mode, command) => {
    const config = await resolve(mode, command);
    expect(config.envDir).toBe(false);
    expect(Object.keys(config.env).filter((k) => k.startsWith('VITE_'))).toEqual([]);
    expect(readHeaderEnv(config).UPLOAD_ORIGIN).toBeUndefined();
  });
});
