import { defineConfig } from 'prisma/config';

/** Only the Prisma CLI reads this file. The server connects through src/moderation/prisma.ts. */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `prisma generate` needs no database, so a missing address is not an error here.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
