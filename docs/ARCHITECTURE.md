# Architecture

One monorepo, three homework routes and the S3T Pulse mini project on one React app, one Express API, and an MCP server + agent for quality gates.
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
  HW1 -. "PUT bytes" .-> R2[("Cloudflare R2 / S3<br/>or Cloudinary")]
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

## S3T Pulse (`/pulse`)

```mermaid
flowchart LR
  subgraph Browser["/pulse (React 19)"]
    PAGES["pages<br/>dossiers, reels, tracker"]
    TOOLS["WebMCP page tools"]
    ASK{"consent dialog"}
  end
  AGENT(["browser agent"]) --> TOOLS
  TOOLS -- "read" --> PAGES
  TOOLS -- "sign_petition" --> ASK
  ASK -- "approved by the person" --> SIGN
  PAGES -- "sign button" --> SIGN["POST …/petition<br/>bearer + request id"]
  SIGN --> TX["MongoDB transaction<br/>insert signature + $inc"]
  TX -. "change stream" .-> PUB["publisher"]
  PUB -- "petition.updated, absolute count" --> PUSHER(("Pusher"))
  PUSHER --> PAGES
  PAGES -- "presigned PUT" --> R2[("R2")]
```

- **One signature per person.** A unique index on (dossier, uid) decides, not the client. A repeated request with the same id returns the stored result, so a lost answer can be retried.
- **Absolute counts.** Events carry the new total. A late or repeated event cannot count twice, and lower totals are ignored.
- **One publisher at a time.** With `PULSE_CHANGE_STREAM=true` the change stream publishes, which also covers writes from other API instances. If it stops, the route publishes again.
- **Agents have no rights of their own.** A page tool uses the session of the signed-in person, and only the answer "approved" leads to a write.
- **No media bytes in the API.** The browser sends the file to the bucket; the API only signs and stores metadata.

## Quality gates

```mermaid
flowchart LR
  PR["pull_request"] --> S["static: tsc --noEmit · ESLint (jsx-a11y) · penalty guard"]
  PR --> U["unit: streak regression tests · Vitest (web jsdom + node)"]
  S --> E["e2e: Playwright + axe (WCAG 2.2 AA) · production CSP"]
  U --> E
  S --> L["lighthouse: production build + API · LHCI a11y ≥ 0.95"]
  S --> M["mongo: transactions, retries, change stream on a real replica set"]
  M --> R
  E --> R{"CI required checks"}
  L --> R
  U --> R
  S --> R
```

`CI required checks` fails unless every job succeeded; it is the one status to mark as required in branch protection.

The MCP server (`packages/mcp-audit-server`) and the self-healing agent (`packages/qa-agent`) are developer tools, not part of the deployed app; see `AGENTS.md` for their permissions.

## Deployment

Step-by-step guide: [DEPLOY.md](DEPLOY.md). The web app calls the API with relative `/api/...` URLs; the web host proxies them, so the browser sees one origin. The build writes the proxy rule and the security headers from environment variables.
