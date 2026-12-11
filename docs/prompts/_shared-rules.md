## Rules for every step (paste with each prompt)

- Read `AGENTS.md` (and the closest scoped `AGENTS.md`) before editing. Obey its forbidden-pattern list.
- Work in **small steps. One step = one atomic commit.** Never batch several steps into one commit, never write the whole feature in one go.
- After each step: run the relevant checks (`npm run typecheck`, `npm run lint`, the affected Vitest files), then commit with a Conventional Commit message scoped to the task, e.g. `feat(hw1): …`, `test(hw1): …`, `fix(hw1): …`.
- Bug fixes: write the failing test first, then the fix.
- When you are unsure about a library API or version, check the installed package's types/docs instead of guessing.
- If you produced something wrong (deprecated API, hallucinated option, failing build), add an entry to `AI_FAILURE_AUDIT.md` (prompt → faulty output → root cause → fix commit).
- Stop after every 3 steps, print `git log --oneline -n 3` and a 2-line status, and wait for me to say "continue".
- UI follows the existing design system (`apps/web/src/styles/tokens.css`, `ui.css`): white card frame, black + lime `#b9ff66`, Space Grotesk + Space Mono, highlighted `.tag` headings, black/white alternating cards with 5px bottom shadow.
