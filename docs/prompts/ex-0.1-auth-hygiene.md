# Exercise 0.1: React 19 createRoot, TS strict & auth hygiene

**Route:** `/exercises/0-1` · **Commit scope:** `ex0.1` · **Minimum:** 10 commits

## Context
Legacy Lab 6 code (p.5, p.18, p.56) mounts with `ReactDOM.render`, re-subscribes Firebase `onAuthStateChanged` on every keystroke via `useEffect([user, username])`, uses `<center>` and unlabeled `<Input>`, and imports namespaced Firebase v8 with hardcoded config.

## Target contract
- `createRoot` from `react-dom/client`; zero `ReactDOM.render`/`hydrate`.
- Strict TS interfaces + Zod v4 schemas for `Credentials` and `Registration` payloads.
- Native accessible `<dialog>` with `<label htmlFor={id}>` using `useId()`.
- Native form `onSubmit` (no button-level onClick submit).
- Firebase modular SDK (tree-shakeable), config only from `import.meta.env.VITE_*`, `.env.example` committed, `.env` gitignored. A demo auth adapter is allowed when env is missing.

## Steps (one commit each, do not merge steps)
1. `chore(ex0.1)`: scaffold the route `/exercises/0-1` inside the shared app (lazy route + registry entry + empty `ExerciseShell`).
2. `feat(ex0.1)`: confirm `main.tsx` uses `createRoot(document.getElementById('root')!)` inside `StrictMode`; add an ESLint `no-restricted-imports` rule banning `render`/`hydrate` from `react-dom`.
3. `feat(ex0.1)`: add `features/auth/schemas.ts` with Zod `CredentialsSchema` and `RegistrationSchema` (password match refinement) and inferred types.
4. `test(ex0.1)`: Vitest unit tests for both schemas (valid, invalid email, short password, mismatch).
5. `feat(ex0.1)`: add `lib/env.ts` that parses `import.meta.env` with Zod and exposes `firebaseConfig | null`; add `apps/web/.env.example`.
6. `feat(ex0.1)`: `lib/firebase.ts` using `initializeApp`/`getAuth` modular imports only; `authClient` interface + Firebase implementation + demo implementation; `getAuthClient()` picks one.
7. `feat(ex0.1)`: `useAuth` hook subscribing to `onAuthStateChanged` **once** (`[]` deps), returning `{ user, status }` and unsubscribing on unmount.
8. `test(ex0.1)`: test that typing in the form does NOT trigger extra subscriptions (spy on subscribe count).
9. `feat(ex0.1)`: native `<Dialog>` component (`showModal`, Esc closes, focus returns to opener, `aria-labelledby`).
10. `feat(ex0.1)`: `AuthForm` with `useId` labels, `onSubmit`, field-level errors from Zod `flatten()`, `aria-invalid` + `aria-describedby`.
11. `feat(ex0.1)`: exercise page with a "legacy vs fixed" comparison block (`LegacyCompare`) listing each removed anti-pattern.
12. `test(ex0.1)`: Playwright e2e: open dialog, submit invalid → errors announced, submit valid → signed-in state; axe WCAG 2.2 AA has 0 violations.
13. `docs(ex0.1)`: add entries to `AI_FAILURE_AUDIT.md` for any wrong output you produced (e.g. suggested `ReactDOM.render` or Firebase v8 syntax).

## Done when
`npm run typecheck && npm run lint && npm test` pass, `grep -r "ReactDOM.render\|firebase/compat\|<center" apps/web/src` returns nothing, and `git log --oneline | grep -c "(ex0.1)"` ≥ 10.
