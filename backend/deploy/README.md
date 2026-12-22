# Cloud Run deployment (backend)

This directory contains `deploy.sh`, which provisions the GCP resources and
deploys the backend to Cloud Run. Run it from `backend/`:

```bash
./deploy/deploy.sh
```

The script is idempotent where practical (existing SAs, secrets, and Scheduler
jobs are updated instead of recreated).

## Environment variables

### Secret Manager secrets

These are created/updated as Secret Manager secrets by `deploy.sh` (read from
environment variables or prompted interactively; values are never echoed or
written to disk) and mounted into Cloud Run with `--set-secrets`.

| Variable | Source / notes |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string (host includes `-pooler`). Runtime app uses this. |
| `JWT_SECRET` | At least 32 random characters (`openssl rand -base64 48`). |
| `REDIS_URL` | Managed Redis URL, e.g. Upstash `rediss://default:...@host:port`. Used by cache and shared rate limiting. |
| `FIREBASE_PRIVATE_KEY` | Firebase service-account private key, literal `\n` escapes preserved. |
| `RAZORPAY_KEY_SECRET` | Razorpay API key secret. |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook signing secret. |
| `SMTP_PASS` | SMTP password/app-password. |

The runtime service account (`nnpu-backend-runtime@<project>.iam.gserviceaccount.com`)
gets `roles/secretmanager.secretAccessor` on each secret.

### Plain Cloud Run environment variables

Set via `--set-env-vars` in `deploy.sh`. Optional values that are empty are
omitted because Joi rejects empty strings for optional string variables.

| Variable | Value / notes |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_ACCESS_EXPIRES_IN` | e.g. `15m` (override via env when running `deploy.sh`) |
| `CORS_ORIGINS` | Comma-separated allowed browser origins; omit if mobile-only |
| `SMTP_HOST` | Default `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_SECURE` | `false` (STARTTLS) |
| `SMTP_USER` | SMTP username; omit if SMTP is disabled |
| `SMTP_FROM` | From header, e.g. `"NNPU <noreply@example.com>"`; omit if SMTP is disabled |
| `SCHOOL_TIMEZONE` | `Asia/Kolkata` |
| `FIREBASE_PROJECT_ID` | Firebase project ID (required) |
| `FIREBASE_CLIENT_EMAIL` | Firebase service-account email (required) |
| `RAZORPAY_KEY_ID` | Razorpay API key ID (required) |
| `SCHEDULER_SA_EMAIL` | `scheduler-invoker@<project>.iam.gserviceaccount.com` |
| `CRON_AUDIENCE` | Cloud Run service URL (placeholder on first deploy), updated to the real URL after deploy by `deploy.sh` |
| `DB_POOL_MAX` | Optional; defaults to `5` (pg pool size per instance). Total demand is `DB_POOL_MAX × MAX_INSTANCES` (default `5 × 3 = 15`); `deploy.sh` checks the database's `max_connections` is at least that many before deploying. |

### Variables not set on Cloud Run

| Variable | Notes |
|---|---|
| `DIRECT_URL` | Neon **direct** (non-pooled) connection string. Used **only** by `prisma migrate deploy` (automatically run by `deploy.sh` when exported, or from CI/a workstation); `prisma.config.ts` prefers it over `DATABASE_URL`. Never needed by the container runtime. |
| `PORT` | Injected by Cloud Run (defaults to `8080`); `main.ts` reads it and binds `0.0.0.0`. Do not hardcode. |

## First-deploy order

1. Authenticate and select the project:
   ```bash
   gcloud auth login
   gcloud config set project "$PROJECT_ID"
   ```
   Ensure billing is enabled and the Neon database and Redis instance exist.
2. Export the required non-secret values before running the script:
   ```bash
   export PROJECT_ID="your-gcp-project-id"
   export FIREBASE_PROJECT_ID="..."
   export FIREBASE_CLIENT_EMAIL="..."
   export RAZORPAY_KEY_ID="..."
   # Optional: export JWT_ACCESS_EXPIRES_IN, CORS_ORIGINS, SMTP_HOST, SMTP_USER, SMTP_FROM
   ```
3. Export the seven secrets (`DATABASE_URL`, `JWT_SECRET`, `REDIS_URL`,
   `FIREBASE_PRIVATE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
   `SMTP_PASS`) or enter them at the hidden prompts.
4. Install backend dependencies locally (`cd backend && npm ci`) so
   `deploy.sh` can run `prisma migrate deploy`. Optionally export `DIRECT_URL`
   (Neon direct connection string); otherwise `deploy.sh` falls back to the
   `DATABASE_URL` supplied in step 3.
5. Run `./deploy/deploy.sh`. It:
   - enables Run, Cloud Build, Artifact Registry, Secret Manager, and Cloud
     Scheduler APIs;
   - creates the `nnpu-backend-runtime` and `scheduler-invoker` service accounts;
   - creates/updates the secrets and grants the runtime SA `secretAccessor`;
   - runs `npx prisma migrate deploy` before releasing the new revision;
   - verifies database `max_connections` can cover `DB_POOL_MAX × MAX_INSTANCES`
     (default `5 × 3 = 15`) and aborts if not;
   - deploys the Cloud Run service (`--source .`, `--allow-unauthenticated`,
     `--timeout=600`, `--min-instances=0`, `--max-instances=3` since rate
     limiting is Redis-backed);
   - reads the service URL and updates `CRON_AUDIENCE` to it;
   - creates or updates the four Cloud Scheduler jobs:
     - `<service>-attendance-seed`: `0 6 * * *` Asia/Kolkata →
       `POST $URL/v1/internal/attendance/seed`
     - `<service>-attendance-remind`: `30 9 * * 1-6` Asia/Kolkata →
       `POST $URL/v1/internal/attendance/remind`
     - `<service>-announcements-unpin-expired`: `15 * * * *` Asia/Kolkata →
       `POST $URL/v1/internal/announcements/unpin-expired`
     - `<service>-fees-expire-pending`: `0 * * * *` Asia/Kolkata →
       `POST $URL/v1/internal/fees/expire-pending`
6. Verify: `curl https://<service-url>/v1/health` returns
   `{ "status": "ok", ... }`, and both Scheduler jobs show the expected target.
   Note that during the very first deploy `CRON_AUDIENCE` is not yet set until
   the follow-up update; the internal endpoints fail closed (503) until then.

## Testing a Scheduler job manually

```bash
gcloud scheduler jobs run nnpu-backend-attendance-seed \
  --location=asia-south1 --project="$PROJECT_ID"

gcloud scheduler jobs run nnpu-backend-attendance-remind \
  --location=asia-south1 --project="$PROJECT_ID"
```

Inspect the Cloud Run logs for the corresponding request; success returns HTTP
2xx with `{ "ok": true }`. A `401` means the OIDC token was missing/invalid, and
`403` means the token identity did not match `SCHEDULER_SA_EMAIL` or the email
was not verified. A `503` from `/v1/internal/...` usually means
`CRON_AUDIENCE` or `SCHEDULER_SA_EMAIL` is missing/incorrect. The reminder job
is idempotent: running it twice in one school day produces no duplicate
notifications or push sends.

## Migrations

`deploy.sh` runs `npx prisma migrate deploy` after updating the secrets and
**before** `gcloud run deploy`, so a new revision never starts serving before
its schema changes exist. It prefers `DIRECT_URL` when exported and otherwise
falls back to the `DATABASE_URL` supplied for Secret Manager; `prisma.config.ts`
applies the same preference. It requires local `backend/node_modules` (`npm ci`).

You can still run migrations manually from CI or a local machine with the Neon
direct connection string (never at container start):

```bash
cd backend
npm ci
DIRECT_URL='postgresql://<user>:<password>@<neon-direct-host>/<db>?sslmode=require' \
  npx prisma migrate deploy
```

The running Cloud Run service continues to use the pooled `DATABASE_URL` from
Secret Manager.

## Cloud Run health check / startup probe

`/v1/health` is public, unauthenticated, excluded from throttling, and does not
touch Postgres or Redis. Configure it as the Cloud Run **Startup probe** (port
`8080`, the value Cloud Run injects as `PORT`), for example in service YAML or
the Cloud Run console health-check settings:

```yaml
startupProbe:
  httpGet:
    path: /v1/health
    port: 8080
  initialDelaySeconds: 10
  periodSeconds: 10
  timeoutSeconds: 3
  failureThreshold: 3
```

Do not point the startup probe at an authenticated route or a dependency-check
endpoint.

## Notes

- Rate limiting uses `@nest-lab/throttler-storage-redis` with a dedicated
  ioredis client and fails open (logs the error) when Redis is unreachable, so
  a Redis outage does not take the API down. `MAX_INSTANCES` defaults to `3`;
  set `MAX_INSTANCES=1` if you ever switch back to in-memory throttling.
- Database connections: Cloud Run runs at most 3 instances and each instance's
  pg pool opens at most "DB_POOL_MAX" (default 5) connections, so the deployment
  needs at least 15 server connections. `deploy.sh` keeps `--max-instances` at 3
  by default and aborts if the database's `max_connections` is lower than
  `DB_POOL_MAX × MAX_INSTANCES`. Raise either value only after confirming the
  database plan allows the larger total.
- The container listens on `PORT`/`0.0.0.0`; Cloud Run injects `PORT=8080`.
- `DIRECT_URL` is not added to Cloud Run; it is only for migration tooling.
- Container startup does **not** run migrations.
