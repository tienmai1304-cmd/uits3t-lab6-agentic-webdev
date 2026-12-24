/** Who may do what, and what was done. PostgreSQL when DATABASE_URL is set, memory in demo mode. */
export const ROLES = ['member', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Roles are ordered: an admin may do everything a moderator may. */
export function hasRole(roles: readonly Role[], needed: Role): boolean {
  return roles.some((r) => ROLES.indexOf(r) >= ROLES.indexOf(needed));
}

export interface RoleStore {
  /** Empty for people nobody gave a role. */
  rolesOf(uid: string): Promise<Role[]>;
  /** Safe to repeat. */
  grant(uid: string, role: Role): Promise<void>;
  revoke(uid: string, role: Role): Promise<void>;
}

export type ModerationAction = 'post_hide' | 'post_restore' | 'post_change_failed';

export interface AuditEntry {
  /** Must have a role: the log only names known people. */
  actorUid: string;
  action: ModerationAction;
  targetId: string;
  reason: string;
}

export interface AuditRow extends AuditEntry {
  id: string;
  actionTimestamp: string;
}

/** No update and no delete, here or in the database. */
export interface AuditLog {
  append(entry: AuditEntry): Promise<AuditRow>;
  /** Newest first. */
  list(options: { limit: number; targetId?: string | undefined }): Promise<AuditRow[]>;
}

export interface Moderation {
  readonly kind: 'postgres' | 'memory';
  roles: RoleStore;
  audit: AuditLog;
}
