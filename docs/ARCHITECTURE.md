# Architecture

One monorepo, three homework routes on one React app, one Express API, and an MCP server + agent for quality gates.
Every external service is optional: without keys the app runs in demo mode (demo auth, in-memory posts, dev bucket, in-browser realtime bus, Sentry off).

## Runtime

```mermaid
flowchart LR
  subgraph Browser["apps/web (React 19 + Vite)"]
    HW1["/homework/1 feed"]
    HW2["/homework/2 MCP + agent"]
    HW3["/homework/3 streak tracker"]
    RT["realtime adapter<br/>pusher-js | demo bus"]
    OBS["lib/observability.ts<br/>Sentry + web-vitals"]
  end

  subgraph API["apps/api (Express 5)"]
    POSTS["/api/v2/posts<br/>keyset pagination, like/verify"]
    SIGN["/api/v2/media/sign<br/>presigned PUT (120 s)"]
    PUB["realtime publisher"]
  end

  HW1 -- "fetch /api (Zod-parsed)" --> POSTS
  HW1 -- "sign, then direct PUT" --> SIGN
  HW1 -. "PUT bytes" .-> R2[("Cloudflare R2 / S3")]
  POSTS --> DB[("MongoDB Atlas<br/>or in-memory")]
  PUB -- "posts / post.created" --> PUSHER(("Pusher Channels"))
  PUSHER -- "posts, matchday" --> RT
  RT --> HW1
  RT --> HW3
  HW1 -- "ID token" --> FB(("Firebase Auth"))
  OBS -- "errors, traces, LCP/INP/CLS" --> SENTRY(("Sentry"))
```

### HW 3 data flow

```mermaid
flowchart TB
  SEED["seed.ts (fictional league)<br/>Zod: Match, StandingRow, FanReaction"] --> INIT["initLeague()"]
  CH["channel 'matchday'<br/>events 'result', 'reaction'"] -- "MatchSchema / FanReactionSchema safeParse" --> RED["leagueReducer<br/>(idempotent by match id)"]
  INIT --> RED
  RED --> STREAK["computeStreak()<br/>pure"]
  RED --> DELTA["relegationDelta()<br/>pure, applyResult/tableBefore"]
  STREAK --> COUNTER["StreakCounter<br/>aria-live=polite, aria-atomic"]
  DELTA --> TABLE["StandingsTable<br/>caption, scope, arrows + text"]
  RED --> STORIES["StoriesStrip<br/>fan reactions"]
  SIM["MatchdayControls (demo mode)"] -- "demoBus.emit" --> CH
```

In demo mode the "Simulate a loss/draw/win" buttons publish on the in-browser bus exactly like a server would; the page only ever reacts to the channel. With `VITE_PUSHER_KEY/CLUSTER` set, any backend that triggers `matchday` / `result` with a `Match` payload (and `reaction` with a `FanReaction`) drives the same UI; invalid payloads are counted and ignored.

## Quality gates

```mermaid
flowchart LR
  PR["pull_request"] --> S["static: tsc --noEmit · ESLint (jsx-a11y) · audit:secrets"]
  PR --> U["unit: streak regression tests · Vitest (web jsdom + node)"]
  S --> E["e2e: Playwright + axe (WCAG 2.2 AA)"]
  U --> E
  S --> L["lighthouse: vite preview · LHCI a11y ≥ 0.95"]
  E --> R{"CI required checks"}
  L --> R
  U --> R
  S --> R
```

`CI required checks` fails unless every job succeeded; it is the one status to mark as required in branch protection.

The MCP server (`packages/mcp-audit-server`) and the self-healing agent (`packages/qa-agent`) are developer tools, not part of the deployed app; see `AGENTS.md` for their permissions.

## Deploy notes

The web app calls the API with relative `/api/...` URLs, so the web host proxies `/api/*` to the API and serves `index.html` for every other path (client-side routes such as `/homework/3`). Same origin means no CORS configuration in production.

**Web (static, e.g. Vercel or Netlify):** build `npm run build -w @lab6/web`, publish `apps/web/dist`.

- Netlify: `apps/web/public/_redirects`
  ```
  /api/*  https://YOUR-API-HOST/api/:splat  200
  /*      /index.html                        200
  ```
- Vercel: `vercel.json`
  ```json
  { "rewrites": [
      { "source": "/api/:path*", "destination": "https://YOUR-API-HOST/api/:path*" },
      { "source": "/(.*)", "destination": "/index.html" } ] }
  ```
- Build-time env (public by design): `VITE_FIREBASE_*`, `VITE_PUSHER_KEY`, `VITE_PUSHER_CLUSTER`, `VITE_SENTRY_DSN`, `VITE_SENTRY_TRACES_SAMPLE_RATE`. Never put a server secret in a `VITE_*` variable.

**API (Node 22, e.g. Render or Fly.io):** start command `npm run start -w @lab6/api`, health check `/api/health`.
Server env: `PORT`, `PUBLIC_API_URL`, `CORS_ORIGINS` (the web origin), `MONGODB_URI`, `R2_BUCKET`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `CDN_BASE_URL`, `FIREBASE_PROJECT_ID` + `GOOGLE_APPLICATION_CREDENTIALS`, `PUSHER_APP_ID/KEY/SECRET/CLUSTER`, and **`ALLOW_DEMO_AUTH=false`**.

**Sentry:** create a React project, copy its DSN into `VITE_SENTRY_DSN` on the web host and redeploy. Without it, `initObservability()` returns `false` and loads nothing.

**Branch protection (GitHub → Settings → Branches → `main`):** require a pull request, require status checks to pass, and select `CI required checks` (or the individual jobs `Typecheck · Lint · Secrets`, `Vitest`, `Playwright E2E + axe`, `Lighthouse CI (accessibility ≥ 0.95)`). Check names appear in the list after the workflow has run once on a PR.
