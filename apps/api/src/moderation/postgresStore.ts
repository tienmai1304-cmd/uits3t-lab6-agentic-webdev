import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { ROLES, type AuditRow, type Moderation, type Role } from './store.js';

const isRole = (name: string): name is Role => (ROLES as readonly string[]).includes(name);

type LogRow = Omit<AuditRow, 'id' | 'actionTimestamp'> & { id: bigint; actionTimestamp: Date };
const toRow = (r: LogRow): AuditRow => ({
  id: String(r.id),
  actorUid: r.actorUid,
  action: r.action,
  targetId: r.targetId,
  reason: r.reason,
  actionTimestamp: r.actionTimestamp.toISOString(),
});

/**
 * Prisma sends every value as a parameter; there is no SQL text built here. It connects on the
 * first query, so the API also starts while PostgreSQL is down, and only moderation is missing.
 */
export function createPostgresModeration(connectionString: string): Moderation & { prisma: PrismaClient; close(): Promise<void> } {
  const adapter = new PrismaPg({ connectionString, max: 5, connectionTimeoutMillis: 10_000 });
  const prisma = new PrismaClient({ adapter });
  return {
    kind: 'postgres',
    prisma,
    close: () => prisma.$disconnect(),
    roles: {
      async rolesOf(uid) {
        const rows = await prisma.userRole.findMany({ where: { userUid: uid }, select: { role: { select: { name: true } } } });
        return rows.map((r) => r.role.name).filter(isRole);
      },
      async grant(uid, name) {
        await prisma.$transaction(async (tx) => {
          const role = await tx.role.upsert({ where: { name }, create: { name }, update: {} });
          await tx.user.upsert({ where: { uid }, create: { uid }, update: {} });
          const userUid_roleId = { userUid: uid, roleId: role.id };
          await tx.userRole.upsert({ where: { userUid_roleId }, create: userUid_roleId, update: {} });
        });
      },
      async revoke(uid, name) {
        // The user row stays: the audit log refers to it.
        await prisma.userRole.deleteMany({ where: { userUid: uid, role: { name } } });
      },
    },
    audit: {
      append: async (entry) => toRow(await prisma.moderationAuditLog.create({ data: entry })),
      list: async ({ limit, targetId }) =>
        (
          await prisma.moderationAuditLog.findMany({
            where: targetId ? { targetId } : {},
            orderBy: [{ actionTimestamp: 'desc' }, { id: 'desc' }],
            take: limit,
          })
        ).map(toRow),
    },
  };
}
