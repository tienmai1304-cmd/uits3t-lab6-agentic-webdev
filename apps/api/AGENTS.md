# AGENTS.md — apps/api (overrides root for this package)

- Entry: `src/server.ts` (wiring, env) → `src/app.ts` (`createApp(deps)`, no listen; tests use supertest).
- Tests: `npx vitest run apps/api` — use `src/test/testApp.ts` (demo verifier + dev bucket + memory repo).
- Every mutating route is behind `requireAuth(verify)` and returns 401 without a valid Bearer token.
- Request bodies are parsed with Zod; let `ZodError` propagate (→ 400). Do not catch it in routes.
- Upload bytes never pass through the API except `/api/v2/avatar` (Multer memory storage, 5MB, magic-byte sniff, hidden-content scan). Direct uploads get neither check: see "Uploads" in `docs/ARCHITECTURE.md`.
- Presigned URLs: `expiresIn` ≤ 120 s, `ContentType` + `ContentLength` signed, key built server-side by `buildObjectKey`.
- Cloudinary signatures live 3600 s (fixed by Cloudinary) and cannot bind the size: always sign `public_id`, `allowed_formats` and `overwrite=false` in `cloudinaryDriver.ts`.
- Every route that signs an upload goes through the shared `signLimit` from `app.ts`.
- PostgreSQL: change `prisma/schema.prisma`, add a migration (never edit an applied one), run `npm run db:generate -w @lab6/api` and commit `src/generated`. No raw SQL built from strings.
- `moderation_audit_log` is append-only: write the entry before the change it describes.
- Public answers go through `toDTO` in `posts/repository.ts`; `hidden` is for moderators only.
- Secrets only from `process.env` via `src/config.ts`. Never log tokens or signed URLs.
- Do not reintroduce `useNewUrlParser` / `useUnifiedTopology` or callback-style Mongoose APIs.
