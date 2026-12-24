# CI/CD

## Workflows

- `.github/workflows/ci.yml` — backend lint (max-warnings 0), typecheck, build,
  unit tests (358) and e2e tests (8 against real Postgres + Redis service
  containers); app typecheck + lint (no app test suite). Runs on push to main
  and PRs, and is reused as the gate by `prod-deploy.yml`.
  - The e2e job boots the real `AppModule`, so it needs Postgres and Redis and
    sets every var the Joi schema requires. A missing key fails the boot rather
    than the assertion.
  - Firebase's key is **generated in a step**, not committed. `cert()` parses
    the PEM during `onModuleInit`, so `"dummy"` would crash the suite.
- `.github/workflows/prod-deploy.yml` — backend CD to **Google Cloud Run**
  (`asia-south1`, service `nnpu-backend`). On push to main (or manual
  `workflow_dispatch`): runs `ci.yml` first, then `backend/deploy/deploy.sh`
  applies Prisma migrations, upserts Secret Manager secrets, deploys Cloud Run
  and the Cloud Scheduler jobs, then polls `/v1/health`.
- `.github/workflows/app-build.yml` — Expo **EAS Build** automation. On push to
  main touching `app/**` it builds the installable Android `preview` APK;
  manual `workflow_dispatch` accepts `preview` / `production` / `development`
  and `android` / `ios` / `all`. No app tests exist; the gate is typecheck +
  lint. The job syncs the Expo Services environment variables first
  (`.github/actions/sync-expo-env`), because EAS cloud builders cannot see
  gitignored `.env` / `google-services.json`.
- `.github/workflows/app-update.yml` — manual **EAS Update** (OTA JS bundle
  only, no native rebuild) to a channel; passes `--environment <channel>` so
  the bundle uses the synced Expo environment. A native/config change still
  needs `app-build.yml`.
- `web/` is dropped from CI/hooks for now (no workflow covers it).
- **DB backup is disabled for now**: the old `pg_dump` → R2 workflow lives at
  `.github/disabled/db-backup.yml` and is not loaded by GitHub Actions. Rely on
  Neon's built-in instant restore (6 h on Free) and manual snapshots.

## Repository secrets

Seeded from the backend/app `.env` files and local Firebase config, not
committed (all gitignored per AGENTS.md):

### Backend (Cloud Run deploy)
`GCP_PROJECT_ID`, `GCP_SA_KEY` (Cloud Run Admin, Secret Manager Admin, Cloud
Scheduler Admin, Service Account User, IAM Service Account Admin, Project IAM
Admin), `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `REDIS_URL`,
`FIREBASE_PRIVATE_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`,
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
`SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `CORS_ORIGINS`, `SCHEDULER_SA_EMAIL`,
`SENTRY_DSN` (Sentry DSN for backend error/performance monitoring — optional;
the SDK soft-fails if absent).
(`scheduler-invoker@<GCP project>.iam.gserviceaccount.com`, the identity
`deploy.sh` gives the Cloud Scheduler jobs and the backend
`SchedulerAuthGuard` expects).

### App (EAS Build / Update)
`EXPO_TOKEN` (https://expo.dev/settings/access-tokens), plus the values from
`app/.env`:
`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`,
`EXPO_PUBLIC_PUSH_ENABLED`, `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME`,
`EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET`, `SENTRY_DSN` (Sentry DSN for
frontend error/performance monitoring — public by design, but still set as
a secret so it's not committed), `GOOGLE_SERVICES_JSON_BASE64`
(base64 of `app/google-services.json`) and
`GOOGLE_SERVICES_INFO_PLIST_BASE64` (base64 of
`app/GoogleService-Info.plist`). The sync action uploads them to EAS as secret
file variables `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICES_INFO_PLIST`, which
`app.config.js` reads for `android.googleServicesFile` and
`ios.googleServicesFile`. `SENTRY_DSN` is read by `app.config.js` and injected
into `Constants.expoConfig.extra` for the Sentry SDK.

The Sentry Expo plugin sets `disableAutoUpload: true`: only the runtime DSN is
configured, not a Sentry org/project/auth token, so release builds must not
attempt to upload source maps. Gradle otherwise fails the build in
`createBundleReleaseJsAndAssets_SentryUpload_*` with "An organization ID or
slug is required". To enable source-map upload later, add `SENTRY_ORG`,
`SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` to the EAS environment and flip that
flag off.

`eas.json` build profiles set `environment` to `development` / `preview` /
`production`; the sync action upserts those values on Expo servers before each
run.

### DB backup (disabled)
The old R2 workflow is parked at `.github/disabled/db-backup.yml`. It needed
`BACKUP_DATABASE_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
`R2_ACCOUNT_ID`, and a real `R2_BUCKET`; none are configured because backups
are disabled for now.
