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
  (`asia-south1`, service `nnpu-backend`). On push to main touching
  `backend/**` or the workflow itself (or manual `workflow_dispatch`): runs
  `ci.yml` first, then `backend/deploy/deploy.sh`
  applies Prisma migrations, upserts Secret Manager secrets, deploys Cloud Run
  and the Cloud Scheduler jobs, then polls `/v1/health`.
- `.github/workflows/app-deploy.yml` — Expo **EAS Build / Update** continuous
  deployment using the `fingerprint` runtime version policy. On push to `main`
  (touching `app/**` or the workflow) it deploys the `production`
  profile/channel/environment; pushes to any other branch deploy `preview`
  (Android only, never auto-submitted to an app store). The
  `continuous-deploy-fingerprint` action checks whether an EAS build already
  exists for the current fingerprint: if so it publishes an EAS Update (OTA JS
  bundle only, no native rebuild), otherwise it starts an EAS Build. The job
  runs app typecheck + lint, then syncs the Expo Services environment variables
  (`.github/actions/sync-expo-env`) because EAS cloud jobs cannot see gitignored
  `.env` / `google-services.json`. Concurrency is per branch and never cancels
  an in-flight deploy. `app/eas.json` production sets `autoIncrement: true`
  with `cli.appVersionSource: "remote"`.
  - Before the first automated run, build each Android profile once manually
    (`cd app && eas build --platform android --profile preview` and the same
    with `production`) so EAS has credentials configured for both profiles.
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
Repository variable: `SENTRY_ORG=vima-devs`.

Repository secrets:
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
into `Constants.expoConfig.extra` for the Sentry SDK. The sync action also
upserts `SENTRY_ENVIRONMENT` (plaintext) to the environment's own name
(`preview` / `production` / `development`), so `app.config.js` resolves it
correctly both during EAS Build and `eas update --environment` (where
`EAS_BUILD_PROFILE` is not set). No extra GitHub secret is needed for it.
`SENTRY_ORG` comes from the GitHub Actions repository variable
`SENTRY_ORG=vima-devs` and is synced as plaintext. `SENTRY_RELEASE` is
computed on every run as `nnpu@<short git SHA>` and synced as plaintext so
builds and OTA updates share the same release tag.

The Sentry Expo plugin sets `disableAutoUpload: true`: runtime DSN,
environment and release are configured, but release builds must not attempt to
upload source maps yet. Gradle otherwise fails the build in
`createBundleReleaseJsAndAssets_SentryUpload_*` with "An organization ID or
slug is required". `SENTRY_ORG` is already synced; to enable source-map upload
later, add `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` to the EAS environment and
flip that flag off.

`eas.json` build profiles set `environment` to `development` / `preview` /
`production`; the sync action upserts those values on Expo servers before each
run.

`expo-updates` uses `runtimeVersion.policy: "fingerprint"`, so the runtime
version is a hash of the native-affecting project inputs. Two details keep the
GitHub action's fingerprint equal to the one EAS Build calculates, and keep
JS-only deploys on EAS Update instead of minting a new runtime every commit:

- `app/fingerprint.config.js` extends the `balanced` preset with
  `ExpoConfigExtraSection`, excluding `extra` (the commit-pinned
  `SENTRY_RELEASE`, `SENTRY_DSN` and `SENTRY_ENVIRONMENT`) from the
  fingerprint. Put dynamic runtime-only values in `extra`; keep
  native-affecting config out of it.
- Before the deploy action runs, the workflow decodes
  `GOOGLE_SERVICES_JSON_BASE64` / `GOOGLE_SERVICES_INFO_PLIST_BASE64` into the
  app directory. Secret file env vars are only materialized on EAS builders,
  so `eas env:exec` on the GitHub runner cannot see them; the fallback files
  make the action and EAS Build hash identical Firebase config contents.
  Without either step, EAS Build fails in `Configure expo-updates` with
  "Runtime version calculated on local machine ... EAS ...".

### DB backup (disabled)
The old R2 workflow is parked at `.github/disabled/db-backup.yml`. It needed
`BACKUP_DATABASE_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
`R2_ACCOUNT_ID`, and a real `R2_BUCKET`; none are configured because backups
are disabled for now.
