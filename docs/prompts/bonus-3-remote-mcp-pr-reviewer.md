# Bonus A3: Streamable HTTP MCP PR reviewer

**Package:** `packages/mcp-pr-reviewer` · **Workflow:** `.github/workflows/pr-review.yml` · **Commit scope:** `bonus3` · **Minimum:** 10 commits

## Contract (slide 38)
- Stateless `POST /mcp`: Origin allowlist → 403, verify `MCP-Protocol-Version` header, reject unknown methods.
- CI: build a preview, run Playwright a11y snapshots and Chrome DevTools LCP/INP traces.
- Model binding over Streamable HTTP only (Gemini `@google/genai` per slide, or Claude via the Anthropic API MCP connector; choose one and document it). Tool names in snake_case.
- Post one Markdown review table comment on the PR; reviewer is read-only (`permissions: pull-requests: write, contents: read`), never merges.
- Secrets never exposed to fork PRs (`pull_request` not `pull_request_target`, or skip when `github.event.pull_request.head.repo.fork`).

## Steps (one commit each)
1. `build(bonus3)`: create the package.
2. `feat(bonus3)`: HTTP server with Origin + protocol-version guards.
3. `test(bonus3)`: 403 / 400 / 200 tests.
4. `feat(bonus3)`: tool `diff_risk_summary` (reads a diff passed in, flags forbidden imports, secrets, missing tests).
5. `feat(bonus3)`: tool `a11y_snapshot_report` (reads Playwright snapshot JSON artifact).
6. `feat(bonus3)`: tool `web_vitals_report` (reads DevTools trace summary).
7. `test(bonus3)`: tool tests.
8. `feat(bonus3)`: reviewer script: call model with the remote MCP server, render Markdown table.
9. `test(bonus3)`: renderer snapshot test with a mocked model.
10. `ci(bonus3)`: workflow: preview build + Playwright + DevTools trace artifacts.
11. `ci(bonus3)`: review step with fork isolation and least-privilege permissions.
12. `docs(bonus3)`: branch protection guide (required human review) + AGENTS.md section.

## Manual steps to ask me for
Model API key as a GitHub Actions secret; enabling branch protection.
