# Exercise 0.2: Native FormData, stable keys & delta feed sync (+ Sprint 1 shells)

**Route:** `/exercises/0-2` · **Commit scope:** `ex0.2` · **Minimum:** 10 commits

## Context
Legacy p.23/p.27/p.29: Node-only `form-data` imported in the browser with a manual boundary header, a `postDat` ReferenceError typo, `.map()` without `key`, `console.log` inside JSX ternaries, clickable `<div className="post__option">`, and a full `/posts` refetch on every Pusher event.

## Target contract
- Browser `FormData`, never set `Content-Type` manually.
- `key={post._id}` everywhere, zero console warnings.
- `usePusherDelta` hook: Zod-parse the event, prepend new posts, dedupe by `_id`, cleanup with `channel.unbind_all()` + `pusher.disconnect()`.
- Sprint 1 shells: `<StoriesStrip />`, `<EvidenceUploadForm />`, `<PostStream />` with strictly typed `PostProps` / `StoryProps`.
- Like / Verify / Share are `<button>` with `aria-pressed` and `aria-label`.

## Steps (one commit each)
1. `chore(ex0.2)`: route + registry entry + shell page.
2. `feat(ex0.2)`: `types/post.ts` with `PostSchema` (Zod) and `Post`, `PostProps`, `StoryProps` types.
3. `feat(ex0.2)`: pure `mergeDelta(prev, incoming)` → prepend + dedupe by `_id`, returns same array reference if nothing changed.
4. `test(ex0.2)`: unit tests for `mergeDelta` (new post, duplicate, out-of-order, invalid payload ignored).
5. `feat(ex0.2)`: realtime adapter interface + in-browser demo bus (used when `VITE_PUSHER_KEY` is missing) + pusher-js implementation.
6. `feat(ex0.2)`: `usePusherDelta(channel, event)` hook with teardown (`unbind_all`, `disconnect`).
7. `test(ex0.2)`: hook test with a fake pusher: asserts dedupe and that teardown is called on unmount.
8. `feat(ex0.2)`: `EvidencePostCard` with `<article>`, `<time dateTime>`, lazy `<img alt>`, Like/Verify/Share `<button aria-pressed>`.
9. `feat(ex0.2)`: `StoriesStrip` (scrollable `role="region"` with label, keyboard focusable) and `PostStream` (stable keys).
10. `feat(ex0.2)`: `EvidenceUploadForm` using `new FormData(event.currentTarget)` and a `postFormData` helper that never sets `Content-Type`.
11. `test(ex0.2)`: test that `postFormData` sends a `FormData` body and no manual multipart header.
12. `feat(ex0.2)`: exercise page wiring all three shells + "simulate incoming post" button + legacy comparison block.
13. `test(ex0.2)`: Playwright: simulate duplicate events → only one card; toggle buttons update `aria-pressed`; axe 0 violations; console has 0 warnings.

## Done when
No `form-data` import in `apps/web`, no `console.log` in JSX, all checks green, ≥ 10 `(ex0.2)` commits.
