# Bonus A1: Optimistic UI, idempotency & offline queue

**Route:** `/bonus/1` · **Commit scope:** `bonus1` · **Minimum:** 10 commits

## Contract (slide 36)
- React 19 `useOptimistic` + `clientRequestId = crypto.randomUUID()` created on user action; Pusher echoes carrying the active `clientRequestId` are discarded.
- Mongoose unique index on `clientRequestId`; Express returns the cached 200 response for duplicates instead of inserting again.
- IndexedDB offline queue: failed requests stored, cards show a "Pending sync" badge, queue flushes on `window` `online`.
- No ghost cards: timeout → explicit failure banner with Retry / Discard.

## Steps (one commit each)
1. `chore(bonus1)`: route + shell (petition signing demo + post composer).
2. `feat(bonus1)`: add `clientRequestId` (uuid, unique, sparse) to the Post schema.
3. `feat(bonus1)`: idempotency middleware: on duplicate key return the existing document with 200.
4. `test(bonus1)`: 10 concurrent identical POSTs → exactly 1 row, all 200/201.
5. `feat(bonus1)`: atomic petition counter `$inc` endpoint, also idempotent per `clientRequestId`.
6. `feat(bonus1)`: web `useOptimisticPosts` using `useOptimistic` + `startTransition`.
7. `feat(bonus1)`: filter realtime echoes by pending `clientRequestId` set.
8. `test(bonus1)`: reducer tests: echo arrives before/after HTTP response, never duplicates.
9. `feat(bonus1)`: IndexedDB queue module (`idb` or raw API) with typed records.
10. `test(bonus1)`: queue tests with `fake-indexeddb`.
11. `feat(bonus1)`: online/offline listener flushing the queue; "Pending sync" badge.
12. `feat(bonus1)`: double-submit guard (disabled while pending + same id reused).
13. `test(bonus1)`: Playwright with `context.setOffline(true)`: create → badge → go online → synced once.
