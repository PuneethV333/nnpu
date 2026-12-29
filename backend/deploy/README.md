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
| `REDIS_AUTH_URL` | Dedicated Redis URL for auth key blacklists/lockouts. Falls back to `REDIS_URL` if omitted. |
| `REDIS_PROFILE_URL` | Dedicated Redis URL for profile/`me:*` cache. Falls back to `REDIS_URL` if omitted. |
| `REDIS_TIMETABLE_URL` | Dedicated Redis URL for timetable cache. Falls back to `REDIS_URL` if omitted. |
| `REDIS_ATTENDANCE_URL` | Dedicated Redis URL for attendance cache. Falls back to `REDIS_URL` if omitted. |
| `REDIS_CALENDAR_URL` | Dedicated Redis URL for calendar cache. Falls back to `REDIS_URL` if omitted. |
| `REDIS_ANNOUNCEMENT_URL` | Dedicated Redis URL for announcement cache. Falls back to `REDIS_URL` if omitted. |
| `REDIS_SECTIONS_URL` | Dedicated Redis URL for sections cache. Falls back to `REDIS_URL` if omitted. |
| `REDIS_THROTTLE_URL` | Dedicated Redis URL for shared rate limiting. Falls back to `REDIS_URL` if omitted. |
| `REDIS_URL` | Optional shared fallback URL, e.g. Upstash `rediss://default:...@host:port`. Use it only when not supplying every per-module URL above; each module needs either its own URL or this fallback. |
| `FIREBASE_PRIVATE_KEY` | Firebase service-account private key, literal `\n` escapes preserved. |
| `FIREBASE_PROJECT_ID` | Firebase project ID. |
| `FIREBASE_CLIENT_EMAIL` | Firebase service-account email. |
| `RAZORPAY_KEY_ID` | Razorpay API key ID. |
| `RAZORPAY_KEY_SECRET` | Razorpay API key secret. |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook signing secret. |
| `SMTP_USER` | SMTP username. |
| `SMTP_PASS` | SMTP password/app-password. |
| `SMTP_FROM` | From header, e.g. `"NNPU <noreply@example.com>"`. |
| `SCHEDULER_SA_EMAIL` | `scheduler-invoker@<project>.iam.gserviceaccount.com`. |
| `SMS_NNPU_API_KEY` | Shared key for the VimaSMS `nnpu` role (same value as the VimaSMS server's `NNPU_API_KEY`). |
| `CORS_ORIGINS` | Optional comma-separated allowed browser origins; skipped when unset. |
| `DIRECT_URL` | Optional Neon direct connection string; skipped when unset. Stored in Secret Manager but deliberately **not** mounted into Cloud Run; used only by local migrations. |

The runtime service account (`nnpu-backend-runtime@<project>.iam.gserviceaccount.com`)
gets `roles/secretmanager.secretAccessor` on each secret.

### Plain Cloud Run environment variables

Set via `--set-env-vars` in `deploy.sh`:

| Variable | Value / notes |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_ACCESS_EXPIRES_IN` | e.g. `15m` (override via env when running `deploy.sh`) |
| `SMTP_HOST` | Default `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_SECURE` | `false` (STARTTLS) |
| `SCHOOL_TIMEZONE` | `Asia/Kolkata` |
| `DB_POOL_MAX` | Optional; defaults to `15` in `deploy.sh` (pg pool size per instance). Total demand is `DB_POOL_MAX × MAX_INSTANCES` (default `15 × 3 = 45`); `deploy.sh` checks the database's `max_connections` is at least that many before deploying. |
| `REDIS_AUTH_DB` … `REDIS_SECTIONS_DB`, `REDIS_THROTTLE_DB` | Optional logical Redis database numbers (0–15) for each module client. Omitted when unset; each client then falls back to `REDIS_URL`'s database. |
| `SLOW_REQUEST_MS` | Slow-request warning threshold in milliseconds; defaults to `1000`. |
| `SLOW_QUERY_MS` | Slow-SQL warning threshold in milliseconds; defaults to `200`. |
| `SMS_SERVER_URL` | HTTPS URL of the VimaSMS server, e.g. `https://vimasms.example.com`. |
| `SMS_ALERT_AFTER_MINUTES` | Minutes without a claimed group before admins are alerted; defaults to `15`. |
| `CRON_AUDIENCE` | Cloud Run service URL (placeholder on first deploy), updated to the real URL after deploy by `deploy.sh`. |

### Variables not set on Cloud Run

| Variable | Notes |
|---|---|
| `DIRECT_URL` | Neon **direct** (non-pooled) connection string. Used **only** by `prisma migrate deploy` (automatically run by `deploy.sh` when exported, or from CI/a workstation); `prisma.config.ts` prefers it over `DATABASE_URL`. Stored in Secret Manager when exported but never mounted into the container runtime. |
| `PORT` | Injected by Cloud Run (defaults to `8080`); `main.ts` reads it and binds `0.0.0.0`. Do not hardcode. |

## First-deploy order

1. Authenticate and select the project:
   ```bash
   gcloud auth login
   gcloud config set project "$PROJECT_ID"
   ```
   Ensure billing is enabled and the Neon database and Redis instance exist.
2. Export the required deployment settings before running the script:
   ```bash
   export PROJECT_ID="your-gcp-project-id"
   # Optional: export JWT_ACCESS_EXPIRES_IN, SMTP_HOST, MAX_INSTANCES, DB_POOL_MAX,
   # SLOW_REQUEST_MS, SLOW_QUERY_MS, REDIS_<MODULE>_DB
   ```
3. Export the required secrets (`DATABASE_URL`, `JWT_SECRET`,
   `REDIS_AUTH_URL` … `REDIS_SECTIONS_URL`, `REDIS_THROTTLE_URL`,
   `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`,
   `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
   `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SCHEDULER_SA_EMAIL`,
   `SMS_NNPU_API_KEY`; also export `SMS_SERVER_URL`) or enter them
   at the hidden prompts. Optionally export `CORS_ORIGINS`, `DIRECT_URL`,
   `REDIS_URL` (shared fallback instead of per-module URLs), and
   `REDIS_<MODULE>_DB` database numbers (see `.env.example`); optional secrets
   are skipped when unset. Every module needs either its own URL or
   `REDIS_URL`, or deployment stops with an error.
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
     (default `15 × 3 = 45`) and aborts if not;
   - deploys the Cloud Run service (`--source .`, `--allow-unauthenticated`,
     `--timeout=600`, `--min-instances=0`, `--max-instances=3` since rate
     limiting is Redis-backed);
   - reads the service URL and updates `CRON_AUDIENCE` to it;
   - creates or updates the six Cloud Scheduler jobs (all `--time-zone=Asia/Kolkata`):
     - `<service>-attendance-seed`: `0 6 * * *` Asia/Kolkata →
       `POST $URL/v1/internal/attendance/seed`
     - `<service>-attendance-remind`: `30 9 * * 1-6` Asia/Kolkata →
       `POST $URL/v1/internal/attendance/remind`
     - `<service>-attendance-sms-dispatch`: `0 10 * * 1-6` Asia/Kolkata
       (override with `SMS_CRON_SCHEDULE`) →
       `POST $URL/v1/internal/attendance/sms-dispatch`
     - `<service>-attendance-sms-alert`: `*/5 * * * *` Asia/Kolkata →
       `POST $URL/v1/internal/attendance/sms-alert-check`
     - `<service>-announcements-unpin-expired`: `0 * * * *` Asia/Kolkata →
       `POST $URL/v1/internal/announcements/unpin-expired`
     - `<service>-fees-expire-pending`: `0 * * * *` Asia/Kolkata →
       `POST $URL/v1/internal/fees/expire-pending`
     - `<service>-library-expire-holds`: `10 0 * * *` Asia/Kolkata →
       `POST $URL/v1/internal/library/expire-holds`
     - `<service>-library-due-reminders`: `0 8 * * *` Asia/Kolkata →
       `POST $URL/v1/internal/library/due-reminders`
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
  pg pool opens at most `DB_POOL_MAX` (default 15 in `deploy.sh`) connections,
  so the deployment needs at least 45 server connections. `deploy.sh` keeps
  `--max-instances` at 3 by default and aborts if the database's
  `max_connections` is lower than `DB_POOL_MAX × MAX_INSTANCES`. Raise either
  value only after confirming the database plan allows the larger total.
- Observability: `GET /v1/metrics` returns per-instance request/query/pool
  counters (no SQL, user data, URLs or secrets). `SLOW_REQUEST_MS` (default
  1000) and `SLOW_QUERY_MS` (default 200) control structured warning logs;
  every request also carries query count, query duration and pool wait time.
- Legacy duplicate Scheduler jobs: older deploys created unprefixed jobs
  (`attendance-seed`, `attendance-remind`, `fees-expire-pending`,
  `announcements-unpin`) alongside the canonical `${SERVICE}-*` jobs. After
  deploying and verifying the canonical jobs are enabled with the schedules
  above, remove the legacy duplicates so crons do not run twice:
  ```bash
  gcloud scheduler jobs list --location=asia-south1 --project="$PROJECT_ID"
  for job in attendance-seed attendance-remind fees-expire-pending announcements-unpin; do
    gcloud scheduler jobs delete "$job" \
      --location=asia-south1 --project="$PROJECT_ID" --quiet
  done
  ```
  `deploy.sh` intentionally does not delete them automatically; deleting cloud
  resources requires explicit confirmation after checking the list above.
- The container listens on `PORT`/`0.0.0.0`; Cloud Run injects `PORT=8080`.
- `DIRECT_URL` is not added to Cloud Run; it is only for migration tooling.
- Container startup does **not** run migrations.
