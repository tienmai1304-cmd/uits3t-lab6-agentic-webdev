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

## Offline posts (`/bonus/1`)

```mermaid
flowchart LR
  CLICK["Post evidence<br/>new clientRequestId"] --> CARD["card at once<br/>useOptimistic"]
  CLICK --> IDB[("IndexedDB<br/>image, caption, id, uid")]
  IDB -- "page load, online, submit" --> LOCK{"Web Lock<br/>one tab sends"}
  LOCK -- "new token, new signature" --> UP["upload, then POST /api/v2/posts"]
  UP --> IDX["unique partial index"]
  IDX -- "first: 201 + Pusher" --> DONE["server post replaces the card"]
  IDX -- "repeat: 200, same post" --> DONE
  UP -- "no connection" --> IDB
  UP -- "timeout, 4xx, 5xx after retries" --> FAIL["Retry or Discard"]
```

- **Two layers.** The lock saves work and keeps tabs from racing. The index is what guarantees a single post, also when a lock or an answer is lost.
- **A retry uploads again.** The signed URL has expired by then, so the image gets a new address. The server ignores it and returns the first post; the second image stays unused in the bucket.

## Moderation and the three databases (`/bonus/2`)

```mermaid
flowchart LR
  MOD["moderator<br/>hide + reason"] --> ROLE{"requireRole<br/>PostgreSQL"}
  ROLE -- "no: 403" --> STOP["nothing happens"]
  ROLE -- "yes" --> LOG[("PostgreSQL<br/>append-only log")]
  LOG -- "then" --> POST[("MongoDB<br/>post.hidden = true")]
  POST -. "change stream + saved token" .-> PUB["publisher"]
  PUB -- "post.hidden { _id }" --> PUSHER(("Pusher"))
  PUSHER --> FEED["open feeds drop the post"]
  SIGN["upload signature"] --> LIMIT{"20 per minute"}
  LIMIT --- REDIS[("Redis<br/>or memory")]
```

- **Log first.** There is no transaction over two databases. This order can leave an entry without an effect, and a second entry then says that it failed; the other order could hide a post without a trace.
- **The database keeps the log append-only.** Triggers refuse updates and deletes, so a bug in the API cannot rewrite it.
- **At least once.** The resume token is saved after publishing. A crash repeats an event, and browsers ignore a post they already have. When the token is too old for the oplog, the stream starts from now.
- **The limit fails open to memory.** An unreachable Redis costs at most half a second per request and never blocks an upload.

## Uploads: who checks the bytes

Only `POST /api/v2/avatar` receives a file in the API. There, `magicBytes.ts` detects the real type and `hiddenContent.ts` looks for HTML, scripts, programs and archives inside a valid image.

**Direct uploads never pass through the API.** Evidence images and reels go from the browser straight to R2 or Cloudinary, so neither check runs on them. The API sees only the type and size the client *claims*. This protects them instead:

| Layer | R2 / S3 (`s3Driver.ts`) | Cloudinary (`cloudinaryDriver.ts`) |
| --- | --- | --- |
| Before signing | Sign-in; Zod allows JPEG, PNG, WebP up to 5 MB (reels: MP4 up to 50 MB) | The same |
| Type | `Content-Type` is signed; another type gets 403. The content itself is not checked. | `allowed_formats` is signed; other formats are rejected |
| Size | `Content-Length` is signed | Cannot be signed; only the limits of the Cloudinary plan apply |
| Name | Key built by the server from the verified uid and a random id | The same, signed as `public_id`, with `overwrite=false` |
| Lifetime | 120 s. The URL works more than once in that time, but only for its own key. | 3600 s; a replay cannot replace the file |

What remains possible on R2 is an object named `.jpg` whose bytes are something else. It does little harm:

- It is served as `image/jpeg`, and browsers never turn a declared image type into HTML ([MIME Sniffing, section 7](https://mimesniff.spec.whatwg.org/#determining-the-computed-mime-type-of-a-resource)).
- It is served from another origin, so it cannot reach the session of the web app.
- The CSP allows that origin in `img-src` and `media-src` only, never in `script-src`.

Known limits:

- This repo cannot add `X-Content-Type-Options: nosniff` to files served by R2 or Cloudinary. The header it sends covers the API and the web app.
- `POST /api/v2/media/sign-cloudinary` (Homework 4 contract, not used by the web app) signs only `folder` and `timestamp`, so it does not restrict the format.
- `POST /api/v2/posts` accepts only an address this server hands out for the signed-in user (`isOwnEvidenceUrl`), but it does not check that the upload happened. Posts saved before this rule keep whatever address they have; the CSP stops the web app from loading images from other hosts.

Checking the bytes of direct uploads would need a step after the upload, for example a worker that reads each new object and deletes the bad ones.

## Quality gates

```mermaid
flowchart LR
  PR["pull_request"] --> S["static: tsc --noEmit · ESLint (jsx-a11y) · penalty guard"]
  PR --> U["unit: streak regression tests · Vitest (web jsdom + node)"]
  S --> E["e2e: Playwright + axe (WCAG 2.2 AA) · production CSP"]
  U --> E
  S --> L["lighthouse: production build + API · LHCI a11y ≥ 0.95"]
  S --> M["mongo: transactions, idempotent posts, retries, change stream on a real replica set"]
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
