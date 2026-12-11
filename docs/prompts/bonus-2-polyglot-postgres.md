# Bonus A2: Polyglot bridge PostgreSQL + MongoDB

**Route:** `/bonus/2` · **Commit scope:** `bonus2` · **Minimum:** 10 commits

## Contract (slide 37)
- PostgreSQL via Prisma: `users`, `roles`, `user_roles` (FKs, indexes) and an append-only `moderation_audit_log` with composite index `(target_id, action_timestamp)`.
- MongoDB keeps posts/reels/streaks; Change Stream (`fullDocument`) → Pusher.
- Optional Redis sliding-window rate limit (`INCR` + `EXPIRE`) on `/api/v2/media/sign`.

## Steps (one commit each)
1. `build(bonus2)`: add Prisma to `apps/api`, `docker-compose.yml` with postgres, mongo (replica set for change streams) and redis.
2. `feat(bonus2)`: Prisma schema for users/roles/user_roles.
3. `feat(bonus2)`: audit log model; DB trigger or app rule that rejects UPDATE/DELETE (append-only).
4. `feat(bonus2)`: migration + seed (admin, moderator, member).
5. `feat(bonus2)`: `requireRole('moderator')` middleware reading roles from Postgres by Firebase uid.
6. `test(bonus2)`: RBAC tests (403 vs 200) using a test database or Prisma mock.
7. `feat(bonus2)`: moderation endpoint: hide post in Mongo + insert audit row in Postgres (parameterized only).
8. `test(bonus2)`: audit row written; update attempt rejected.
9. `feat(bonus2)`: Mongo change stream listener → Pusher, with resume token persistence.
10. `feat(bonus2)`: Redis rate limiter on the sign route (429 + `Retry-After`), memory fallback when Redis absent.
11. `test(bonus2)`: rate limit tests.
12. `feat(bonus2)`: `/bonus/2` page: data domain table + audit log viewer for moderators.

## Manual steps to ask me for
Docker on my machine, or hosted Postgres (Neon/Supabase) + Atlas replica set + Upstash Redis URLs.
