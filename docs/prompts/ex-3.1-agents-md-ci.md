# Exercise 3.1: AGENTS.md standard & verification CI gates

**Route:** `/exercises/3-1` · **Commit scope:** `ex3.1` · **Minimum:** 10 commits

## Target contract
- Root `AGENTS.md`: setup, commands, code style, boundaries (forbidden packages and patterns), PR rules, commit rules.
- Scoped `apps/api/AGENTS.md`, `packages/*/AGENTS.md` that override the root (closest file wins).
- GitHub Actions `.github/workflows/ci.yml`: (1) `tsc --noEmit`, (2) ESLint, (3) Vitest, (4) Playwright headless, on push and pull_request.
- `scripts/audit-secrets.ts` gate.
- Bug fixes come with a reproduction test first.

## Steps (one commit each)
1. `chore(ex3.1)`: route + page shell.
2. `docs(ex3.1)`: root `AGENTS.md` (setup + commands sections).
3. `docs(ex3.1)`: `AGENTS.md` boundaries + PR/commit rules.
4. `docs(ex3.1)`: scoped `AGENTS.md` for api and packages.
5. `build(ex3.1)`: root scripts `typecheck`, `lint`, `test`, `test:e2e`, `check`.
6. `feat(ex3.1)`: `scripts/audit-secrets.ts` (reuses the MCP scanner) + `npm run audit:secrets`.
7. `test(ex3.1)`: test the audit script exits non-zero on a planted fixture.
8. `ci(ex3.1)`: `ci.yml` static job (typecheck, lint, audit:secrets).
9. `ci(ex3.1)`: unit job (Vitest).
10. `ci(ex3.1)`: e2e job (Playwright chromium, upload report on failure).
11. `feat(ex3.1)`: `/exercises/3-1` page that renders the real `AGENTS.md` and `ci.yml` (`?raw` imports) with a gate checklist.
12. `test(ex3.1)`: Playwright test for the page; axe 0 violations.
13. `docs(ex3.1)`: `AI_FAILURE_AUDIT.md` template with the 4-part post-mortem (prompt, faulty output, root cause, verified fix commit).

## Done when
`npm run check` green locally; CI green on GitHub after push; ≥ 10 `(ex3.1)` commits.
