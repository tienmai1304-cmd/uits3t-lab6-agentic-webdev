import { describe, expect, it } from 'vitest';
import { createMemoryModeration } from './memoryStore.js';
import { hasRole } from './store.js';

it('roles are ordered: admin includes moderator, member does not', () => {
  expect(hasRole(['admin'], 'moderator')).toBe(true);
  expect(hasRole(['moderator'], 'moderator')).toBe(true);
  expect(hasRole(['member'], 'moderator')).toBe(false);
  expect(hasRole([], 'member')).toBe(false);
});

describe('in-memory moderation', () => {
  it('grants, repeats and revokes roles', async () => {
    const { roles } = createMemoryModeration();
    await roles.grant('u1', 'moderator');
    await roles.grant('u1', 'moderator');
    expect(await roles.rolesOf('u1')).toEqual(['moderator']);
    await roles.revoke('u1', 'moderator');
    expect(await roles.rolesOf('u1')).toEqual([]);
  });

  it('only appends, only for known people, and hands out copies', async () => {
    const { roles, audit } = createMemoryModeration();
    const entry = { actorUid: 'u1', action: 'post_hide', targetId: 'p1', reason: 'spam' } as const;
    await expect(audit.append(entry)).rejects.toThrow('known user');
    await roles.grant('u1', 'moderator');
    (await audit.append(entry)).reason = 'changed';
    await audit.append({ ...entry, targetId: 'p2' });
    expect((await audit.list({ limit: 10 })).map((r) => r.targetId)).toEqual(['p2', 'p1']);
    expect(await audit.list({ limit: 10, targetId: 'p1' })).toMatchObject([{ reason: 'spam' }]);
  });
});
