import { describe, expect, it, vi } from 'vitest';
import { createDemoAuthClient } from './demoAuthClient';

describe('demo auth client', () => {
  it('registers, emits state, signs out and rejects wrong passwords', async () => {
    const client = createDemoAuthClient();
    const listener = vi.fn();
    const off = client.onChange(listener);
    await client.register('a@uit.edu.vn', 'password1', 'tien');
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ email: 'a@uit.edu.vn', displayName: 'tien' }));
    expect(await client.getIdToken()).toMatch(/^demo-token\./);
    await client.signOut();
    expect(listener).toHaveBeenLastCalledWith(null);
    await expect(client.signIn('a@uit.edu.vn', 'wrong')).rejects.toThrow(/Invalid/);
    off();
  });
});
