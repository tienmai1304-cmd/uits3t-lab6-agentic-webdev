# Mini project: S3T Pulse — verified civic & media hub

**Route base:** `/pulse` (in this repo) · **Commit scope:** `pulse` · **Minimum:** 10 commits per milestone (≥ 40 total)

Run this as **4 separate prompts, one per milestone**. Do not start a milestone before the previous one is green and reviewed.

## Shared contract (slides 40–45)
- Track A #JusticeForHimassTanVuu: Handcam POV reels (60fps video), Recoil telemetry HUD, evidence dossiers `/pulse/dossier/:id`, atomic `$inc` petition counter + Pusher.
- Track B Man Dan FC: streak tracker, relegation table delta, matchday fan feed (reuse Homework 3).
- Frontend: React 19, React Router v7, Split Context + `useReducer`, native `<dialog>`, WCAG 2.2 AA, 44px targets, Lighthouse a11y ≥ 95, zero `any`.
- Backend: Express 5, Mongoose, Firebase bearer → 401, presigned media only (zero media bytes in API RAM).
- Dual agents: browser WebMCP tools gated by `requestUserInteraction` consent + `/public/llms.txt`; custom MCP server v2 + ToolLoopAgent with `stopWhen`.
- CI + Sentry CWV + `AI_FAILURE_AUDIT.md`. `scripts/s3t_pulse_verify.sh` prints the 5 checks.
- Penalty guard (−20): no exposed credentials, no Heroku URLs, no gridfs, no unapproved mutating agent writes.

## Milestone prompts

### M1: core foundations (`feat(pulse-m1)`, ≥ 10 commits)
Shell with landmarks and skip link, `/pulse` layout routes (home, dossier list, `dossier/:id`, tracker, reels), Split Context (state vs dispatch) with pure reducer + tests, theme tokens, `@container` sliding drawer, keyboard navigation hook, AbortController data hooks, dossier Zod schemas + API CRUD, e2e + axe per route.

### M2: media & feeds (`feat(pulse-m2)`, ≥ 10 commits)
Reel upload via presigned PUT (video/mp4, size limit), reels player (`requestVideoFrameCallback`, preload strategy, captions track), Recoil HUD overlay from JSON telemetry, petition `$inc` endpoint + idempotency (reuse Bonus A1), Pusher/Change Stream wiring, Man Dan FC tracker embedded, tests for each.

### M3: dual-agent integration (`feat(pulse-m3)`, ≥ 10 commits)
WebMCP tools registered in the browser (`navigator.modelContext` when available, feature-detected) for "open dossier", "sign petition" (requires `requestUserInteraction` consent dialog), "summarize streak"; `/public/llms.txt`; MCP server v2 tools from Homework 2 pointed at `/pulse` routes; ToolLoopAgent with `stopWhen`; AGENTS.md tool table; tests with mocked model and fake `modelContext`.

### M4: CI/CD & hardening (`feat(pulse-m4)`, ≥ 10 commits)
CI multi-stage (typecheck, lint, unit, e2e + axe, Lighthouse CI), Sentry error boundary + CWV, security headers (Bonus A4), `scripts/s3t_pulse_verify.sh` running all gates and printing `[CHECK 1..5] VERIFIED`, staging deploy docs, final audit entries.

## Manual steps to ask me for
All third-party accounts (Firebase, R2/Cloudinary, Pusher, MongoDB Atlas, Sentry, hosting) and the final deploy.
