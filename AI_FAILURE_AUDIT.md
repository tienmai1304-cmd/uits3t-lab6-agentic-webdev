# AI_FAILURE_AUDIT.md

Journal of real AI-generated failures found while building Lab 6 (15% of the grade).
Each entry follows the mandatory 4-part post-mortem: **(1) prompt/context → (2) faulty AI output → (3) root cause → (4) verified fix** (commit + test).

> Entries 1–8 were logged while the exercises were generated with an AI coding agent; entries 9+ while building the homework. Add your own entries above the template.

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

## 9. Composer read the image with `FormData.get()` → every jsdom test saw an empty file
- **Date:** 2026-12-14 · **Area:** HW 1
- **(1) Prompt issued:** "HW1 step 7: composer caption + image → sign → direct PUT with progress; Zod on every user input" (plus the repo rule "use native FormData").
- **(2) Faulty AI output:** `ComposerSchema.safeParse({ caption: data.get('caption'), file: data.get('media') })`. Three of four new Vitest cases failed: the image field always reported `Choose an image` although `user.upload()` had attached a 4-byte PNG.
- **(3) Architectural root cause:** user-event attaches files by redefining the input's `files` property; jsdom's form-data-set algorithm reads its internal file list, so `new FormData(form).get('media')` is an empty `File`. The agent applied a rule ("native FormData") literally to a value that is a DOM `FileList`, and assumed jsdom behaves like Chromium.
- **(4) Verified manual fix:** read the `File` from `form.elements.namedItem('media').files[0]` (still native, same object a browser `FormData` carries) — `7ca6b0c`; guarded by `PostComposer.test.tsx` (empty / wrong type / valid submit) and the real-browser upload in `tests/e2e/hw1.spec.ts` (`3e1360c`).

## 10. Stories "scrollable region" was focusable but the scrolling element was its child
- **Date:** 2026-12-14 · **Area:** HW 1 (latent since Ex 0.2)
- **(1) Prompt issued:** Ex 0.2 "Stories strip: horizontally scrolling, keyboard-reachable" → HW1 step 6 "Stories carousel with prev/next buttons and keyboard arrows".
- **(2) Faulty AI output:** `<div role="region" tabIndex={0}><ul className="stories">` with `overflow-x: auto` on `.stories` (the `<ul>`). The wrapper received focus, but arrow keys scrolled nothing because the wrapper itself never overflowed; axe passed because the `<ul>` had no focusable children to flag.
- **(3) Architectural root cause:** the model satisfied the lint rule (`tabIndex` on a region) and the axe rule independently, without checking that the focused element is the one that scrolls. Static checks cannot see which box overflows.
- **(4) Verified manual fix:** overflow moved to the focusable region, which is now the carousel track with `aria-roledescription="carousel"` and explicit ←/→/Home/End handling — `ddadd50`; `StoriesStrip.test.tsx` asserts the keyboard calls scroll the region, the HW1 Playwright flow clicks the Next button.

## 11. Toggle buttons changed their accessible name *and* `aria-pressed`
- **Date:** 2026-12-14 · **Area:** HW 1 (latent since Ex 0.2)
- **(1) Prompt issued:** "WCAG 2.2 AA post cards: `<button aria-pressed>`".
- **(2) Faulty AI output:** `aria-pressed={verified} aria-label={verified ? 'Remove verification' : 'Verify evidence'}` (same for Like/Unlike). Screen readers announce "Remove verification, toggle button, pressed" — the state twice, contradicting itself; the visible text "✔ Verified" was also not contained in the name (WCAG 2.5.3 Label in Name).
- **(3) Architectural root cause:** two common patterns (label swap for action buttons, `aria-pressed` for toggles) were merged; no automated check catches it (axe's label-in-name rule is experimental and off by default).
- **(4) Verified manual fix:** constant names "Like post" / "Verify evidence", state only via `aria-pressed`, icon `aria-hidden` — `18fae3c`; `EvidencePostCard.test.tsx` and `tests/e2e/flows.spec.ts` now assert the same name before and after pressing.

## 12. Ambiguous "Retry" buttons in the failure banner
- **Date:** 2026-12-14 · **Area:** HW 1
- **(1) Prompt issued:** "rollback with a `role="alert"` banner and Retry button".
- **(2) Faulty AI output:** every failed post rendered `<button>Retry</button>`; Playwright strict mode then failed with `getByRole('button', { name: 'Retry' }) resolved to 2 elements` because Discard's label "Discard “Retry me …”" also matched.
- **(3) Architectural root cause:** the generated banner was designed for a single failure; repeated controls without context are indistinguishable for screen-reader users (WCAG 2.4.6 / 2.4.9 link/button purpose).
- **(4) Verified manual fix:** `aria-label="Retry “<caption>”"` per item — `9bd4725`; rollback + Retry Playwright test — `3e1360c`.

## 13. `audit_wcag_route` assumed the bundled Chromium is installed
- **Date:** 2026-12-14 · **Area:** HW 2
- **(1) Prompt issued:** "`audit_wcag_route` tool: launches headless Playwright, navigates to a URL, takes the accessibility tree".
- **(2) Faulty AI output:** `chromium.launch({ headless: true })` only. On a machine without `npx playwright install` every call returned `browserType.launch: Executable doesn't exist at …\ms-playwright\chromium_headless_shell-…`, so the tool reported an error for every route.
- **(3) Architectural root cause:** the generated code mirrored the CI setup (where browsers are installed) and never considered the developer machine the MCP server actually runs on.
- **(4) Verified manual fix:** `defaultLaunch` falls back to the installed `chrome` / `msedge` channels — `b768af1`; the fixture test runs when any browser exists and CI sets `REQUIRE_BROWSER=1` so a missing browser fails instead of skipping — `580d003`.

## 14. Denied tool calls were recorded as successful in the transcript
- **Date:** 2026-12-14 · **Area:** HW 2
- **(1) Prompt issued:** "recorded run transcript" for the `/homework/2` page (convert `ModelMessage[]` to a flat transcript).
- **(2) Faulty AI output:** `unwrapOutput()` only knew `{ type: 'json' | 'text' | 'error-*', value }`; a denied call's result is `{ type: 'execution-denied', reason }` (no `value`), so it was rendered with an "ok" badge.
- **(3) Architectural root cause:** the AI SDK 7 output union was inferred from the common cases; the approval-specific variant only appears after a human says no, which the first happy-path recording did not exercise.
- **(4) Verified manual fix:** `execution-denied` is mapped to `isError: true` — `33141bc`; `healRun.test.ts` asserts the denied result, and the page test/e2e count one "denied" entry.

## 15. Test looked for the approved tool result in `result.steps`
- **Date:** 2026-12-14 · **Area:** HW 2
- **(1) Prompt issued:** "mock model: approval required, denied patch is not written".
- **(2) Faulty AI output:** `second.steps.flatMap((s) => s.toolResults).find(...)` → `undefined`, although the file had been patched.
- **(3) Architectural root cause:** in AI SDK 7 an approved call executes *before* the next model step, so its result is only in `responseMessages` as a `tool` message; the generated assertion assumed every tool result belongs to a step.
- **(4) Verified manual fix:** the test reads `responseMessages` (`tool-result` for `propose_a11y_patch`) — `6320137`.

## 16. Lazy routes shifted the whole page sideways (CLS 0.87)
- **Date:** 2026-12-14 · **Area:** HW 3 (affects every long route)
- **(1) Prompt issued:** "add a Lighthouse CI step (`@lhci/cli`, a11y ≥ 0.95)".
- **(2) Faulty AI output:** the first LHCI run passed accessibility (1.00) but reported performance 0.76 on `/homework/2` and `/homework/3`: CLS 0.80 / 0.87, all from `<div class="frame">`. The generated layout centred the frame with `margin: 0 auto` and lazily loaded long pages; when the content outgrew the viewport the scrollbar appeared and the whole frame moved.
- **(3) Architectural root cause:** Playwright's headless Chromium hides scrollbars (`--hide-scrollbars`), so every existing e2e test ran in a layout where the shift cannot happen; only Lighthouse (and real users) saw it.
- **(4) Verified manual fix:** `tests/e2e/cls.spec.ts` re-enables scrollbars and measures CLS with `PerformanceObserver` (failed with 0.798 / 0.872), then `html { scrollbar-gutter: stable; }` — `65451c7`; LHCI now reports performance 0.99 on those routes.

## 17. `web-vitals` resolved to an old major
- **Date:** 2026-12-14 · **Area:** HW 3
- **(1) Prompt issued:** "Core Web Vitals (LCP, INP, CLS) via `web-vitals`".
- **(2) Faulty AI output:** `npm install web-vitals -w @lab6/web` recorded `"web-vitals": "^4.2.4"` (a hoisted copy already in the tree) while the current major is 6.
- **(3) Architectural root cause:** in a workspace, npm reused an existing hoisted version instead of the latest; nothing failed, so the old major would have shipped silently.
- **(4) Verified manual fix:** pinned `web-vitals@^6` (6.2.3, the version `@sentry/browser-utils` also uses), verified with `npm ls web-vitals` — `e3b39ff`; `observability.test.tsx` covers the `onLCP/onINP/onCLS` wiring.

## 18. Focus was dropped because the drawer was still hidden
- **Date:** 2026-12-17 · **Area:** Mini project M1
- **(1) Prompt issued:** "`@container` sliding drawer" with keyboard support.
- **(2) Faulty AI output:** `transition: transform 0.2s, visibility 0.2s` on the drawer, plus `headingRef.current?.focus()` in the effect that runs when it opens. The component test passed, but in Chrome the heading never received focus.
- **(3) Architectural root cause:** a transitioned `visibility` is still `hidden` on the first frame, and browsers silently refuse to focus hidden elements. jsdom does no layout or transitions, so the unit test could not see it.
- **(4) Verified manual fix:** `visibility` is delayed only while closing (`visibility 0s 0.2s`) and flips at once on opening — `5689d49`; `tests/e2e/pulse.spec.ts` "evidence is a side column…" checks the focused heading in a real browser.

## 19. The tracker made phone pages wider than the screen
- **Date:** 2026-12-17 · **Area:** Mini project M2 (found in HW 3 code)
- **(1) Prompt issued:** "Man Dan FC tracker embedded" in `/pulse/tracker`, with no horizontal overflow at 360px.
- **(2) Faulty AI output:** `display: grid` with an implicit `auto` column around a table in `overflow-x: auto`, and `.visually-hidden` (`position: absolute`) text inside the table. The page scrolled sideways although the table had its own scroll box.
- **(3) Architectural root cause:** two separate traps. An `auto` grid track grows to the min-content width of its child, so the scroll box never became narrow; and an absolutely positioned element is clipped by a scroll container only if that container is its containing block.
- **(4) Verified manual fix:** `grid-template-columns: minmax(0, 1fr)` and `position: relative` on the table wrapper — `105f4bd`; `tests/e2e/pulse.spec.ts` measures `scrollWidth` at 360px on every Pulse route.

## 20. `navigator.modelContext.requestUserInteraction` is not a stable API
- **Date:** 2026-12-17 · **Area:** Mini project M3
- **(1) Prompt issued:** "WebMCP tools registered in the browser (`navigator.modelContext` when available …), `requestUserInteraction` consent dialog".
- **(2) Faulty AI output:** the first plan was to call `navigator.modelContext.registerTool(...)` and rely on `client.requestUserInteraction()` for consent. In a real Chrome with the flag on, `navigator.modelContext` is `undefined`: the object is at `document.modelContext`. The newest draft moved again, to `window.toolManager`, and has no `requestUserInteraction` at all.
- **(3) Architectural root cause:** the contract describes one draft of a specification that changes every few months. Code written from memory would have registered nothing, silently, because feature detection simply fails.
- **(4) Verified manual fix:** one adapter for the three shapes (`webMcpHost.ts`) and a consent dialog owned by the page, shown *through* `requestUserInteraction` when the browser offers it — `cc7d65d`, `cc79596`; `pulse-agent-native.spec.ts` runs the tools through Chrome's own implementation — `10c4a58`.

## 21. Consent returned a boolean, so "cancelled" looked like "no"
- **Date:** 2026-12-17 · **Area:** Mini project M3
- **(1) Prompt issued:** "a declined signature must not be asked again".
- **(2) Faulty AI output:** `askConsent(): Promise<boolean>`, and `declined.add(id)` on every `false`. A call refused because another question was already open marked the petition as declined, although the person had never seen that question.
- **(3) Architectural root cause:** three outcomes were squeezed into two values. The generated code also trusted any `true` coming back from the browser's `requestUserInteraction`, which a host could return without showing anything.
- **(4) Verified manual fix:** the answer is `'approved' | 'declined' | 'not-asked'` and only the exact value `'approved'` signs — `cc79596`; `pulseTools.test.ts` covers the forged `true` and the unanswered question.

## 22. Presigned uploads were signed for an empty file
- **Date:** 2026-12-18 · **Area:** Mini project M4 (also affects Ex 1.1, 1.2 and HW 1)
- **(1) Prompt issued:** "presigned PUT with the `@aws-sdk/s3-request-presigner`".
- **(2) Faulty AI output:** `new S3Client({ region, endpoint, credentials })`. The signed URL contained `x-amz-checksum-crc32=AAAAAA%3D%3D`, the CRC32 of zero bytes. S3-compatible storage compares it with the uploaded file and refuses the upload.
- **(3) Architectural root cause:** recent SDK versions add a checksum to every `PutObject` by default, computed from the body, and a presigned command has no body yet. The model knows the older behaviour. All tests used the bucket emulator, which ignores unknown query parameters, so they could not see it.
- **(4) Verified manual fix:** `requestChecksumCalculation: 'WHEN_REQUIRED'` — `29e6dc3`; `s3Driver.test.ts` failed first and now checks that no checksum is signed. Not yet tried against a real R2 bucket.

## 23. The strict CSP was broken by a library that checks for `eval`
- **Date:** 2026-12-18 · **Area:** Mini project M4
- **(1) Prompt issued:** "security headers (Bonus A4)", strict CSP without `unsafe-eval`.
- **(2) Faulty AI output:** a correct policy, and a `script-src eval` violation on every page. Nothing looked broken, because the attempt is wrapped in `try/catch`.
- **(3) Architectural root cause:** Zod 4 tests `new Function("")` to decide whether it can compile parsers. `env.ts` parses while modules load, so the setting that turns this off has to run before any other import.
- **(4) Verified manual fix:** `z.config({ jitless: true })` in a module that is the first import of `main.tsx` — `f0c92da`; `tests/preview/security.spec.ts` (`b65fd9d`) visits ten pages of the production build and fails on any violation. Without the fix it reports every page.

## 24. A layout shift that only some runs could see
- **Date:** 2026-12-18 · **Area:** Mini project M4 (code from M1)
- **(1) Prompt issued:** "summarise the Man Dan FC streak on the home page", with CLS under 0.1.
- **(2) Faulty AI output:** a one-line "Loading dossiers…" above another section. The test passed in several runs, then failed once with 0.283. The first attempt at a stable test delayed the API by 600 ms, and passed on the broken code too.
- **(3) Architectural root cause:** the list always pushed the next section away (0.074, under the limit). Only when the web font happened to swap in the same frame did the browser count both as one large shift. The delay separated the two events and so hid the worst case instead of showing it.
- **(4) Verified manual fix:** the loading state is as tall as three cards, and Pulse pages must stay under 0.05 — `079b34b`. The stricter test fails on the old code every time.

## 25. `aria-label` that differed from the visible text
- **Date:** 2026-12-18 · **Area:** Mini project M4 (also the lab shell)
- **(1) Prompt issued:** "Lighthouse a11y ≥ 95" for every page.
- **(2) Faulty AI output:** `<Link aria-label="S3T Pulse home">` around a logo that shows "S3T Lab6 Pulse". The first fix only corrected the label, and failed again: two adjacent `<span>`s read as "Lab6Pulse".
- **(3) Architectural root cause:** people who control the browser by voice say what they see (WCAG 2.5.3, Label in Name). The model adds `aria-label` by reflex, even where the visible text is already a good name. Lighthouse gives this audit no weight, so the score stayed at 1.00.
- **(4) Verified manual fix:** no `aria-label`, and a real space between the parts — `7321926`, `7d865b3`; `lighthouserc.json` treats `label-content-name-mismatch` as an error on all nine pages.

## 26. A post could point at any address on the internet
- **Date:** 2026-12-24 · **Area:** Bonus A4 (code from Ex 1.1 and 1.2)
- **(1) Prompt issued:** "after upload, `POST /api/v2/posts` with `{ mediaUrl, caption }` only".
- **(2) Faulty AI output:** `mediaUrl` was checked to be a URL and then stored. The refusal tests, written first, all got 201: other hosts, another user's folder, `..`, query strings.
- **(3) Architectural root cause:** a valid format was taken for a trusted value. The server hands out the address itself, but nothing compared the two when it came back from the browser.
- **(4) Verified manual fix:** the address is rebuilt from the file name and the signed-in user and compared as a whole, for R2, Cloudinary and the dev bucket — `7fd1e64`; `postsMediaUrl.test.ts`.

## 27. An empty line in `.env` crashed the API and blanked the web app
- **Date:** 2026-12-24 · **Area:** Bonus A4 (config code from earlier exercises)
- **(1) Prompt issued:** "Every new service must be optional. If its variables are missing, the API must still start".
- **(2) Faulty AI output:** optional variables written as `z.url().optional()`. `R2_ENDPOINT=` fails that check, so the API stopped at start. `VITE_FIREBASE_API_KEY=` made `env.ts` throw while loading, and the page stayed blank.
- **(3) Architectural root cause:** in Zod "optional" means `undefined`, but a copied `.env.example` gives an empty string. The tests only covered variables that were absent.
- **(4) Verified manual fix:** blank values are dropped before validation — `b70b19f`; the tests set every key of both templates to an empty and to a blank value, and failed with a `ZodError` before.

## 28. Tests could pick up the real keys from `.env.local`
- **Date:** 2026-12-24 · **Area:** Bonus A4 (test setup from earlier exercises)
- **(1) Prompt issued:** "Tests must never write to my real MongoDB, Cloudinary, Pusher or Firebase."
- **(2) Faulty AI output:** Vitest, the Playwright dev server and the preview build used the default Vite settings, which read `.env.local` in every mode. With real keys in it, the "demo" tests would have used Firebase and Pusher.
- **(3) Architectural root cause:** the setup was written while no `.env.local` existed, so demo mode was an accident of the machine and not a rule. CI has no such file and could not show it.
- **(4) Verified manual fix:** the modes `test` and `demo` set `envDir: false` — `3a5c802`; `demoEnv.test.ts` builds the config against a folder with fake keys.

## 29. `Vary: Origin` was sent only to allowed origins
- **Date:** 2026-12-24 · **Area:** Bonus A4 (code from Ex 1.2)
- **(1) Prompt issued:** "CORS allowlist + security headers middleware".
- **(2) Faulty AI output:** `res.setHeader('Vary', 'Origin')` inside `if (origins.includes(origin))`.
- **(3) Architectural root cause:** the header was treated as part of the permission. It is an instruction to caches, and matters most for the answer *without* CORS headers: a cache could store that one and give it to the web app.
- **(4) Verified manual fix:** the header is on every response — `92c3d48`; that case in `cors.test.ts` failed first.

## 30. The plan credited `nosniff` with protecting files on other servers
- **Date:** 2026-12-24 · **Area:** Bonus A4
- **(1) Prompt issued:** "magic-byte sniffing on every buffer upload", with a plan before the code.
- **(2) Faulty AI output:** the plan said a mislabelled file on R2 or Cloudinary is harmless because of `X-Content-Type-Options: nosniff`.
- **(3) Architectural root cause:** a header protects only the responses that carry it. This repo sends it from the API and the web app, and those files come from neither.
- **(4) Verified manual fix:** corrected before any code relied on it; `docs/ARCHITECTURE.md` lists what each storage driver really enforces, and the gaps — `8bc6143`. Documentation only, so no test.

## 31. A commit was made although its test run had failed
- **Date:** 2026-12-24 · **Area:** Bonus A4 (the agent's own way of working)
- **(1) Prompt issued:** "typecheck, lint and the affected tests passing before each commit".
- **(2) Faulty AI output:** a command of the form `vitest run | grep … && git commit`. 65 web tests failed and `4705b24` was committed anyway.
- **(3) Architectural root cause:** a pipe returns the exit code of its last command, so `grep` reported success. The failures themselves did not come back: the same commit passed all 366 web tests when run from the full project path. The cause was found during Bonus A1 (2026-12-25): the shell was in `c:\…` with a small drive letter. Vitest then loads itself twice, once as `c:` and once as `C:`, and most suites fail with "Cannot read properties of undefined (reading 'config')". The same commit passes from `C:\…`.
- **(4) Verified manual fix:** no code change was needed. Checks now write to a log file, and only their own exit code allows a commit. The complete suite was run again on later commits of the branch and passed.

## 32. The first feed page could remove a post that had just arrived
- **Date:** 2026-12-25 · **Area:** Bonus A1 (code from HW 1)
- **(1) Prompt issued:** "Only flush items of the signed-in user, one at a time, on the online event and on page load."
- **(2) Faulty AI output:** the reducer from Homework 1 answered `loaded` with `posts: appendUnique([], action.page.items)`, so everything already on screen was thrown away.
- **(3) Architectural root cause:** the code assumed that nothing can happen before the first page is there. A Pusher event, and now a post sent on page load, can arrive while that page is still being read, and the page does not contain it yet.
- **(4) Verified manual fix:** posts that arrived earlier stay on top — `4f9a66e`; the new case in `feedReducer.test.ts` failed first.

## 33. The feed was wider than a phone screen
- **Date:** 2026-12-25 · **Area:** Bonus A1 (styles from HW 1)
- **(1) Prompt issued:** "Look at screenshots of the pages you changed in both themes and fix what is hard to read."
- **(2) Faulty AI output:** `grid-template-columns: 1fr` around the feed, and a hashtag without a break point as page title. At 360 px the page was 475 px wide (`/bonus/1`) and 459 px (`/homework/1`).
- **(3) Architectural root cause:** `1fr` means `minmax(auto, 1fr)`: the column never gets narrower than its content, here a file input. The 360 px check from Bonus A4 measured only the size of the buttons, and only while signed out.
- **(4) Verified manual fix:** `minmax(0, 1fr)` and `overflow-wrap` — `f780fe0`; `bonus1.spec.ts` measures the page width signed in, and failed on both pages before.

## 34. Short words broke in the middle inside the tables
- **Date:** 2026-12-25 · **Area:** Bonus A2
- **(1) Prompt issued:** "Look at screenshots of the pages you changed in both themes and fix what is hard to read."
- **(2) Faulty AI output:** `overflow-wrap: anywhere` on every cell (`fb9981e`), so the log showed "Hidd / en" and the phone view "Sto / re".
- **(3) Architectural root cause:** `anywhere` also lowers the minimum width of a column to one letter, unlike `break-word`, and the table layout used that. It was meant for long ids. Axe and the 360 px width check passed, because neither looks at line breaks.
- **(4) Verified manual fix:** only ids and free text may break — `77df41e`; `bonus2.spec.ts` checks that "Hidden" stays on one line.

## 35. "Typecheck passes", but the new package was never checked
- **Date:** 2026-12-25 · **Area:** Bonus A3 (the agent's own way of working)
- **(1) Prompt issued:** "typecheck, lint and the affected tests passing before each commit".
- **(2) Faulty AI output:** `c80d1b3` was committed and pushed with three type errors in `collectCli.ts` and `traceVitals.ts`, and the agent reported typecheck as passed. CI found them.
- **(3) Architectural root cause:** the agent's own check script had a fixed list of four workspaces, and `packages/mcp-pr-reviewer` was the fifth. Vitest does not check types, so the tests passed. The errors: a second Playwright (1.66.1 next to 1.66.0) with incompatible types, and `findLast`, which is newer than the ES2022 target.
- **(4) Verified manual fix:** no own Playwright dependency any more, and `filter().at(-1)` — `f640212`. The script now reads the list of workspaces from the disk, and `npm run typecheck` passes in a fresh clone.

## 36. Two role grants at the same time: one failed
- **Date:** 2026-12-25 · **Area:** Bonus A2
- **(1) Prompt issued:** "`users`, `roles`, `user_roles` (FKs, indexes)" and a seed that is safe to repeat.
- **(2) Faulty AI output:** `upsert({ where, create, update: {} })` for the user, the role and the link between them (`1902ccf`). Two grants for one person at once: `Unique constraint failed` in 285 of 300 tries.
- **(3) Architectural root cause:** the agent took `upsert` for an atomic statement. With an empty `update`, Prisma reads first and inserts afterwards, so both transactions find nothing. The test tried a single pair, which mostly ran one after the other while the connections opened, and passed until CI had bad luck in the next pull request.
- **(4) Verified manual fix:** `createMany` with `skipDuplicates` (`ON CONFLICT DO NOTHING`) — `472e3bd`; the new test repeats the race 20 times and failed before.

## 37. The recoil overlay stayed at 0.00 s after a seek
- **Date:** 2026-12-25 · **Area:** Pulse M2
- **(1) Prompt issued:** a HUD in step with the video, paused seeks included.
- **(2) Faulty AI output:** `RecoilHud` limited its numbers to ten updates a second by ignoring every frame that came sooner than 100 ms after the last one.
- **(3) Architectural root cause:** a limit without a last call is only safe while more frames follow. After a seek on a paused video none does. When the first frame and the sought one came close together, the dot moved but the text kept `0.00 s`. The browser test failed twice in a row on CI for pull request 6 and passed on other runs, so it looked like a slow machine.
- **(4) Verified manual fix:** an early frame is written when the 100 ms are over — `cb56ac1`; the new component test shows two frames in a row and failed before.

---

## Template (copy for new entries)

## N. Title
- **Date:** YYYY-MM-DD · **Area:** HW x / Ex x.y
- **(1) Prompt issued:** exact prompt or context given to the agent
- **(2) Faulty AI output:** exact snippet / error message
- **(3) Architectural root cause:** why the LLM failed
- **(4) Verified manual fix:** commit hash + test that proves it
