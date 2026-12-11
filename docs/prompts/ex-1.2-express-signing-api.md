# Exercise 1.2: Express 5 signing API & Multer 2.x security (+ Sprint 2)

**Route:** `/exercises/1-2` · **API:** `apps/api` · **Commit scope:** `ex1.2` · **Minimum:** 10 commits

## Target contract
- Express 5 native async errors (no manual try/catch boilerplate); central error middleware mapping ZodError → 400, MulterError → 400, unknown → 500 with no stack leak.
- Mongoose ≥ 8 (prefer latest 9.x if 8.x has advisories), no `useNewUrlParser`/`useUnifiedTopology`, no callbacks. `Post` schema: `authorUid`, `mediaUrl`, `caption`, `timestamps: true`, index `{ createdAt: -1 }`.
- `POST /api/v2/media/sign`: Firebase bearer middleware → 401 without token; Zod body → 400 for bad MIME / > 5MB; presigned PUT bound to `ContentType` and `ContentLength`, `expiresIn` ≤ 300s.
- `POST /api/v2/avatar`: multer ≥ 2.0.2 memoryStorage, `limits.fileSize` 5MB, magic-byte check (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WEBP `RIFF....WEBP`), ignore client `mimetype`.
- Storage secrets only in API env; zero secrets in the web bundle.

## Steps (one commit each)
1. `build(ex1.2)`: create `apps/api` workspace (express 5, zod, mongoose, multer, @aws-sdk/client-s3 + s3-request-presigner, firebase-admin, tsx, supertest).
2. `feat(ex1.2)`: `config.ts` Zod-validated env + `apps/api/.env.example`.
3. `feat(ex1.2)`: `createApp(deps)` factory + `HttpError` + error middleware.
4. `feat(ex1.2)`: `requireAuth` bearer middleware with a verifier interface (firebase-admin in prod, demo verifier only when `ALLOW_DEMO_AUTH=true`).
5. `test(ex1.2)`: supertest: no token → 401, malformed → 401, valid → passes.
6. `feat(ex1.2)`: storage driver interface; S3/R2 driver with `getSignedUrl(…, { expiresIn: 300 })`; local dev bucket emulator with HMAC-signed URLs for offline dev.
7. `feat(ex1.2)`: `POST /api/v2/media/sign` route with Zod validation.
8. `test(ex1.2)`: sign route tests: 401, 400 (pdf, 6MB), 200 with `expiresAt` ≤ now+300s.
9. `feat(ex1.2)`: Mongoose `Post` model + repository interface (Mongo and in-memory), `GET/POST /api/v2/posts`.
10. `test(ex1.2)`: posts route tests and a test that the schema has the `createdAt` index and `timestamps`.
11. `feat(ex1.2)`: `magicBytes.ts` sniffer + `POST /api/v2/avatar` with multer memoryStorage and 5MB limit.
12. `test(ex1.2)`: avatar tests: real PNG ok, `.png` that is actually an EXE → 400, 6MB → 400.
13. `feat(ex1.2)`: CORS allowlist + security headers middleware.
14. `feat(ex1.2)`: `/exercises/1-2` page with a live "API probe" panel (runs the 401/400/200 checks from the browser and shows PASS/FAIL).
15. `test(ex1.2)`: Playwright: probes all PASS; build the web app and grep `dist/` for `SECRET` → none.

## Done when
`npm audit --omit=dev` shows 0 high/critical, all checks green, ≥ 10 `(ex1.2)` commits.
