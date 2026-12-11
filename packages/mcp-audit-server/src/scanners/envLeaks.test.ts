import { describe, expect, it } from 'vitest';
import { gitignoreCoversEnv, mask, scanForLeaks } from './envLeaks.ts';

describe('scanForLeaks', () => {
  it('detects a planted R2 secret assignment and masks it', () => {
    const files = [{ path: 'src/upload.ts', content: `const cfg = {\n  secretAccessKey: "r2SuperSecretValue123456789"\n};` }];
    const out = scanForLeaks(files, '.env');
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'generic-secret-assignment', line: 2 });
    expect(out[0]!.excerpt).not.toContain('SuperSecretValue123456789');
  });

  it('detects AWS keys, dead Heroku URLs and VITE_ secrets', () => {
    const files = [
      { path: 'a.ts', content: 'const k = "AKIAABCDEFGHIJKLMNOP";' },
      { path: 'b.ts', content: "fetch('https://lab6-api.herokuapp.com/posts')" },
      { path: '.env.example', content: 'VITE_R2_SECRET_KEY=abc' },
    ];
    expect(scanForLeaks(files, '.env').map((f) => f.kind)).toEqual(['aws-access-key', 'heroku-url', 'secret-in-client-env']);
  });

  it('flags a .env file when .gitignore does not cover it', () => {
    const files = [{ path: 'apps/api/.env', content: 'PORT=4000' }];
    expect(scanForLeaks(files, 'node_modules').map((f) => f.kind)).toEqual(['env-not-gitignored']);
    expect(scanForLeaks(files, '.env\n')).toEqual([]);
  });

  it('does not flag autocomplete tokens like new-password (regression)', () => {
    const code = "autoComplete: mode === 'register' ? 'new-password' : 'current-password',";
    expect(scanForLeaks([{ path: 'AuthForm.tsx', content: code }], '.env')).toEqual([]);
  });

  it('returns nothing for clean code', () => {
    expect(scanForLeaks([{ path: 'x.ts', content: 'const key = import.meta.env.VITE_PUSHER_KEY;' }], '.env')).toEqual([]);
  });

  it('helpers behave', () => {
    expect(gitignoreCoversEnv('.env.*\n')).toBe(true);
    expect(mask('short')).toBe('****');
  });
});
