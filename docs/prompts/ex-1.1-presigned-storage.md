# Exercise 1.1: Replace legacy GridFS with presigned storage

**Route:** `/exercises/1-1` · **Commit scope:** `ex1.1` · **Minimum:** 10 commits

## Context
`gridfs-stream` is dead on MongoDB driver v6; storing binaries in 255KB BSON chunks bloats the DB and cannot be cached by CDNs. Target architecture: (1) client asks Express 5 for a short-lived signed URL with MIME + size, (2) client PUTs the binary straight to R2/S3/Cloudinary, (3) client POSTs only `{ mediaUrl, caption }` JSON to the API.

## Steps (one commit each)
1. `chore(ex1.1)`: route + registry entry + page shell.
2. `feat(ex1.1)`: ESLint `no-restricted-imports` banning `gridfs-stream`, `multer-gridfs-storage`.
3. `feat(ex1.1)`: shared Zod `SignRequestSchema` (`contentType` in jpeg/png/webp, `size` ≤ 5MB) and `SignResponseSchema` (`uploadUrl`, `publicUrl`, `headers`, `expiresAt`).
4. `test(ex1.1)`: schema tests (allowed MIME, 5MB boundary, 5MB+1 rejected, svg rejected).
5. `feat(ex1.1)`: `mediaApi.sign()` client that calls `POST /api/v2/media/sign` with the bearer token and Zod-parses the response.
6. `feat(ex1.1)`: `uploadWithProgress()` using `XMLHttpRequest` PUT with `upload.onprogress`, abort support, and only the signed headers.
7. `test(ex1.1)`: unit test for `uploadWithProgress` with a fake XHR (progress events, error, abort).
8. `feat(ex1.1)`: `MediaUpload` component: file picker with client-side pre-validation, animated accessible progress bar (`role="progressbar"`, `aria-valuenow`), preview.
9. `feat(ex1.1)`: after upload, `POST /api/v2/posts` with `{ mediaUrl, caption }` only.
10. `feat(ex1.1)`: page section with a 3-step flow diagram (sign → direct PUT → metadata) and a "why GridFS fails" comparison.
11. `test(ex1.1)`: Playwright: upload a small PNG end-to-end against the dev bucket, see progress reach 100% and the post appear.
12. `docs(ex1.1)`: audit entry if the AI suggested GridFS or routed the file through Express RAM.

## Done when
No GridFS dependency anywhere (`npm ls gridfs-stream` empty), checks green, ≥ 10 `(ex1.1)` commits.
