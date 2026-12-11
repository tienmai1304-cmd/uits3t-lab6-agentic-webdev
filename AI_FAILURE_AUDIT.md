# AI_FAILURE_AUDIT.md

Journal of real AI-generated failures found while building Lab 6 (15% of the grade).
Each entry follows the mandatory 4-part post-mortem: **(1) prompt/context → (2) faulty AI output → (3) root cause → (4) verified fix** (commit + test).

> Entries 1–8 were logged while the exercises were generated with an AI coding agent. Add your own entries below the template as you continue with the homework.

---

## 1. Mongoose `models` imported as a named ESM export — API crashed on boot
- **Date:** 2026-12-11 · **Area:** Ex 1.2
- **(1) Prompt:** "Define a Mongoose Post schema with timestamps and createdAt indexes; reuse the model if already compiled."
- **(2) Faulty output:** `import { model, models, Schema } from 'mongoose';` → `SyntaxError: The requested module 'mongoose' does not provide an export named 'models'` when running `npm run dev:api`.
- **(3) Root cause:** The model pattern-matched CommonJS/bundler examples. Mongoose ships CJS; Node's ESM named-export detection does not expose `models`. `tsc` passed because the type declarations do export it — only runtime revealed it. Unit tests never imported the real model.
- **(4) Fix:** use the default export (`mongoose.models.Post ?? mongoose.model(...)`) — commit `243b321`; regression test that loads the model under native ESM and checks indexes — `4789728`.

## 2. Mongoose 8 (as prescribed by the handout) pulls a critical-vulnerability driver
- **Date:** 2026-12-11 · **Area:** Ex 1.2
- **(1) Prompt:** "Use Mongoose 8 for the Post schema" (from the lab contract).
- **(2) Faulty output:** `npm i mongoose@8` → `npm audit`: 2 critical (GHSA-qmhq-mh7j-xr7c, GHSA-77w5-j825-v4qm) in the bundled `mongodb` driver.
- **(3) Root cause:** Version numbers in specs/LLM memory go stale; no 8.x release ships the patched driver.
- **(4) Fix:** Mongoose `^9.13.4` (same API surface used here), documented in the commit body — `0b08672`. `npm audit --omit=dev` → 0 vulnerabilities.

## 3. WCAG auditor regex stopped at `=>` inside JSX attributes
- **Date:** 2026-12-11 · **Area:** Ex 2.1
- **(1) Prompt:** "Scan TSX for clickable divs and toggle buttons missing aria-pressed."
- **(2) Faulty output:** `/<button(\s[^>]*?)?(\/?)>/` — the `>` of `onClick={() => setLiked(v => !v)}` ended the tag early, so toggle buttons were never flagged.
- **(3) Root cause:** Regex treats JSX as HTML; JSX attributes contain arbitrary JS expressions.
- **(4) Fix:** brace/quote-aware `tagEnd()` scanner — `c0bb229`; failing test "flags toggle buttons that do not expose aria-pressed" — `f28a29b`.

## 4. Secret scanner false positive on `autoComplete="new-password"`
- **Date:** 2026-12-11 · **Area:** Ex 2.1 / found by the Ex 3.1 CI gate
- **(1) Prompt:** "Detect generic secret assignments like `password: '...'`."
- **(2) Faulty output:** `/\b(password|secret…)\b["']?\s*[:=]\s*["'][^"'\s]{8,}["']/` matched `'new-password' : 'current-password'` in `AuthForm.tsx`, failing `npm run audit:secrets`.
- **(3) Root cause:** `\b` treats `-` as a word boundary, so the key inside a value matched.
- **(4) Fix:** negative look-behind `(?<![\w-])` + regression test — `0122b9f`.

## 5. Retired model id in the handout's ToolLoopAgent contract
- **Date:** 2026-12-11 · **Area:** Ex 2.2
- **(1) Prompt/context:** Lab 6 Part 2 slide: `model: 'anthropic/claude-3-5-sonnet-20241022'`.
- **(2) Faulty output:** a dated, retired model id copied verbatim would fail at runtime.
- **(3) Root cause:** Training-data/spec staleness; model ids change faster than course material.
- **(4) Fix:** model is injected (`createQaAgent(model, tools)`), CLI reads `QA_MODEL` (default `claude-opus-5-5`); tests use `MockLanguageModelV4` so CI never depends on a live model — `c8b22eb`, `0d36980`, `0ef361a`.

## 6. Playwright MCP snapshot taken before the lazy route rendered → false "0 issues"
- **Date:** 2026-12-11 · **Area:** Ex 2.2
- **(1) Prompt:** "Navigate to the feed with Playwright MCP and audit browser_snapshot."
- **(2) Faulty output:** `browser_navigate` → `browser_snapshot` returned only `Loading exercise…`; the audit reported `0 button(s), 0 issue(s)` — a green result that verified nothing.
- **(3) Root cause:** Code-split routes; navigation resolves before React finishes loading the chunk. The agent trusted an empty result.
- **(4) Fix:** `browser_wait_for` on real content before the snapshot; result now `11 button(s), 0 issue(s)` — `68e46b6`.

## 7. `require.resolve('@playwright/mcp/cli.js')` — path not exported
- **Date:** 2026-12-11 · **Area:** Ex 2.2
- **(2) Faulty output:** `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- **(3) Root cause:** Package `exports` map only exposes `.` and `./package.json`; deep-import habits from pre-exports packages.
- **(4) Fix:** resolve `package.json` and join `cli.js` — `68e46b6`.

## 8. Scrollable `<pre>` blocks failed axe `scrollable-region-focusable`
- **Date:** 2026-12-11 · **Area:** Ex 2.1/2.2 pages, found by Ex 3.1 axe suite
- **(2) Faulty output:** plain `<pre>` with `overflow-x: auto` — keyboard users cannot scroll it (WCAG 2.1.1).
- **(3) Root cause:** Generated UI looked fine visually; a11y of overflow containers is rarely in training examples.
- **(4) Fix:** `CodeBlock` = labelled focusable region — `d72b689`; guarded by `tests/e2e/a11y.spec.ts` (`f2029e9`).

---

## Template (copy for new entries)

## N. Title
- **Date:** YYYY-MM-DD · **Area:** HW x / Ex x.y
- **(1) Prompt issued:** exact prompt or context given to the agent
- **(2) Faulty AI output:** exact snippet / error message
- **(3) Architectural root cause:** why the LLM failed
- **(4) Verified manual fix:** commit hash + test that proves it
