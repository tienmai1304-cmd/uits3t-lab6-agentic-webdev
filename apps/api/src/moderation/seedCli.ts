/**
 * npm run db:seed -w @lab6/api -- --grant FIREBASE_UID=moderator
 * Creates the roles member, moderator and admin in the database at DATABASE_URL, and gives or takes
 * roles. Safe to repeat. This is the only way to a role: no endpoint of the API can grant one.
 */
import { loadEnv } from '../config.js';
import { createPostgresModeration } from './postgresStore.js';
import { parseRoleArgs } from './roleArgs.js';
import { ROLES } from './store.js';

const changes = parseRoleArgs(process.argv.slice(2));
const { DATABASE_URL } = loadEnv();
if (!DATABASE_URL) {
  console.error('Set DATABASE_URL in apps/api/.env first.');
  process.exit(1);
}
const store = createPostgresModeration(DATABASE_URL);
try {
  await store.prisma.role.createMany({ data: ROLES.map((name) => ({ name })), skipDuplicates: true });
  for (const { kind, uid, role } of changes) {
    await store.roles[kind](uid, role);
    console.log(`${uid}: ${(await store.roles.rolesOf(uid)).join(', ') || 'no role'}`);
  }
  console.log(`Roles ready: ${ROLES.join(', ')}.`);
} finally {
  await store.close();
}
