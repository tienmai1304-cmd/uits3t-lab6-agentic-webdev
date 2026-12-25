# AGENTS.md — UIT S3T Lab 6 (Linux Foundation AAIF format)

Instructions for AI coding agents (Claude Code, Codex, Copilot, Gemini CLI, Cursor) working in this repo.
A closer `AGENTS.md` inside a sub-package overrides this file for that package.

## Project map
- `apps/web` — React 19 (`createRoot`) + TypeScript strict + Zod v4 + React Router 7 (Vite). One route per exercise: `/exercises/:slug`; homework at `/homework/:slug`; bonus at `/bonus/:slug`. Colours only in `src/styles/tokens.css` (`contrast.test.ts` fails otherwise).
- `apps/api` — Express 5 + Mongoose + Multer 2.5 + R2/S3 presigner. See `apps/api/AGENTS.md`.
- `packages/mcp-audit-server` — MCP server (`@modelcontextprotocol/server` v2). See its `AGENTS.md`.
- `packages/qa-agent` — AI SDK 7 `ToolLoopAgent` + Playwright MCP. HW 2 self-healing agent: `src/selfHealingAgent.ts`, CLI `npm run qa:agent -- --route /homework/1`.
- `packages/mcp-pr-reviewer` — Bonus A3, read-only PR reviewer: Streamable HTTP MCP server + Gemini. See its `AGENTS.md`.
- `tests/e2e` — Playwright + axe suites.

## Setup
```bash
npm ci
npm run dev        # web  → http://localhost:5173
npm run dev:api    # api  → http://127.0.0.1:4000 (no keys needed: demo auth, in-memory DB, dev bucket)
```
Env templates: `apps/web/.env.example`, `apps/api/.env.example`. Never create or commit a real `.env`.

## Mandatory verification pipeline (run before every commit/PR)
1. `npm run typecheck` — `tsc --noEmit` in every workspace, 0 errors
2. `npm run lint` — ESLint incl. jsx-a11y and forbidden legacy imports
3. `npm run audit:secrets` — 0 findings
4. `npm test` — Vitest (web jsdom + node projects)
5. `npx playwright test` — E2E + axe WCAG 2.2 AA (set `PW_CHANNEL=chrome` to reuse local Chrome)

`bash scripts/s3t_pulse_verify.sh` runs all of these plus the penalty guard, the production CSP tests and Lighthouse.

A bug fix starts with a failing test that reproduces the bug, committed before or with the fix.

## MCP tools & autonomous policy (HW 2)
Server: `packages/mcp-audit-server` (stdio: logs on stderr only; HTTP: `127.0.0.1` + Origin check). Agent: `packages/qa-agent/src/selfHealingAgent.ts`.

| Tool | Permission | Autonomous policy | Scope |
| --- | --- | --- | --- |
| `scan_env_secrets` | read-only (`readOnlyHint: true`) | runs without asking (`not-applicable`) | one directory inside `MCP_AUDIT_ROOT`; regex + TypeScript AST; excerpts masked; flags `.env` not ignored by git |
| `audit_wcag_route` | read-only (`readOnlyHint: true`) | runs without asking (`not-applicable`) | `http://localhost` / `127.0.0.1` only, every other request aborted; headless Playwright aria snapshot; browser closed in `finally` |
| `propose_a11y_patch` | **mutating** (`readOnlyHint: false`, `destructiveHint: false`) | **`toolApproval: 'user-approval'`**: a human sees the diff and answers y/N | MCP side returns a unified diff only (never writes); after approval the agent's `applyUnifiedDiff` writes one file inside the repo root; stale diffs are refused |

Limits: `stopWhen: isStepCount(15)` per `generate()`; at most 5 approval rounds per CLI run; a denied patch returns `execution-denied` and must not be retried; the agent passes route *paths*, never hosts; secrets are reported for rotation, never patched. Tests run without `ANTHROPIC_API_KEY` (`MockLanguageModelV4`).

### S3T Pulse (`/pulse`)
`npm run qa:pulse` points the same server and agent at every Pulse page (`packages/qa-agent/src/pulseRoutes.ts`; a test fails when a route is missing). Add `-- --offline` to run the read-only tools only, without a model.

Browser-side WebMCP tools (`apps/web/src/pulse/agent`), registered while a `/pulse` page is open in a browser that has the API:

| Page tool | Permission | Policy | Scope |
| --- | --- | --- | --- |
| `open_dossier` | read-only (`readOnlyHint: true`) | runs without asking; a notice tells the person | navigates this tab to one dossier |
| `sign_petition` | **mutating** (`readOnlyHint: false`) | **consent dialog on every call**, through `requestUserInteraction` when the browser offers it | one signature for the signed-in account; a "no" lasts for the visit |
| `summarize_streak` | read-only (`readOnlyHint: true`) | runs without asking | reads the fictional Man Dan FC league |

Rules: a new mutating page tool must go through `consentFor()`; only the answer `'approved'` may lead to a write; agents use the normal API with the person's own sign-in, never a separate key. Keep this table and `apps/web/public/llms.txt` in step with `pulseTools.ts` (`agentDocs.test.ts` checks both).

## Approved stack
React 19, TypeScript strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Zod v4, React Router 7,
Express 5, Mongoose ≥ 9.13 (8.x pins a vulnerable mongodb driver), Multer ≥ 2.3, Firebase modular SDK,
pusher-js, `@aws-sdk/s3-request-presigner`, `@modelcontextprotocol/server` v2, `ai` 7 `ToolLoopAgent`, Vitest, Playwright.

## Strictly forbidden
- `gridfs-stream`, `multer-gridfs-storage` or any binary storage in MongoDB
- `ReactDOM.render` / `hydrate`, Create React App, MUI v4 `makeStyles`
- Firebase v8 namespaced SDK (`import firebase from 'firebase'`)
- Node-only `form-data` in browser code; manual multipart `Content-Type` headers
- `*.herokuapp.com` URLs, hardcoded secrets, secrets in `VITE_*` variables, committed `.env` files
- MCP v1 `server.tool(...)`, `SSEServerTransport`, `console.log` in an MCP stdio server
- `maxSteps` agents or any agent loop without `stopWhen`; mutating agent tools without `toolApproval: 'user-approval'`
- Clickable `<div>`/`<span>`; buttons without accessible names; list items keyed by array index

## Code style
- Validate every network/agent boundary with Zod (`safeParse` on untrusted input).
- Express 5: async handlers throw; `errorHandler` maps errors. No try/catch boilerplate in routes.
- Accessibility: native `<button>`, `<dialog>`, `<label htmlFor={useId()}>`, `aria-pressed` for toggles, 44px targets.
- Effects that subscribe (auth, Pusher) depend only on what they subscribe to and always return a cleanup.

## Commits & PRs
- Atomic commits, Conventional Commit prefix with exercise scope: `feat(ex1.2): …`, `test(ex2.1): …`, `fix(ex3.1): …`.
- One logical change per commit; tests in the same or the next commit.
- PR description lists: what changed, how it was verified (commands + results), and any AI failure logged in `AI_FAILURE_AUDIT.md`.
