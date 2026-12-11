# Homework 2: Custom web-dev MCP server & self-healing QA agent (20%)

**Route:** `/homework/2` · **Packages:** extend `packages/mcp-audit-server` and `packages/qa-agent` · **Commit scope:** `hw2` · **Minimum:** 10 commits

## Acceptance contract (slide + Part 2 slide 31)
- Tool 1 `scan_env_secrets`: read-only (`readOnlyHint: true`), regex + AST scan of `.env`, config and source for API keys, unmasked tokens, uncommitted `.env`.
- Tool 2 `audit_wcag_route`: read-only; launches headless Playwright, navigates to a URL, takes the accessibility tree (`page.locator('body').ariaSnapshot()`; `page.accessibility.snapshot()` is removed in current Playwright, verify before using), reports unlabeled buttons, missing labels, broken heading order. Returns `structuredContent: { violationCount, violations }`.
- Tool 3 `propose_a11y_patch` [MUTATING]: `readOnlyHint: false`, generates a unified diff for a violation; applying it is gated by `toolApproval: { propose_a11y_patch: 'user-approval' }`.
- `ToolLoopAgent` with `stopWhen: isStepCount(15)`.
- stdio logs to stderr only; HTTP listener on 127.0.0.1 with Origin check. Root `AGENTS.md` documents all 3 tools and limits.

## Steps (one commit each)
1. `feat(hw2)`: `scan_env_secrets` tool reusing the env scanner + AST pass with the TypeScript compiler API for string literals assigned to `*key*|*secret*|*token*` identifiers.
2. `test(hw2)`: tests incl. `.env` present but not ignored, masked output.
3. `feat(hw2)`: `parseA11ySnapshot()` for Playwright aria snapshots (unnamed button/link, input without name, heading level jumps).
4. `test(hw2)`: parser tests with recorded snapshots.
5. `feat(hw2)`: `audit_wcag_route` tool (URL must be `http://localhost`/`127.0.0.1` allowlist; closes the browser in `finally`).
6. `test(hw2)`: tool test against a tiny static HTML fixture served locally.
7. `feat(hw2)`: `propose_a11y_patch` tool: input `{ file, violation }`, output unified diff only (does not write).
8. `test(hw2)`: diff generation tests (div onClick → button, icon button gets aria-label).
9. `feat(hw2)`: agent wiring: 3 tools + `applyPatch` executor behind `toolApproval`, `isStepCount(15)`.
10. `test(hw2)`: mock model: approval required, denied patch is not written, step cap respected.
11. `feat(hw2)`: CLI `npm run qa:agent -- --route /homework/1`.
12. `feat(hw2)`: `/homework/2` page: tool cards with permission badges (read-only / mutating), recorded run transcript, approval UI demo.
13. `test(hw2)`: Playwright for the page + axe.
14. `docs(hw2)`: AGENTS.md tool table (name, permission, autonomous policy, scope) + audit entries.

## Manual steps to ask me for
An `ANTHROPIC_API_KEY` (or Gemini key) only if I want a live agent run; tests must pass without it.
