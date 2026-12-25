# Deploying S3T Pulse (staging)

Web on Netlify, API on Render. Other hosts work too; these two have config files in the repo (`netlify.toml`, `render.yaml`).
Every service below is optional on its own. Without it, that part runs in demo mode.

**Never commit the values.** Enter them in the host's dashboard. For local use, copy the two `.env.example` files (the copies are git-ignored).

## 1. Create the services

| Service | Create | You get |
| --- | --- | --- |
| Firebase | Project → Authentication → enable *Email/Password*. Add a web app. Service accounts → generate a private key (JSON). Authentication → Settings → add the Netlify domain. | 4 public web values, project id, one secret JSON file |
| MongoDB Atlas | Free cluster (already a replica set, which the petition needs). A database user with `readWrite` on one database. Network access for the API host. | `MONGODB_URI`, with the database name in it |
| Cloudflare R2 | Bucket with a custom domain or the `r2.dev` address. API token: *Object Read & Write*, this bucket only. CORS rule below. | Bucket, endpoint, key id, secret, public address |
| Cloudinary (instead of R2) | Free account, no card. Nothing to configure for CORS. | Cloud name, API key, API secret |
| Pusher | Channels app | App id, key, secret, cluster |
| PostgreSQL (Neon or Supabase, free) | One project. Copy the *direct* connection string (not the pooled one), it is used for the migrations too. | `DATABASE_URL`, for roles and the moderation log |
| Redis (Upstash, free) | One database. Copy the `rediss://` address. | `REDIS_URL`, for the shared upload limit |
| Sentry | React project | DSN |

R2 → bucket → Settings → CORS policy. Uploads go straight from the browser to the bucket, so without this rule they fail:

```json
[{
  "AllowedOrigins": ["https://YOUR-SITE.netlify.app", "http://localhost:5173"],
  "AllowedMethods": ["PUT", "GET"],
  "AllowedHeaders": ["content-type"],
  "MaxAgeSeconds": 3600
}]
```

## 2. API on Render

1. New → Blueprint → this repository. Render reads `render.yaml` and asks for each secret.
2. Environment → Secret Files → add `firebase-admin.json` with the content of the service account file.
3. `CORS_ORIGINS` is the Netlify address, without a slash at the end.
4. `PULSE_MODERATOR_UIDS`: Firebase uids (comma-separated) that may mark a dossier as verified.
5. Load the demo dossiers once, from your own machine, with `MONGODB_URI` in `apps/api/.env`: `npm run seed:pulse -w @lab6/api`. Running it again adds nothing.

6. Roles and moderation log: put `DATABASE_URL` in `apps/api/.env` and run the migrations from your own machine, **before** you set it on Render. Then give somebody the role; the uid is in Firebase → Authentication, and on `/bonus/2` after signing in.

   ```bash
   npm run db:migrate -w @lab6/api
   npm run db:seed -w @lab6/api -- --grant FIREBASE_UID=moderator
   ```

   Repeat `db:migrate` when `apps/api/prisma/migrations` has something new. Without `DATABASE_URL` moderation is off, and everything else works.
7. `REDIS_URL` is optional: without it, the API counts uploads in its own memory, which is right for one instance.
8. `POSTS_CHANGE_STREAM=true` sends new and hidden posts to Pusher from a MongoDB change stream. The database user needs `readWrite` on the database, because the place in the stream is saved in `change_stream_tokens`.

Demo sign-in is off when `NODE_ENV=production`. Set `ALLOW_DEMO_AUTH=true` only on a throwaway demo: anyone can make up a demo token.
Storage: set the five R2 values, or the three `CLOUDINARY_*` values. If both sets are there, R2 is used. Without either the API falls back to the bucket emulator, which loses its files at every restart.

## 3. Web on Netlify

Import the repository. The build settings come from `netlify.toml`. Environment variables:

| Variable | Value |
| --- | --- |
| `API_ORIGIN` | Address of the API, for example `https://s3t-pulse-api.onrender.com` |
| `UPLOAD_ORIGIN` | Same as `R2_ENDPOINT`. With Cloudinary: `https://api.cloudinary.com` |
| `MEDIA_ORIGIN` | Same as `CDN_BASE_URL`. With Cloudinary: `https://res.cloudinary.com` |
| `VITE_FIREBASE_API_KEY`, `…_AUTH_DOMAIN`, `…_PROJECT_ID`, `…_APP_ID` | Firebase web app (public by design) |
| `VITE_PUSHER_KEY`, `VITE_PUSHER_CLUSTER` | Same as on the API. Never the Pusher secret |
| `VITE_SENTRY_DSN`, `VITE_SENTRY_TRACES_SAMPLE_RATE` | Sentry |

The build writes `_redirects` (`/api/*` → `API_ORIGIN`, then the single-page fallback) and `_headers` (CSP, HSTS and more). The CSP only allows the services that are set, so **redeploy after changing any of these**. A blocked request shows up in the browser console as a CSP violation.

## 4. Check the deployment

```bash
curl -s https://YOUR-SITE.netlify.app/api/health
# {"ok":true,"storage":"r2" or "cloudinary","db":"mongo","realtime":"pusher"}, plus "sql":"postgres" and "rateLimit":"redis" when those are set
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://YOUR-SITE.netlify.app/api/v2/pulse/dossiers   # 401
curl -sI https://YOUR-SITE.netlify.app/pulse | grep -i -E 'content-security|strict-transport'
curl -s https://YOUR-SITE.netlify.app/llms.txt | head -3
```

Then in the browser: create an account, sign a petition in one window and watch the count change in another, and upload a short MP4.

## 5. Protect `main`

GitHub → Settings → Branches → Add branch ruleset (or classic rule) for `main`:

1. **Require a pull request before merging**, with **1 required approval** and *Dismiss stale approvals when new commits are pushed*. GitHub does not let you approve your own pull request: with a second person in the repository, ask them. If you work alone, set the number to 0 and read the diff yourself before merging.
2. **Require status checks to pass**: *CI required checks*. It appears in the list after the workflow has run once. Do not require the jobs of *PR review*: they give advice.
3. **Block force pushes** and **restrict deletions**.
4. Settings → Actions → General → Workflow permissions: *Read repository contents*, and leave *Allow GitHub Actions to create and approve pull requests* **off**. No bot can then stand in for the human review.

CI needs no secrets. One is optional: with a repository secret `GEMINI_API_KEY` (Settings → Secrets and variables → Actions) the *PR review* comment also has a summary and notes from Gemini. Without it the comment has the results of the rules only. A variable `GEMINI_MODEL` on the same page picks another model. The comment comes from the code on `main`, so a change to the reviewer shows only on pull requests opened or updated after it is merged.

`ANTHROPIC_API_KEY` is only for running the QA agent with a real model on your own machine.

## Roll back

Netlify: Deploys → pick the previous one → *Publish deploy*. Render: Events → *Rollback*. Neither touches a database. The PostgreSQL migrations only add tables, so an older version of the API keeps working with them.
