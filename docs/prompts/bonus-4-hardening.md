# Bonus A4: Security, magic-byte sniffing & INP hardening

**Route:** `/bonus/4` · **Commit scope:** `bonus4` · **Minimum:** 10 commits

## Contract (slide 39)
- Backend: magic-byte sniffing on every buffer upload (ignore client `mimetype`), strict CSP, HSTS preload, `X-Content-Type-Options: nosniff`, granular CORS allowlist.
- Frontend: token-streaming text batched with `requestAnimationFrame` / `startTransition` (no per-token setState), 44×44 px targets, contrast ≥ 4.5:1 incl. dark theme, visible focus rings, no keyboard traps.

## Steps (one commit each)
1. `chore(bonus4)`: route + shell.
2. `feat(bonus4)`: extend `magicBytes.ts` (GIF, AVIF) + reject polyglot files (valid header but executable payload markers).
3. `test(bonus4)`: sniffing tests with crafted buffers.
4. `feat(bonus4)`: CSP with nonces/hashes for the web app (Vite plugin or meta for dev, header for prod) + HSTS preload + nosniff + Referrer-Policy + Permissions-Policy.
5. `test(bonus4)`: header tests via supertest.
6. `feat(bonus4)`: `useBatchedStream()` hook buffering tokens and flushing once per animation frame inside `startTransition`.
7. `test(bonus4)`: hook test: 1,000 tokens → ≤ frames count renders.
8. `feat(bonus4)`: demo panel comparing naive vs batched streaming with an INP readout (`web-vitals` `onINP`).
9. `feat(bonus4)`: dark theme tokens with contrast checked; `prefers-color-scheme` + toggle.
10. `test(bonus4)`: unit test computing contrast ratios for all token pairs ≥ 4.5.
11. `style(bonus4)`: enforce 44px min targets and `:focus-visible` rings globally.
12. `test(bonus4)`: Playwright keyboard-only walkthrough (Tab cycles, Esc closes dialogs, no trap) + target-size check + axe.
