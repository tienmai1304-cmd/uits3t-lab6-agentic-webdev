import { ROLES, type Role } from './store.js';

export interface RoleChange {
  kind: 'grant' | 'revoke';
  uid: string;
  role: Role;
}

/** ["--grant", "uid=moderator", …] → changes. Throws on anything it does not understand. */
export function parseRoleArgs(args: readonly string[]): RoleChange[] {
  const changes: RoleChange[] = [];
  for (let i = 0; i < args.length; i += 2) {
    const kind = { '--grant': 'grant', '--revoke': 'revoke' }[args[i]!] as RoleChange['kind'] | undefined;
    if (!kind) throw new Error(`Unknown option ${args[i]}. Use --grant UID=ROLE or --revoke UID=ROLE.`);
    const [, uid, name] = /^([^=\s]{1,128})=(\w+)$/.exec(args[i + 1] ?? '') ?? [];
    const role = ROLES.find((r) => r === name);
    if (!uid || !role) throw new Error(`After ${args[i]} write UID=ROLE, where ROLE is ${ROLES.join(', ')}.`);
    changes.push({ kind, uid, role });
  }
  return changes;
}
