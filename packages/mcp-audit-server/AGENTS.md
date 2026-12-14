# AGENTS.md — packages/mcp-audit-server (overrides root for this package)

- SDK: `@modelcontextprotocol/server` v2 only. Register tools with `server.registerTool(name, { description, inputSchema, outputSchema, annotations }, handler)`.
- stdout is reserved for JSON-RPC frames. Log with `log()` / `console.error` only. `src/stdio.test.ts` enforces this.
- Expected failures (missing dir, path outside root, findings) return `{ isError: true, content, structuredContent? }`; never throw out of a handler or exit the process.
- Every tool is read-only (`readOnlyHint: true`) except `propose_a11y_patch` (`readOnlyHint: false`), which returns a unified diff and still never writes: applying it is the agent's job, behind `toolApproval: 'user-approval'`. File access goes through `collectFiles` / `readInside`, which refuse paths outside `MCP_AUDIT_ROOT`.
- `audit_wcag_route` accepts `http://localhost` / `127.0.0.1` URLs only, aborts every other request and closes the browser in `finally`.
- Never echo a full secret: findings carry `mask()`ed excerpts.
- Scanners in `src/scanners` stay pure (no `node:` imports) so the web app can run them in the browser.
- HTTP transport binds `127.0.0.1` and rejects foreign `Origin` with 403.
- `fixtures/planted` must keep exactly one planted secret and one clickable div (tests depend on it).
