# Homework 3: Man Dan FC streak tracker, CI/CD & observability (20%)

**Route:** `/homework/3` · **Commit scope:** `hw3` · **Minimum:** 10 commits

## Acceptance contract (slide + Part 2 slide 32)
- Real-time consecutive losing-streak counter, 2nd-from-bottom standings delta, post-match fan reaction stories.
- GitHub Actions on every PR: `tsc --noEmit`, ESLint, Vitest **streak edge-case regression tests**, headless Playwright.
- `@sentry/react` with `browserTracingIntegration()`, Core Web Vitals (LCP, INP, CLS) via `web-vitals` → `Sentry.setMeasurement`; DSN from `VITE_SENTRY_DSN`, disabled when missing.
- Live URL, Lighthouse accessibility ≥ 95, architecture README, `.env.example`, `AI_FAILURE_AUDIT.md`.

## Steps (one commit each)
1. `chore(hw3)`: `/homework/3` route + shell.
2. `feat(hw3)`: Zod schemas `Match`, `StandingRow`, `FanReaction`; seed data (fictional club data only).
3. `feat(hw3)`: pure `computeStreak(matches)` (current losing streak, longest, ignores postponed, handles draws).
4. `test(hw3)`: edge cases: empty, all wins, draw breaks streak, unsorted input, postponed match, ties on date.
5. `feat(hw3)`: pure `relegationDelta(table, club)` (position, points gap to safety, delta since last matchday).
6. `test(hw3)`: table edge cases (goal difference tiebreak, club missing).
7. `feat(hw3)`: tracker UI: big streak counter with `aria-live="polite"`, standings table with `<caption>` and `scope` headers, delta arrows with text alternatives.
8. `feat(hw3)`: realtime matchday updates via the existing realtime adapter (demo bus simulates a new result).
9. `feat(hw3)`: fan reaction stories reusing `StoriesStrip`.
10. `feat(hw3)`: `lib/observability.ts`: Sentry init + `ErrorBoundary` + web-vitals reporting; no-op without DSN.
11. `test(hw3)`: test that observability is a no-op without DSN and calls `setMeasurement` with a DSN (mocked).
12. `ci(hw3)`: make Playwright + Vitest required on `pull_request`; add Lighthouse CI step (`@lhci/cli`, a11y ≥ 0.95 assertion).
13. `test(hw3)`: Playwright: simulate a loss → counter increments, table updates; axe 0 violations.
14. `docs(hw3)`: architecture README with diagram, deploy notes, audit entries.

## Manual steps to ask me for
Sentry project DSN; choosing and connecting a host for the live URL (e.g. Vercel/Netlify for web, Render/Fly for API); enabling branch protection on GitHub.
