import type { AuditRow, Moderation, Role } from './store.js';

/** Demo mode and unit tests. Same rules as PostgreSQL, gone after a restart. */
export function createMemoryModeration(now: () => Date = () => new Date()): Moderation {
  const users = new Map<string, Set<Role>>();
  const rows: AuditRow[] = [];
  return {
    kind: 'memory',
    roles: {
      rolesOf: async (uid) => [...(users.get(uid) ?? [])],
      async grant(uid, role) {
        users.set(uid, new Set([...(users.get(uid) ?? []), role]));
      },
      async revoke(uid, role) {
        users.get(uid)?.delete(role);
      },
    },
    audit: {
      async append(entry) {
        if (!users.has(entry.actorUid)) throw new Error('The actor of an audit entry must be a known user');
        const row = { ...entry, id: String(rows.length + 1), actionTimestamp: now().toISOString() };
        rows.push(row);
        return { ...row };
      },
      list: async ({ limit, targetId }) =>
        rows
          .filter((r) => !targetId || r.targetId === targetId)
          .reverse()
          .slice(0, limit)
          .map((r) => ({ ...r })),
    },
  };
}
