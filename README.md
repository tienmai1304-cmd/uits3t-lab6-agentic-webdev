# UIT S3T Lab 6 — Agentic Web Dev

One monorepo for every Lab 6 exercise. Each exercise is its own route in the web app, with its own atomic commit history (`git log --oneline --grep "(ex1.2)"`).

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

## Stack
React 19 (`createRoot`) · TypeScript strict · Zod v4 · React Router 7 · Vite · Express 5 · Mongoose 9.13 · Multer 2.5 · R2/S3 presigner · Firebase modular · pusher-js · `@modelcontextprotocol/server` v2 · AI SDK 7 `ToolLoopAgent` · Playwright MCP · Vitest · Playwright + axe

## Run locally (no keys needed)
```bash
npm install
npm run dev:api    # http://127.0.0.1:4000 — demo auth, in-memory posts, dev bucket emulator
npm run dev        # http://localhost:5173
```
Real services are optional: copy `apps/web/.env.example` → `apps/web/.env.local` (Firebase, Pusher) and `apps/api/.env.example` → `apps/api/.env` (MongoDB Atlas, Cloudflare R2, Firebase Admin).

## Verify
```bash
npm run typecheck && npm run lint && npm run audit:secrets && npm test
npx playwright install chromium && npx playwright test   # or PW_CHANNEL=chrome npx playwright test
```

## MCP & agent
```bash
npm run start -w @lab6/mcp-audit-server                      # stdio MCP server (also registered in .mcp.json)
npm run start:http -w @lab6/mcp-audit-server                 # Streamable HTTP on 127.0.0.1:3333/mcp
ANTHROPIC_API_KEY=… npm start -w @lab6/qa-agent -- apps/web/src   # bounded QA agent, y/N patch approvals
npm run snapshot -w @lab6/qa-agent -- http://localhost:5173/exercises/0-2   # Playwright MCP a11y audit
```

## Governance
- `AGENTS.md` (+ scoped copies in `apps/api`, `packages/mcp-audit-server`) — rules for AI coding agents
- `AI_FAILURE_AUDIT.md` — logged AI failures with root cause and fix commits
- `docs/prompts/` — the per-exercise prompts used to drive the AI agent

## Deviations from the handout (with reasons)
- **Mongoose 9.13** instead of 8.x: every 8.x release pins a `mongodb` driver with critical advisories.
- **Model id** is configurable (`QA_MODEL`); the handout's `claude-3-5-sonnet-20241022` is retired.
- **Dev bucket emulator** (`apps/api/src/media/localBucket.ts`) stands in for R2 when no keys are set. It enforces the same signature/expiry/content-type rules; production uses `s3Driver.ts`.
