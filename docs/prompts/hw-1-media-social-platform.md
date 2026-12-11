# Homework 1: #JusticeForHimassTanVuu media social platform (20%)

**Route:** `/homework/1` (+ nested `/homework/1/post/:id`) · **Commit scope:** `hw1` · **Minimum:** 10 commits

## Goal
Turn the Ex 0.2 / 1.1 / 1.2 pieces into one complete product page. **Reuse** existing modules (`features/feed`, `features/media`, `features/auth`, `apps/api`); do not copy-paste them.

## Acceptance contract (from the slide + Part 2 slide 30)
- React 19 `createRoot`, TS strict, Zod on every user input and every API response.
- Incident Stories carousel, WCAG 2.2 AA post cards (`<button aria-pressed>`, stable `_id` keys), zero console warnings.
- Upload: native `FormData`/direct PUT with a real-time progress bar and **optimistic** post insertion (rollback + error banner on failure).
- Pusher delta sync with cleanup and duplicate prevention.
- Backend: Express 5, Mongoose `Post` schema with `timestamps: true` and `createdAt` index, `POST /api/v2/media/sign` (R2/S3 presigned PUT or Cloudinary signed params, TTL ≤ 3600s, prefer 300s), every mutation behind Firebase bearer → 401.
- Zero GridFS, zero `*.herokuapp.com`.

## Steps (one commit each, stop every 3 for review)
1. `chore(hw1)`: add `/homework` section to the router, nav and home page (same card style as exercises); `/homework/1` shell.
2. `feat(hw1)`: signed-in gate: page shows `AuthForm` dialog when signed out (reuse Ex 0.1).
3. `feat(hw1)`: `GET /api/v2/posts?cursor=` cursor pagination in the API (sort `createdAt: -1`, limit 20).
4. `test(hw1)`: API pagination tests.
5. `feat(hw1)`: web `usePosts()` hook: initial fetch with `AbortController`, Zod-parse, `loadMore()`.
6. `feat(hw1)`: Stories carousel: horizontal scroll with prev/next buttons, keyboard arrows, `aria-roledescription="carousel"`.
7. `feat(hw1)`: composer: caption + image → sign → direct PUT with progress → create post.
8. `feat(hw1)`: optimistic insert with temporary id, replaced by the server post; rollback with an `role="alert"` banner and Retry button.
9. `test(hw1)`: unit tests for the optimistic reducer (add, confirm, fail, retry) and dedupe against the Pusher echo.
10. `feat(hw1)`: API publishes `post.created` to Pusher after insert (server `pusher` package, keys from env; no-op in demo mode).
11. `feat(hw1)`: post detail route `/homework/1/post/:id` with `<dialog>` lightbox.
12. `feat(hw1)`: like/verify endpoints (`PATCH /api/v2/posts/:id/verify`) behind auth, optimistic toggle.
13. `test(hw1)`: supertest for 401 on every mutation route.
14. `test(hw1)`: Playwright flow: sign in (demo) → upload → card appears once → verify toggle → axe 0 violations, 0 console warnings.
15. `docs(hw1)`: README section + `AI_FAILURE_AUDIT.md` entries.

## Manual steps to ask me for
Real R2/S3 or Cloudinary keys, Firebase project config, Pusher app keys, MongoDB Atlas URI. Until I provide them keep the demo adapters working.
