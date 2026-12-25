import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPostgresModeration } from './postgresStore.js';

/**
 * Runs against a real PostgreSQL with the migrations applied; skipped without POSTGRES_TEST_URL. CI starts one.
 * The audit log cannot be emptied, so every test uses its own ids.
 */
const url = process.env.POSTGRES_TEST_URL;

describe.skipIf(!url)('moderation on PostgreSQL', () => {
  if (url && !new URL(url).pathname.includes('test')) throw new Error('POSTGRES_TEST_URL must name a *test* database');
  const store = createPostgresModeration(url ?? 'postgresql://unused');
  const { roles, audit, prisma } = store;
  let uid = '';
  let targetId = '';
  beforeEach(() => {
    uid = `uid-${crypto.randomUUID()}`;
    targetId = crypto.randomUUID().slice(0, 24);
  });
  afterAll(() => store.close());

  const hide = () => audit.append({ actorUid: uid, action: 'post_hide', targetId, reason: "spam'; DROP TABLE users; --" });

  it('grants, repeats and revokes roles, also when two grants run at once', async () => {
    expect(await roles.rolesOf(uid)).toEqual([]);
    await roles.grant(uid, 'member');
    await Promise.all([roles.grant(uid, 'moderator'), roles.grant(uid, 'moderator')]);
    expect((await roles.rolesOf(uid)).sort()).toEqual(['member', 'moderator']);
    await roles.revoke(uid, 'moderator');
    expect(await roles.rolesOf(uid)).toEqual(['member']);
  });

  it('grants that run at once never collide, for a new person and a known one', async () => {
    // Many rounds: the first ones only open connections and run one after the other.
    for (let round = 0; round < 20; round += 1) {
      const person = `uid-${crypto.randomUUID()}`;
      await Promise.all([roles.grant(person, 'member'), roles.grant(person, 'moderator')]);
      await Promise.all([roles.grant(person, 'admin'), roles.grant(person, 'admin')]);
      expect((await roles.rolesOf(person)).sort()).toEqual(['admin', 'member', 'moderator']);
    }
  });

  it('writes a row with the text as it is, and reads one target newest first', async () => {
    await roles.grant(uid, 'moderator');
    const row = await hide();
    await audit.append({ actorUid: uid, action: 'post_restore', targetId, reason: 'mistake' });
    const rows = await audit.list({ limit: 10, targetId });
    expect(rows.map((r) => r.action)).toEqual(['post_restore', 'post_hide']);
    expect(rows[1]).toEqual(row);
    expect(rows[1]?.reason).toBe("spam'; DROP TABLE users; --");
  });

  it('refuses UPDATE, DELETE and TRUNCATE, through Prisma and through SQL', async () => {
    await roles.grant(uid, 'moderator');
    const { id } = await hide();
    const where = { id: BigInt(id) };
    await expect(prisma.moderationAuditLog.update({ where, data: { reason: 'x' } })).rejects.toThrow('append-only');
    await expect(prisma.moderationAuditLog.delete({ where })).rejects.toThrow('append-only');
    await expect(prisma.$executeRaw`UPDATE moderation_audit_log SET reason = 'x' WHERE id = ${where.id}`).rejects.toThrow('append-only');
    await expect(prisma.$executeRaw`TRUNCATE moderation_audit_log`).rejects.toThrow('append-only');
    expect(await audit.list({ limit: 10, targetId })).toHaveLength(1);
  });

  it('a person in the log must exist and cannot be deleted', async () => {
    await expect(hide()).rejects.toThrow();
    await roles.grant(uid, 'moderator');
    await hide();
    await expect(prisma.user.delete({ where: { uid } })).rejects.toThrow();
  });

  it('has the composite index on target and time', async () => {
    const rows = await prisma.$queryRaw<{ indexdef: string }[]>`SELECT indexdef FROM pg_indexes WHERE tablename = 'moderation_audit_log'`;
    expect(rows.map((r) => r.indexdef).join('\n')).toContain('(target_id, action_timestamp)');
  });
});
