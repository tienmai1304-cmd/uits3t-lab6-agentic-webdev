# Exercise 3.2: Job-winning web developer skills in 2026

**Route:** `/exercises/3-2` · **Commit scope:** `ex3.2` · **Minimum:** 10 commits

## Target contract
An interactive page (no backend) presenting the slide's data and turning it into a self-audit:
- Stat tiles: −19% entry-level hiring (Stanford, Aug 2026), 69.3% devs see plausible-but-wrong AI code (Stack Overflow 2026), 48% tech leads trust AI PRs only with tests.
- "Commoditized by AI" vs the 6 differentiators (strict typing + Zod, React 19/Vite, backend security, CI/CD + observability, AI verification, MCP + WCAG).
- Each differentiator links to the exercise route in this repo that proves it.
- Self-audit checklist persisted in `localStorage` (typed hook), progress meter.
- Challenge bank: interview-style prompts per skill.

## Steps (one commit each)
1. `chore(ex3.2)`: route + page shell.
2. `feat(ex3.2)`: typed data module (`career/data.ts`) with sources.
3. `feat(ex3.2)`: `StatTile` component (accessible: number + label + source).
4. `feat(ex3.2)`: commoditized vs differentiators section with links to exercise routes.
5. `feat(ex3.2)`: `useStoredState<T>` hook with Zod-validated `localStorage`.
6. `test(ex3.2)`: hook tests (corrupt storage falls back to default).
7. `feat(ex3.2)`: `SelfAudit` checklist + `<meter>`/progressbar.
8. `test(ex3.2)`: SelfAudit component test (toggle, persistence).
9. `feat(ex3.2)`: `ChallengeBank` with reveal buttons (`aria-expanded`).
10. `style(ex3.2)`: responsive 2×2 grid matching the design system.
11. `test(ex3.2)`: Playwright: check items, reload, still checked; axe 0 violations.

## Done when
Checks green, ≥ 10 `(ex3.2)` commits.
