# AGENTS.md — packages/mcp-audit-server (overrides root for this package)

- SDK: `@modelcontextprotocol/server` v2 only. Register tools with `server.registerTool(name, { description, inputSchema, outputSchema, annotations }, handler)`.
- stdout is reserved for JSON-RPC frames. Log with `log()` / `console.error` only. `src/stdio.test.ts` enforces this.
- Expected failures (missing dir, path outside root, findings) return `{ isError: true, content, structuredContent? }`; never throw out of a handler or exit the process.
- Tools are read-only (`readOnlyHint: true`). File access goes through `collectFiles`, which refuses paths outside `MCP_AUDIT_ROOT`.
- Never echo a full secret: findings carry `mask()`ed excerpts.
- Scanners in `src/scanners` stay pure (no `node:` imports) so the web app can run them in the browser.
- HTTP transport binds `127.0.0.1` and rejects foreign `Origin` with 403.
- `fixtures/planted` must keep exactly one planted secret and one clickable div (tests depend on it).
