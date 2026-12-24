import { describe, expect, it } from 'vitest';
import { firebaseConfig } from './env';

/** Unit tests are written for demo mode: real keys in apps/web/.env.local must not reach them. */
describe('the Vitest environment', () => {
  it('has no VITE_* values from env files', () => {
    expect(import.meta.env.MODE).toBe('test');
    expect(Object.keys(import.meta.env).filter((k) => k.startsWith('VITE_'))).toEqual([]);
  });

  it('runs the app in demo mode', () => {
    expect(firebaseConfig()).toBeNull();
  });
});
