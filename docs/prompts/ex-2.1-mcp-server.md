# Exercise 2.1: Custom MCP server (v2 SDK) (+ Sprint 3 part 1)

**Package:** `packages/mcp-audit-server` · **Route:** `/exercises/2-1` · **Commit scope:** `ex2.1` · **Minimum:** 10 commits

## Target contract
- `@modelcontextprotocol/server` (v2 split SDK) + `zod/v4`. Never `@modelcontextprotocol/sdk` v1.
- `server.registerTool(name, { description, inputSchema, outputSchema, annotations: { readOnlyHint: true } }, handler)`.
- Tools: `check_env_leaks` (hardcoded secrets, un-gitignored `.env`, leaked keys) and `audit_wcag_buttons` (clickable `<div>`/`<span>` with `onClick`, icon-only buttons without `aria-label`).
- Findings or expected errors (file not found, path outside root) return `{ isError: true, content: [{ type: 'text', text }], structuredContent }`; never crash the process.
- stdio transport: only JSON-RPC frames on stdout, every log on stderr.
- Streamable HTTP: bind `127.0.0.1`, strict `Origin` allowlist → 403 on mismatch.

## Steps (one commit each)
1. `build(ex2.1)`: create the workspace package with the v2 SDK and zod.
2. `feat(ex2.1)`: `fs.ts` `collectFiles(root, globs)` sandboxed to the root (reject `..` and absolute escapes).
3. `feat(ex2.1)`: pure `scanEnvLeaks(files)` scanner (AWS/R2 keys, Stripe, generic `*_SECRET=` literals, `.env` not in `.gitignore`) with masked previews.
4. `test(ex2.1)`: scanner tests on planted and clean fixtures (`fixtures/planted`, `fixtures/clean`), including false-positive cases.
5. `feat(ex2.1)`: pure `scanWcagButtons(files)` scanner (brace-aware JSX tag end so `onClick={() => …}` is parsed correctly).
6. `test(ex2.1)`: WCAG scanner tests.
7. `feat(ex2.1)`: `createAuditServer()` registering both tools with input/output schemas and `structuredContent`.
8. `test(ex2.1)`: in-memory client/server test: list tools, call each, assert `isError` on planted fixture and on missing path.
9. `feat(ex2.1)`: stdio entry; `log()` writes to stderr only.
10. `test(ex2.1)`: spawn stdio server, assert stdout contains only valid JSON-RPC lines.
11. `feat(ex2.1)`: Streamable HTTP entry (stateless) on 127.0.0.1 with Origin validation.
12. `test(ex2.1)`: HTTP test: bad Origin → 403, allowed Origin → tool call works.
13. `feat(ex2.1)`: `.mcp.json` at repo root registering the server for Claude Code.
14. `feat(ex2.1)`: `/exercises/2-1` page: browser playground running the same pure scanners on editable sample code, shows JSON result with `isError`.
15. `docs(ex2.1)`: package `AGENTS.md` + audit entry for any v1-SDK or `server.tool()` hallucination.

## Done when
`npx @modelcontextprotocol/inspector` (optional, manual) lists both tools; tests green; ≥ 10 `(ex2.1)` commits.
