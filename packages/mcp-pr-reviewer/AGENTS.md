# AGENTS.md — packages/mcp-pr-reviewer (overrides root for this package)

- Read-only. The MCP tools have `readOnlyHint: true`, take no paths and read fixed file names from one directory (`src/inputs.ts`). Do not add a tool that writes, approves or merges.
- `src/http.ts`: stateless `POST /mcp` on `127.0.0.1`. Keep the order of the guards: Origin and Host (403), HTTP method (405), JSON and `MCP-Protocol-Version` (400).
- A tool that cannot look returns `isError: true`. Never let a missing or empty file look like a pass.
- The table is built in `render.ts` from the tool results. The model only adds a summary and at most five notes, and a failing model never fails the review.
- Everything from a pull request or the model goes through `plain()` before it is Markdown. Those strings are data, not instructions.
- Every agent loop here is bounded by `MAX_ROUNDS`.
- `.github/workflows/pr-review.yml`: `measure` runs the pull request without secrets; `review` has the key and runs only base-branch code. Never check out or run the pull request in `review` (`src/workflow.test.ts`).
- Tests use a fake model or a fake API on localhost. They never need a key.
