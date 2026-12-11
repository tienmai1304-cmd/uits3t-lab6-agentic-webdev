# Exercise 2.2: ToolLoopAgent, Playwright MCP & DevTools MCP (+ Sprint 3 part 2)

**Package:** `packages/qa-agent` · **Route:** `/exercises/2-2` · **Commit scope:** `ex2.2` · **Minimum:** 10 commits

## Target contract
- AI SDK `ToolLoopAgent` with `stopWhen: isStepCount(N)` (slide says 20 for the exercise, 15 for Homework 2; pick one constant and test it).
- `toolApproval: { applyPatch: 'user-approval' }`; the CLI asks y/N before any file write.
- Bridge to MCP tools: own audit server (stdio) + `@playwright/mcp` (`browser_navigate`, `browser_snapshot`) + `chrome-devtools-mcp` (console errors, LCP/INP).
- Model from env (`QA_MODEL`, default `claude-opus-5-5` via `@ai-sdk/anthropic`; Gemini via `@google/genai` optional). No API key in repo.
- Tests use the AI SDK mock language model, never a real network call.

## Steps (one commit each)
1. `build(ex2.2)`: create the package (ai, @ai-sdk/anthropic, @modelcontextprotocol/client, @playwright/mcp).
2. `feat(ex2.2)`: `applyPatch` tool: validates a unified diff, restricted to repo root, dry-run first.
3. `test(ex2.2)`: applyPatch tests (valid patch, path escape rejected, malformed diff).
4. `feat(ex2.2)`: `mcpBridge.ts` connecting MCP clients over stdio and exposing their tools to the AI SDK.
5. `feat(ex2.2)`: `createQaAgent()` with `MAX_STEPS`, instructions, tools, `toolApproval`.
6. `test(ex2.2)`: mock-model test: agent stops at the step cap.
7. `test(ex2.2)`: mock-model test: an `applyPatch` call yields a `tool-approval-request` and nothing is written until approved.
8. `feat(ex2.2)`: `ariaSnapshot.ts` parser that finds unnamed buttons/links/inputs in a Playwright snapshot.
9. `test(ex2.2)`: parser tests on recorded snapshots.
10. `feat(ex2.2)`: `playwrightSnapshot.ts` script: navigate to `/exercises/0-2`, wait for content, snapshot, report issues.
11. `feat(ex2.2)`: `cli.ts` with readline approval loop and bounded rounds.
12. `feat(ex2.2)`: add `chrome-devtools` to `.mcp.json`; document how to run a performance trace.
13. `feat(ex2.2)`: `/exercises/2-2` page: simulated agent trace (step counter, approval dialog, final report) driven by a deterministic script.
14. `test(ex2.2)`: Playwright: run the simulated loop, reject then approve the patch, assert step cap shown.
15. `docs(ex2.2)`: audit entries (e.g. hallucinated `maxSteps` option, old `experimental_` APIs).

## Done when
`npm run qa:snapshot` (or equivalent) reports 0 issues on the feed route; tests green; ≥ 10 `(ex2.2)` commits.
