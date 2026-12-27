# UIT S3T Lab 6 — Agentic Web Dev

One monorepo for all of Lab 6: 8 exercises, 3 homeworks, 4 bonuses and the mini project. Each part has its own page in the web app and its own atomic commits (`git log --oneline --grep "(ex1.2)"`).

- **Live site:** <https://uits3t-lab6-agentic-webdev-web.netlify.app>. The API is on a free plan and sleeps when nobody uses it, so the first request can take a minute or fail once. Reload the page then.
- **CI on `main`:** [CI quality gates](https://github.com/tienmai1304-cmd/uits3t-lab6-agentic-webdev/actions/workflows/ci.yml?query=branch%3Amain) · [PR review runs](https://github.com/tienmai1304-cmd/uits3t-lab6-agentic-webdev/actions/workflows/pr-review.yml)
- **Where to look:** [AI failure audit](AI_FAILURE_AUDIT.md) · [rules for agents](AGENTS.md) · [architecture](docs/ARCHITECTURE.md) · [prompts per exercise](docs/prompts/00-README.md) · [deployment](docs/DEPLOY.md)
- **What the live site has switched on:** [/api/health](https://uits3t-lab6-agentic-webdev-web.netlify.app/api/health). Moderation in Bonus A2 needs PostgreSQL, so it works there only if the answer has `"sql":"postgres"`. It always works [on your own machine](#run-locally-no-keys-needed), without keys, in memory.
- **Homework 4, 5 and 6** of the handout are the reference contracts of Homework 1, 2 and 3 and are part of those.

| Route | Exercise | Main code |
| --- | --- | --- |
| `/` | Exercise index | `apps/web/src/pages/HomePage.tsx` |
| `/exercises/0-1` | 0.1 React 19 createRoot, TS strict & auth hygiene | `apps/web/src/features/auth` |
| `/exercises/0-2` | 0.2 Native FormData, stable keys & delta feed | `apps/web/src/features/feed`, `features/realtime` |
| `/exercises/1-1` | 1.1 Presigned storage instead of GridFS | `apps/api/src/media`, `apps/web/src/features/media` |
| `/exercises/1-2` | 1.2 Express 5 signing API & Multer security | `apps/api/src` |
| `/exercises/2-1` | 2.1 Custom MCP server (v2 SDK) | `packages/mcp-audit-server` |
| `/exercises/2-2` | 2.2 ToolLoopAgent & Playwright MCP | `packages/qa-agent` |
| `/exercises/3-1` | 3.1 AGENTS.md & CI gates | `AGENTS.md`, `.github/workflows/ci.yml`, `tests/e2e` |
| `/exercises/3-2` | 3.2 Job-winning skills in 2026 | `apps/web/src/features/career` |
| `/homework/1` (+ `/homework/1/post/:id`) | HW 1 media social platform | `apps/web/src/homework/Hw1MediaPlatform.tsx`, `features/feed`, `apps/api/src/routes/posts.ts` |
| `/homework/2`, `/homework/3` | HW 2 MCP server and QA agent, HW 3 streak tracker | see the sections below |
| `/bonus/1` | Bonus A1 optimistic UI, idempotency & offline queue | `apps/web/src/features/outbox`, `apps/web/src/bonus/idempotency`, `apps/api/src/posts` |
| `/bonus/2` | Bonus A2 polyglot persistence: PostgreSQL, MongoDB & Redis | `apps/api/prisma`, `apps/api/src/moderation`, `apps/api/src/http/rateLimit.ts`, `apps/web/src/bonus/moderation` |
| `/bonus/3` (explains it; the reviewer runs in CI) | Bonus A3 pull request reviewer over Streamable HTTP MCP | `packages/mcp-pr-reviewer`, `.github/workflows/pr-review.yml` |
| `/bonus/4` | Bonus A4 security, magic bytes & INP hardening | `apps/web/src/bonus`, `apps/web/src/hooks/useBatchedStream.ts`, `apps/api/src/media` |
| `/pulse/*` | Mini project: S3T Pulse | `apps/web/src/pulse`, `apps/api/src/pulse` |

## Mini project — S3T Pulse
`/pulse` is a product of its own, built in four milestones (`git log --oneline --grep "pulse-m"`). All people, matches and numbers are made up.

| Concern | How | Code |
| --- | --- | --- |
| Shell | own landmarks and skip link, state and dispatch in separate contexts, light and dark tokens with tested contrast | `pulse/state`, `pulse/components/PulseLayout.tsx` |
| Dossiers | CRUD with owner and moderator rules; evidence drawer that reacts to its container (`@container`), not the window | `apps/api/src/routes/pulseDossiers.ts`, `pulse/pages` |
| Petition | signature and `$inc` in one MongoDB transaction; a unique index and a request id make retries safe | `apps/api/src/pulse/mongoRepository.ts` |
| Live counters | Pusher `pulse` / `petition.updated` with absolute counts, sent by the route or by a change stream | `apps/api/src/pulse/changeStream.ts`, `pulse/hooks/usePetitionFeed.ts` |
| Reels | presigned PUT (MP4, 50 MB) with progress and cancel; HUD drawn per video frame with `requestVideoFrameCallback` | `pulse/publishReel.ts`, `pulse/components/RecoilHud.tsx` |
| Man Dan FC | the HW 3 tracker at `/pulse/tracker`, summary on the home page | `features/streak/StreakTracker.tsx` |
| Browser agent | WebMCP tools `open_dossier`, `sign_petition` (consent dialog on every call), `summarize_streak`; `/llms.txt` | `pulse/agent`, `apps/web/public/llms.txt` |
| QA agent | `npm run qa:pulse`: HW 2 server and agent on every Pulse page | `packages/qa-agent/src/pulseRoutes.ts` |
| Hardening | CSP and other headers generated from the build settings, deny-all CSP on the API, error boundary per page | `apps/web/security`, `apps/api/src/http/securityHeaders.ts` |

```bash
bash scripts/s3t_pulse_verify.sh                     # all gates, prints [CHECK 1..5] VERIFIED (Git Bash on Windows)
PW_CHANNEL=chrome bash scripts/s3t_pulse_verify.sh   # with the installed Chrome
npm run test:preview                                 # production build under its real CSP
MONGODB_TEST_URI=mongodb://…/pulse_test?replicaSet=rs0 npx vitest run apps/api/src/pulse apps/api/src/posts   # petition and posts on a real replica set
```
WebMCP is a draft that changes often. The adapter supports the three published shapes; in Chrome it needs `--enable-blink-features=WebMCP`. Without it the page works as usual.
Deployment: [docs/DEPLOY.md](docs/DEPLOY.md).

## Homework 1 — #JusticeForHimassTanVuu media social platform
`/homework/1` composes the exercise modules into one signed-in product page (`git log --oneline --grep "(hw1)"`).

| Concern | How | Code |
| --- | --- | --- |
| Signed-in gate | Ex 0.1 `AuthForm` in the native `<dialog>`, auto-opened while signed out | `features/auth/SignInGate.tsx` |
| Feed | `GET /api/v2/posts?cursor=` keyset pagination (`{ createdAt: -1, _id: -1 }`, 20/page, opaque base64url cursor); `usePosts()` aborts on unmount, Zod-parses every page, `loadMore()` | `apps/api/src/posts/cursor.ts`, `features/feed/usePosts.ts` |
| Stories | APG carousel: focusable region with `aria-roledescription="carousel"`, prev/next buttons, ←/→/Home/End | `features/feed/StoriesStrip.tsx` |
| Upload | Zod `ComposerSchema` → `POST /api/v2/media/sign` (TTL 120 s) → direct `PUT` to R2/S3/dev bucket with live progress → `POST /api/v2/posts` | `features/feed/PostComposer.tsx`, `features/media/publishPost.ts` |
| Optimistic insert | `temp-<uuid>` card with preview + progress, swapped for the server post; on failure rolled back into a `role="alert"` banner with Retry/Discard | `features/feed/feedReducer.ts`, `useOptimisticPublish.ts` |
| Realtime | API triggers `posts` / `post.created` via the `pusher` server SDK after insert (no-op without keys); web drops an echo whose `clientRequestId` is still pending, and dedupes by `_id` | `apps/api/src/realtime/publisher.ts`, `features/feed/usePusherDelta.ts` |
| Detail | `/homework/1/post/:id` lightbox in `<dialog>`; deep links use `GET /api/v2/posts/:id` | `features/feed/PostLightbox.tsx` |
| Like / verify | `PATCH /api/v2/posts/:id/{like,verify}` with absolute booleans (idempotent) behind the bearer guard; optimistic toggle with rollback and stale-response guard | `routes/posts.ts`, `features/feed/useReactions.ts` |
| Guardrails | 401 on every mutation route (route discovery test), axe + zero-console Playwright flow | `apps/api/src/auth/mutationRoutes.test.ts`, `tests/e2e/hw1.spec.ts` |

API surface used by HW 1:

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/v2/posts?cursor=&limit=` | public | `{ items, nextCursor }`, limit ≤ 50 |
| GET | `/api/v2/posts/:id` | public | 404 when missing |
| POST | `/api/v2/media/sign` | Bearer | `{ mimeType, size }` → presigned PUT (120 s) |
| POST | `/api/v2/posts` | Bearer | JSON metadata only; publishes `post.created`. With `clientRequestId`: 201 first, 200 for a repeat, 409 for another author |
| PATCH | `/api/v2/posts/:id/verify` | Bearer | `{ verified: boolean }` |
| PATCH | `/api/v2/posts/:id/like` | Bearer | `{ liked: boolean }` |

Demo mode needs no keys (demo auth, in-memory posts, dev bucket, in-browser bus that replays the Pusher echo). Real services: `VITE_FIREBASE_*`, `VITE_PUSHER_KEY/CLUSTER` in `apps/web/.env.local`; `MONGODB_URI`, `R2_*`/`CDN_BASE_URL`, `FIREBASE_PROJECT_ID` (+ `GOOGLE_APPLICATION_CREDENTIALS`), `PUSHER_APP_ID/KEY/SECRET/CLUSTER` in `apps/api/.env` — then set `ALLOW_DEMO_AUTH=false`.

## Homework 2 — Web-dev MCP server & self-healing QA agent
`/homework/2` documents the tools, replays a recorded run and lets you play the approver (`git log --oneline --grep "(hw2)"`).

| Piece | How | Code |
| --- | --- | --- |
| `scan_env_secrets` | regex scanners + TypeScript AST pass over string literals assigned to `*key*/*secret*/*token*`; flags `.env` files git does not ignore; masked excerpts | `packages/mcp-audit-server/src/secrets/` |
| `audit_wcag_route` | headless Playwright (bundled Chromium, falls back to Chrome/Edge), localhost allowlist, `ariaSnapshot()` → `parseA11ySnapshot()` (unnamed button/link, input without name, image without alt, heading jumps) | `src/a11y/auditRoute.ts`, `src/a11y/parseA11ySnapshot.ts` |
| `propose_a11y_patch` | `{ file, violation }` → unified diff (jsdiff), never writes | `src/patch/proposeA11yPatch.ts` |
| Agent | `ToolLoopAgent` with the 3 tools, `stopWhen: isStepCount(15)`, `toolApproval: { propose_a11y_patch: 'user-approval' }`; approved diffs applied by `applyUnifiedDiff` | `packages/qa-agent/src/selfHealingAgent.ts`, `applyPatch.ts`, `healRun.ts` |
| CLI | `npm run qa:agent -- --route /homework/1 [--wait-for "Sign in"] [--transcript run.json]`; without `ANTHROPIC_API_KEY` (or with `--offline`) it runs the two read-only tools only | `packages/qa-agent/src/healCli.ts` |
| Recorded run | `npm run record:demo -w @lab6/qa-agent`: scripted model, real MCP server, real Chromium, real diffs, fixture workspace | `packages/qa-agent/src/demo/recordDemo.ts` → `apps/web/src/homework/hw2/recordedRun.json` |
| Tests | diff generation, mock-model approval/denial/step cap, local-fixture route audit, Playwright + axe for the page | `*.test.ts` next to each module, `tests/e2e/hw2.spec.ts` |

Git Bash rewrites `/homework/1` arguments into Windows paths; use PowerShell/cmd or prefix `MSYS_NO_PATHCONV=1`.

## Homework 3 — Man Dan FC streak tracker, CI/CD & observability
`/homework/3` tracks a fictional club's losing run live (`git log --oneline --grep "(hw3)"`). Architecture diagrams and deploy notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

| Concern | How | Code |
| --- | --- | --- |
| Data contracts | Zod `Match` (score required iff played), `StandingRow` (played = W+D+L, points = 3W+D), `FanReaction` (≤ 140 chars); fictional seed validated at load | `features/streak/schemas.ts`, `seed.ts` |
| Streak | pure `computeStreak()`: current + longest losing run; draws break it, postponed/scheduled ignored, unsorted input and same-day kick-offs handled | `features/streak/computeStreak.ts` |
| Table | pure `rankTable()` (points → GD → goals → name), `relegationDelta()` (position, gap to safety, places moved since last matchday), `applyResult()` | `features/streak/relegation.ts` |
| UI | counter in an `aria-live="polite"` + `aria-atomic` region; `<table>` with `<caption>`, `scope` headers, drop zone and arrows spelled out in text | `StreakCounter.tsx`, `StandingsTable.tsx` |
| Realtime | `matchday` channel through the shared realtime adapter (Pusher with keys, demo bus without); payloads Zod-validated; reducer idempotent per match id | `useMatchday.ts`, `leagueReducer.ts` |
| Fan stories | reactions mapped onto the HW 1 `StoriesStrip` carousel; a post-match reaction follows each result | `fanStories.ts` |
| Observability | `@sentry/react` `browserTracingIntegration()`, `Sentry.ErrorBoundary`, web-vitals LCP/INP/CLS → `Sentry.setMeasurement`; no-op without `VITE_SENTRY_DSN` | `lib/observability.ts`, `components/AppErrorBoundary.tsx` |
| CI | streak regression step, Vitest, Playwright + axe, Lighthouse CI (`lighthouserc.json`, accessibility ≥ 0.95 is an error), one `CI required checks` gate | `.github/workflows/ci.yml` |

Local Lighthouse: `npm run lhci` (builds, serves `vite preview` on :4173, audits `/`, `/homework/1-3`, `/bonus/1-4` and the Pulse pages). Last local run (2026-12-27): accessibility and best practices 1.00 on all thirteen pages, performance 0.99 to 1.00.

## Bonus A1 — Optimistic UI, idempotency & offline queue
`/bonus/1` shows a post at once, keeps it on the device while there is no connection, and stores it exactly once (`git log --oneline --grep "(bonus1)"`).

| Concern | How | Code |
| --- | --- | --- |
| One id per action | `clientRequestId` is made when you press the button and sent with every attempt; Homework 1 uses it too | `features/outbox/outboxStore.ts`, `features/feed/useOptimisticPublish.ts` |
| Stored once | unique partial index on `clientRequestId`; the API inserts first and handles the duplicate-key error, so ten requests at once still make one post | `apps/api/src/posts/model.ts`, `repository.ts` |
| Answers | 201 for the first request, 200 with the same post for a repeat, 409 without any data for another author; Pusher hears only the first | `apps/api/src/routes/posts.ts` |
| Older posts and clients | posts without an id stay outside the index, and requests without one work as before | `posts/mongo.integration.test.ts` |
| Optimistic card | `useOptimistic` in `startTransition` until the post is in IndexedDB; the upload runs outside, because a pending transition would block navigation | `features/outbox/useOutbox.ts` |
| Offline queue | image, caption, id and owner in IndexedDB, checked with Zod on read; tokens and signed URLs are never stored | `features/outbox/outboxStore.ts` |
| Sending | on page load, on `online` and after each post; only for the signed-in account, one at a time, with a Web Lock shared by all tabs | `features/outbox/flushOutbox.ts`, `tabLock.ts` |
| Failures | 60 s limit per attempt; network errors and 5xx get two more attempts, 4xx none; then Retry (same id) or Discard | `flushOutbox.ts`, `FailedUploadsBanner.tsx` |
| Realtime echo | dropped while its id is pending in this tab; the echo of a post that failed here clears the failure | `useOutbox.ts`, `feedReducer.ts` |
| Petition | the S3T Pulse petition as it is, plus a button that sends one signature five times | `bonus/idempotency/PetitionDemo.tsx` |

Limits:
- The queue is sent only while `/bonus/1` is open. There is no service worker, so the page itself does not load offline.
- Browsers may delete IndexedDB data when the disk is full or the person clears the site data.
- Demo accounts are gone after a reload, and so is access to their queued posts. Firebase accounts keep them.

## Bonus A2 — Polyglot persistence: PostgreSQL, MongoDB & Redis
`/bonus/2` shows which data lives where, and lets moderators hide posts and read the log (`git log --oneline --grep "(bonus2)"`).

| Concern | How | Code |
| --- | --- | --- |
| Roles | `users`, `roles` and `user_roles` in PostgreSQL through Prisma; roles are read again on every request | `apps/api/prisma/schema.prisma`, `src/auth/requireRole.ts` |
| Append-only log | triggers in the migration refuse `UPDATE`, `DELETE` and `TRUNCATE`; index on `(target_id, action_timestamp)` | `apps/api/prisma/migrations`, `src/moderation/postgresStore.ts` |
| Hiding a post | log entry first, then the post in MongoDB. If the second step fails, another entry says so | `src/routes/moderation.ts` |
| Realtime | change stream on posts → Pusher (`post.created`, `post.hidden`); continues after a restart from a saved token. Without it the routes publish | `src/posts/changeStream.ts` |
| Upload limit | 20 signed uploads per minute and person, over all routes that sign; sliding window with `INCR` + `EXPIRE`; 429 with `Retry-After` | `src/http/rateLimit.ts`, `redisCounters.ts` |
| Without the services | no `DATABASE_URL`: moderation answers 503, or works in memory in the demo; no Redis, or Redis down: counted in memory | `src/server.ts` |
| Tests | the real databases in CI (jobs `sql` and `mongo`); locally these suites are skipped without `POSTGRES_TEST_URL`, `REDIS_TEST_URL` and `MONGODB_TEST_URI` | `*.integration.test.ts` |

Local databases: `docker compose up -d`, then put the three addresses from `apps/api/.env.example` into `apps/api/.env`, run `npm run db:migrate -w @lab6/api` and give yourself the role: `npm run db:seed -w @lab6/api -- --grant YOUR_UID=moderator`.

Limits:
- The two databases share no transaction. A crash between the steps leaves a log entry without an effect, never a hidden post without an entry.
- The owner of the PostgreSQL database can still remove the triggers. They protect against the app and its bugs, not against its administrator.
- Hiding removes a post from the site. Its image stays reachable for anybody who saved the address.
- Each API process with the change stream on sends every event, so several instances send duplicates; browsers ignore them.

## Bonus A3 — Streamable HTTP MCP PR reviewer
`packages/mcp-pr-reviewer` checks a pull request and writes one Markdown table; `/bonus/3` explains it with an example (`git log --oneline --grep "(bonus3)"`).

| Concern | How | Code (`packages/mcp-pr-reviewer/src`) |
| --- | --- | --- |
| MCP server | stateless `POST /mcp` on `127.0.0.1`: 403 for a foreign Origin or Host, 400 without a supported `MCP-Protocol-Version`, `-32601` for unknown methods | `http.ts` |
| `diff_risk_summary` | added lines only: secrets (masked), forbidden imports and APIs, `.env` files, source without tests, sensitive files | `tools/diffRisk.ts` |
| `a11y_snapshot_report` | unnamed controls, missing labels and heading jumps in the Playwright snapshots | `tools/a11yReport.ts` |
| `web_vitals_report` | LCP and INP from Chrome DevTools traces, one click per page | `tools/vitalsReport.ts`, `collect/traceVitals.ts` |
| Model | Gemini through `@google/genai`; it finds and calls the tools over Streamable HTTP, at most 6 requests | `review/opinion.ts` |
| Table | built from the tool results, not from the model's words; all outside text is escaped | `review/render.ts` |
| CI: measure | builds a preview of every pull request, without secrets, and keeps snapshots and traces | `.github/workflows/pr-review.yml` |
| CI: comment | a second job runs the reviewer from the base branch, reads the pull request only as data, and keeps one comment up to date; skipped for forks; it cannot approve or merge | `.github/workflows/pr-review.yml`, `workflow.test.ts` |

Why Gemini: the MCP connector of the Anthropic API connects from Anthropic's servers, so this server would need a public address. With Gemini the MCP client runs next to the server, which stays on the loopback interface. The model sees file names, routes, measurements and masked findings, never the source code itself.

Try it on your own branch, with `npm run build:demo` done and `npm run preview:stack` running in another terminal:
```bash
npm run collect -w @lab6/mcp-pr-reviewer -- review-input
git diff --output=review-input/pr.diff origin/main...HEAD
npm run review -w @lab6/mcp-pr-reviewer -- review-input review-input/review.md
```
Without `GEMINI_API_KEY` in the environment the table has only the results of the rules.

The example on `/bonus/3` is real output for the made-up pull request in `packages/mcp-pr-reviewer/fixtures/planted`. `npm run record:demo -w @lab6/mcp-pr-reviewer` writes it again, and a test fails when it is out of date.

Limits: LCP and INP come from one lab run on a fast connection. The rules look at single lines, so they cannot judge logic; that is what the human review is for.

## Bonus A4 — Security, magic bytes & INP hardening
`/bonus/4` streams text without blocking the page and checks an uploaded file by its content (`git log --oneline --grep "(bonus4)"`).

| Concern | How | Code |
| --- | --- | --- |
| Real file type | the first bytes decide, never the client's `mimetype`; GIF and AVIF are recognised and refused by name | `apps/api/src/media/magicBytes.ts`, `routes/avatar.ts` |
| Hidden content | a valid image that also holds HTML, a script, a program or an archive is refused; XMP and EXIF metadata pass | `apps/api/src/media/hiddenContent.ts` |
| Direct uploads | these skip the API, so neither check runs on them; what protects them instead is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | `media/s3Driver.ts`, `media/cloudinaryDriver.ts` |
| Post address | a new post may only point at an image address issued to its author | `isOwnEvidenceUrl` in `media/policy.ts` |
| Headers and CORS | strict CSP, HSTS preload and `nosniff` (from the mini project); CORS allowlist, `Vary: Origin` on every response | `apps/web/security`, `apps/api/src/http` |
| Streaming | `useBatchedStream()` collects tokens and renders at most once per animation frame, inside `startTransition` | `apps/web/src/hooks/useBatchedStream.ts` |
| Measuring | each run shows its slowest interaction (Event Timing API); INP covers the whole visit, so it is shown separately (`web-vitals`) | `apps/web/src/bonus/hardening` |
| Dark theme | one toggle for the lab pages and Pulse; follows the system until you choose; a test checks 4.5:1 for every text and background pair in both themes | `styles/tokens.css`, `styles/contrast.test.ts`, `lib/theme.ts` |
| Keyboard and touch | 44 px targets, visible focus rings, no keyboard traps, axe in both themes | `tests/e2e/a11y.spec.ts` |

One run of the demo, production build in Chrome on one laptop, 400 tokens at 100 per second. Each paragraph takes 3 ms to render on purpose, in place of Markdown work:

| | Slowest interaction | Screen updates | Time |
| --- | --- | --- | --- |
| Naive: `setState` per token | 80 ms | 395 | 13.7 s |
| `useBatchedStream()` | 32 ms | 106 | 4.0 s |

Every variable of `.env.example` may stay empty: an empty value counts as not set. Tests, `test:preview` and `lhci` always run in demo mode and never read `apps/web/.env.local`.

## Stack
React 19 (`createRoot`) · TypeScript strict · Zod v4 · React Router 7 · Vite · Express 5 · Mongoose 9.13 · Multer 2.5 · R2/S3 presigner · Firebase modular · pusher-js · `@modelcontextprotocol/server` v2 · AI SDK 7 `ToolLoopAgent` · Playwright MCP · Vitest · Playwright + axe

## Run locally (no keys needed)
```bash
npm install
npm run dev:api    # http://127.0.0.1:4000 — demo auth, in-memory posts, dev bucket emulator
npm run dev        # http://localhost:5173
```
Real services are optional: copy `apps/web/.env.example` → `apps/web/.env.local` (Firebase, Pusher) and `apps/api/.env.example` → `apps/api/.env` (MongoDB Atlas, Cloudflare R2 or Cloudinary, Firebase Admin).

## Verify
```bash
npm run typecheck && npm run lint && npm run audit:secrets && npm test
npx playwright install chromium && npx playwright test   # or PW_CHANNEL=chrome npx playwright test
# Windows: if most Vitest suites fail at once, the terminal is in c:\ and not C:\. Use cd C:\... first.
npm run lhci                                             # Lighthouse CI, accessibility >= 0.95
bash scripts/s3t_pulse_verify.sh                         # everything above, plus the penalty guard and CSP tests
```

## MCP & agent
```bash
npm run start -w @lab6/mcp-audit-server                      # stdio MCP server (also registered in .mcp.json)
npm run start:http -w @lab6/mcp-audit-server                 # Streamable HTTP on 127.0.0.1:3333/mcp
ANTHROPIC_API_KEY=… npm start -w @lab6/qa-agent -- apps/web/src   # bounded QA agent, y/N patch approvals
npm run qa:agent -- --route /homework/1 --wait-for "Sign in"         # HW 2 self-healing agent (read-only without a key)
npm run snapshot -w @lab6/qa-agent -- http://localhost:5173/exercises/0-2   # Playwright MCP a11y audit
```

## Governance
- `AGENTS.md` (+ scoped copies in `apps/api`, `packages/mcp-audit-server`, `packages/mcp-pr-reviewer`) — rules for AI coding agents
- `AI_FAILURE_AUDIT.md` — logged AI failures with root cause and fix commits
- `docs/prompts/` — the per-exercise prompts used to drive the AI agent

## Deviations from the handout (with reasons)
- **Mongoose 9.13** instead of 8.x: every 8.x release pins a `mongodb` driver with critical advisories.
- **Model id** is configurable (`QA_MODEL`); the handout's `claude-3-5-sonnet-20241022` is retired.
- **Dev bucket emulator** (`apps/api/src/media/localBucket.ts`) stands in for R2 when no keys are set. It enforces the same signature/expiry/content-type rules; production uses `s3Driver.ts` or `cloudinaryDriver.ts`.
- **Cloudinary uploads** (`cloudinaryDriver.ts`, contract route `POST /api/v2/media/sign-cloudinary`): a signature lives one hour, as the Homework 4 contract says, and cannot bind the file size. The id and format are signed and `overwrite=false`, so a replay cannot replace a file.
