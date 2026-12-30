# College Management System for NNPU

This file orients an AI coding agent (or a new contributor) to how this
codebase is actually built. It reflects real decisions made during
development — follow these patterns rather than reinventing structure per
file.

## Stack

- **Backend:** NestJS 11 + Prisma 7 + PostgreSQL (Neon pooled connection in
  production), deployed to Google Cloud Run (`asia-south1`, service
  `nnpu-backend`). Keep dependencies lightweight — avoid heavy processes
  (e.g. no Puppeteer-style headless browsers).
- **Frontend:** React Native (Expo Router), NativeWind (Tailwind classes),
  TanStack Query, Zod for runtime validation, `expo-secure-store` for
  token storage, `expo-updates` with EAS Build/Update.
- **Web client:** `web/` is a Vite 7 + React 19 + TypeScript + Tailwind v4
  browser client over the same backend (static files, deliberately no SSR).
- **Auth:** Self-hosted JWT (`@nestjs/jwt` + `passport-jwt`), bcrypt,
  refresh-token table in Postgres, role-based guards.
- **Push:** Firebase Cloud Messaging via native device tokens (NOT
  Expo's push token/service) — requires a dev client build, does not
  work in Expo Go.
- **Payments:** Razorpay, with both client-verified and server-to-server
  webhook confirmation paths (idempotent via `status: { not: 'Success' }`
  guards).
- **Monitoring:** Sentry for backend error/performance monitoring.
  Soft-fails when no DSN is configured.
- **Media:** Cloudinary unsigned uploads for profile pictures and
  announcement/exam-timetable images — the client uploads directly and
  sends the resulting URL to the backend.
- **Third-party integrations:** Firebase FCM (push), Razorpay (payments),
  Cloudinary (media), Sentry (backend monitoring), and VimaSMS (self-hosted
  absentee SMS server + Android sender phone). Google Forms/Drive was
  removed along with the enrollment drive pipeline; `src/google/` no
  longer exists.

## Dependabot

Dependency updates are managed with Dependabot
(`.github/dependabot.yml`). It runs **monthly** against these directories:

- `/` — root workspace (husky, lint-staged, test/typecheck scripts), up to
  2 open PRs
- `/backend` — NestJS + Prisma + PostgreSQL, up to 3 open PRs
- `/app` — React Native (Expo Router), up to 3 open PRs
- `/web` — Vite React client, up to 3 open PRs
- `/` — GitHub Actions workflow updates (grouped into one PR)

npm PRs group minor+patch updates together and ignore semver-major
updates; `/app` additionally ignores `expo*`, `react`, `react-dom` and
`react-native*` updates (those are upgraded deliberately alongside an
Expo SDK bump). Review and merge promptly so stale dependencies don't
accumulate.

## Backend module structure

Every feature is a self-contained Nest module:

```
feature/
  feature.module.ts
  feature.controller.ts
  feature.service.ts
  dto/
    some-action.dto.ts
  types/                # only if the module needs shared internal types
    feature.types.ts
  cron/                 # only if the module has scheduled jobs
    some-job.cron.ts
```

- **Controllers are thin** — validate/guard, delegate to the service.
  No business logic in controllers.
- **One service per module owns all business logic for that domain.**
  If a cron job and a manual admin endpoint need the same operation
  (e.g. "rebuild attendance for a day"), that logic lives ONCE in
  the service; the cron and the controller both call it. Never
  duplicate business logic between a cron file and its service.
- **Modules must export providers they want other modules to inject.**
  A module with `providers: [X]` but no matching `exports: [X]` will
  compile until another module tries to actually inject `X`, then fails
  at bootstrap with a DI resolution error.

## Prisma conventions

- IDs: `@id @default(cuid())` except `User`/`RefreshToken` which use
  `@default(uuid())` and `IdSequence.id` which is a manually supplied
  bucket key — these are pre-existing and intentional.
- Timestamps: most models carry both `createdAt DateTime @default(now())`
  and `updatedAt DateTime @updatedAt`. Existing exceptions are intentional —
  `Period` has neither, `Notification` and `RefreshToken` have `createdAt`
  only, and `IdSequence` has `updatedAt` only. Follow the sibling model when
  adding a new one; don't churn existing shapes for consistency.
- Relations: named relations (`@relation("SomeName", ...)`) used
  wherever a model has multiple relations to the same target. **Every
  new relation field needs its reverse side declared on the other
  model**, or `prisma generate`/`migrate` fails validation.
- Enums are the source of truth for fixed sets (`Role`, `Stream`,
  `SecondLanguage`, `AssessmentCategory`, etc.) — don't validate these
  as free strings anywhere; DTOs should use `@IsIn([...])` or better,
  import and check against the real enum.
- Nullable unique columns are written as `null`, never `''` — e.g.
  `PersonalDetails.email` is `String? @unique`, because `''` collides on
  the unique index (Postgres excludes NULLs).
- Multi-column unique constraints matter for correctness, not just DB
  hygiene — e.g. `Section.@@unique([classId, session, academicYearId])`
  has no `stream` in it, so session values must be stream-disambiguated
  internally (see "Session keys vs. session labels" below).
- The `ReportCard` Prisma model and `ReportCardStatus` enum were removed
  along with the parked report-card module and BullMQ dependencies.
- `src/marks/types/reportCard.type.ts` is legacy-named but NOT dead —
  `MarksService` imports `SubjectResultDto` from it.

## Session keys vs. session labels (do not conflate)

`Section.session` is an internal storage key and `Section.name` is what
users see. Confusing the two causes silent cross-stream collisions rather
than a thrown error. Never construct a session value by string
manipulation at a call site — use the shared helpers in
`common/utils/section-session.util.ts`:

- `sectionSessionKey(stream, label)` builds the stored key as `"SCI-A"` /
  `"COM-B"`. It MUST be stream-prefixed because `Section`'s composite
  unique is `[classId, session, academicYearId]` with no `stream` column —
  without the prefix, Science "A" and Commerce "A" in one class would be
  the same row.
- `sectionName(className, sessionKey)` builds the canonical stored
  `Section.name` as `"<className>-<sessionKey>"` (e.g. `"1-SCI-A"`).
  Taking the class name as an argument prevents a section from lying
  about which class it belongs to.
- `sectionDisplayName(sessionKey)` strips the stream prefix to the plain
  label (`"SCI-A"` → `"A"`); also used for the plain `session` field
  recorded on a User.
- `sectionStream(sessionKey)` resolves `"SCI-A"` → `Science`,
  `"COM-B"` → `Commerce` (or `null` if unprefixed).
- `authIdSessionSegment(sessionKey)` returns the **plain** label segment
  (`"A"`) for authIds, never the key, and rejects labels longer than one
  character. Auth IDs are fixed-width, so a multi-character segment would
  shift every following digit.

## Auth, guards & rate limiting

- **Guards:** `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles('Admin')`
  (or `'Teacher'`, `'Student'`) on every protected route. Public routes
  (e.g. Razorpay webhook, `/v1/health`) explicitly have no guard and are
  commented as intentionally public.
- **Rate limiting:** 100 req/min global default, with per-route
  `@Throttle({ default: { limit: N, ttl: 60000 } })` overrides tuned to the
  route's actual risk (mutation endpoints get tighter limits than reads).
  `/v1/health` and `/v1/internal/*` opt out with `@SkipThrottle()`.
  Production uses Redis-backed throttling so multiple Cloud Run instances
  share limits; it fails open if Redis is unreachable.
- Every service method that needs the current user resolves it the same
  way, via a private `resolveUser(authId)` helper:
  ```typescript
  private async resolveUser(authId: string) {
    const auth = await this.prisma.auth.findUnique({
      where: { authId },
      select: { userId: true, user: { select: { role: true } } },
    });
    if (!auth) throw new UnauthorizedException('user not found');
    return { userId: auth.userId, role: auth.user.role };
  }
  ```
  Don't re-derive `userId` from `authId` inline in multiple places, and
  if `auth.user` is already included in a fetched row, don't run a second
  `user.findUnique` for fields already present on it.

## Caching & Redis

- **Cache key prefixes live in `common/utils/cache-keys.ts`.** Use those
  constants, not string literals, and make sure every writer of cached
  data invalidates it. `attendance:*` drifted when only one of several
  writers invalidated it, leaving promoted/passed-out/imported students
  stale.
- **Only cache data if you can name every writer and every one
  invalidates it.** The admin dashboard is deliberately uncached because
  it has ~10 write paths (import, pass-out, activate/deactivate,
  transfer, attendance, payments, calendar overrides, fees, onboarding);
  `dashboard.service.spec.ts` asserts it stays uncached.
- Cache reads/writes fail soft (`RedisService` swallows outages so a
  cache miss never becomes a user-facing error), **except** the JWT guard
  uses `getStrict()` so a Redis outage yields 503 rather than silently
  accepting a revoked token.
- `delPattern` runs a full keyspace SCAN per call — use `delMany` when
  the exact key set is known instead of looping `delPattern`.

## Student import (CSV, not Google Forms)

`POST /enrollment/students/import` is multipart (`file`, `sectionId`,
`year`), Admin only, `@Throttle({ limit: 10, ttl: 60000 })`. One call can
mint a whole cohort of accounts.

- **The Section is the unit of truth, not the CSV row.** Class (PU-year
  digit in authId), stream (`SCI-`/`COM-` prefix) and academic year
  (join-year digits) all come from the section. The CSV supplies only
  `name,email,stream,combination,language`, plus an optional parent phone
  column (`phone`, `parentPhone` or `parent_phone`) used for VimaSMS
  absentee SMS. A row naming its own class or year could scatter a cohort.
- `year` is an **assertion, not a filter** — the service re-derives it
  from the section's `AcademicYear` and rejects a mismatch. `Section` is
  unique on `[classId, session, academicYearId]`, so "session A" recurs
  every year and a wrong year would silently fill last year's section.
- A row's `stream` is checked against the section's stream prefix
  BEFORE the combination lookup; otherwise a Commerce row in a `SCI-A`
  section resolves against the Science combination table and is written
  as a Science student.
- Rows rejected by CSV validation (including in-file duplicate emails),
  wrong-stream checks or unknown combination codes are collected in
  `skipped` with line numbers and reasons; if every row is rejected the
  request is a 400. Those skipped rows are the only partial-import path.
- Any valid row that fails to write rolls back the whole transaction,
  including `idSequence` bumps (no burned serial numbers). AuthIds are
  generated inside the transaction so a rollback leaves no gaps.
- Emails already registered to an account are pre-checked before writing
  (400 naming them) because `PersonalDetails.email` is unique and a
  mid-transaction P2002 would name only one row.
- Accounts commit before email. Credential emails are dispatched in the
  background (up to a 5-minute shared send budget) so a slow SMTP host can
  never trip the HTTP proxy timeout after the transaction has committed.
  A send failure does NOT roll back accounts — the HTTP response returns
  `{ created, skipped, emailsQueued, emailed: 0, emailFailed: 0 }`, with
  actual delivery counts logged when the background send finishes.
- `DEFAULT_PASSWORD` defaults to `nnpu123`, shared by the whole cohort
  (explicit decision; the email asks recipients to change it).

## 1st → 2nd PUC promotion

`POST /enrollment/promote-2nd-puc` — Admin only,
`@Throttle({ limit: 5 })`. Body: `sections[]`, optional
`targetAcademicYearId`, optional `dryRun`.

- **No per-row input.** `Section.session` already encodes stream + section
  label, so a student in `SCI-A` goes to `SCI-A` in class 2; sources
  cannot collide on the same target. All source sections must belong to
  one academic year, or the request is rejected.
- **authIds are deliberately FROZEN** across promotion — an authId is a
  join record, not a description of current class. Every login keeps
  working, the cohort is not re-emailed and no `idSequence` bucket is
  disturbed. A test fails if this ever starts touching `Auth`.
- The next academic year is **derived** by shifting the source year's
  own dates +1y, not hardcoded.
- Deactivated students are left in 1st PUC and reported with a reason.
- The `where` clause is scoped to the source section as well as the id
  list, so a student imported into another section mid-run is not swept
  up by a stale id list.
- `dryRun` must not write — including not creating/resolving the target
  academic year (`allowCreate` flag).
- `Section.name` does not include the academic year; UIs listing
  sections must show the academic year alongside the name or `2-SCI-A`
  is indistinguishable across years.

## Bulk pass-out (deactivate a cohort)

`POST /users/pass-out` — Admin only, `@Throttle({ limit: 10 })`. Body:
`sections[]`, optional `reason`, optional `dryRun`.

- **Scoped to `role: 'Student'`.** A section can have a class teacher
  attached via `Section.classTeacherId`; that teacher is reported under
  `classTeachersUntouched` and left active — a student pass-out operation
  never deactivates staff.
- Only `isActive` is written; `sectionId` is deliberately kept so
  attendance and marks history survives as the record of the year they
  sat. Roster queries already filter `isActive: true`.
- Session revocation goes through the **same `revokeSessions()` helper**
  as single-user deactivate — otherwise deactivated students keep
  logging in on live refresh tokens. (`resetPassword` sets password and
  bumps `tokenVersion` in one `auth.update` instead.)
- The `updateMany` `where` re-states `isActive: true` so a student
  reactivated mid-run is not re-deactivated.
- Invalidation uses `RedisService.delMany`, not looping `delPattern`.
- `reason` is logged, not stored — `User` has no column for it.

## Fees: online vs. counter payments

`POST /fees/invoices/:id/manual-payment` — Admin only,
`@Throttle({ limit: 20 })`. Body: `{ method, amount?, reference? }` where
`method` is `CASH`, `UPI`, `CHEQUE` or `BANK_TRANSFER`.

- `RAZORPAY` is deliberately not accepted here. Those `Payment` rows are
  only created by `createPaymentOrder`; hand-writing one could let a
  fabricated payment id satisfy `verifyPayment`.
- `amount` is in paise and optional — omitted means the outstanding
  balance. Partial payment is allowed since `Invoice.paidAmount` models
  partial settlement.
- **Overpayment is rejected here** (a hand-typed figure can be corrected),
  unlike a captured Razorpay payment, which can only be refunded and is
  recorded as `RefundRequired`.
- Both paths credit the invoice through the same private
  `creditInvoice()`, using one atomic `UPDATE ... CASE` so concurrent
  settles cannot both read stale `paidAmount`; it also derives
  `Paid`/`Partial`/`Pending` from the new balance.
- The `Payment` row is written server-side in the same transaction as the
  credit, so an invoice and its payment history cannot disagree.

## Mail

- `MailService` wraps `nodemailer` over SMTP with explicit connection,
  greeting and socket timeouts. `.send()` for one email; `.sendBulk()` for
  many, spacing sends by 500ms and enforcing a shared 5-minute wall-clock
  budget (remaining recipients are reported as failed rather than each
  getting their own timeout). Gmail SMTP's ~500/day cap is a real
  constraint for bulk sends — consider a transactional provider before
  relying on Gmail for a full-cohort send.
- Two admin mail actions, deliberately different in blast radius:
  `POST /users/:userId/reset-password` mints a new password, bumps
  `tokenVersion` and kills sessions; `POST /users/:userId/send-credentials`
  only restates the authId the account already has (no password write,
  no session revocation). Neither can recover a password — it is a bcrypt
  hash. A user with no email on file is rejected with a 400.
- Render's free tier blocks outbound SMTP, so mail only actually leaves
  from a real host. A send failure is reported to the caller.

## VimaSMS absentee SMS

`SmsDispatchService` (`backend/src/attendance/sms-dispatch.service.ts`)
integrates with the self-hosted VimaSMS server and its Android sender phone:

- `POST /v1/internal/attendance/sms-dispatch` runs at 10:00 Asia/Kolkata
  Mon–Sat by default (`SMS_CRON_SCHEDULE` overrides it in `deploy.sh`). It
  skips non-working days, takes only sections whose attendance is fully
  submitted, logs sections still pending, drops active absentees with no
  valid `PersonalDetails.parentPhone`, and posts the rest to VimaSMS
  `POST /api/absentees` with retries. The POST is idempotent on the VimaSMS
  side.
- `POST /v1/internal/attendance/sms-alert-check` runs every 5 minutes. It
  reads VimaSMS's today-batch summary and, if the batch exists and has not
  been claimed after `SMS_ALERT_AFTER_MINUTES` (default 15), sends active
  admins an in-app/push `SmsSenderAlert` notification — at most once per
  admin per day.
- Config: `SMS_SERVER_URL` (HTTPS), `SMS_NNPU_API_KEY` (min 16 chars, matches
  VimaSMS's `NNPU_API_KEY`), `SMS_ALERT_AFTER_MINUTES`. All are optional at
  boot so local/CI boots without VimaSMS still work; the endpoints return 503
  if called without them.
- Parent phone is stored on `PersonalDetails.parentPhone` (nullable) and can
  be set during manual student creation or CSV import.

## Frontend (React Native / Expo)

- **File split:** `src/api/` = raw axios calls + Zod parse; `src/hooks/`
  = TanStack Query wrappers. Never call `api/*` functions directly from
  a component — go through the hook.
- **Every API response type has a matching Zod schema** in `src/types/`,
  and the api function parses the raw response through it before
  returning. Don't skip it "just this once".
- **Dummy data for UI-first development:** components/pages use a
  `USE_DUMMY` boolean flag at the top of the file, with a dummy object
  shaped EXACTLY like the real Zod-parsed type — swapping to the real
  hook is a one-line change.
- `EXPO_PUBLIC_API_URL` is the backend origin **without `/v1`**; the
  axios client appends `/v1` itself (URI versioning).
- `SafeAreaView` gets `edges={['top']}` only. Bottom safe-area clearance
  for the floating tab bar is handled via `contentContainerStyle` on the
  scroll view — using `SafeAreaView`'s own bottom edge double-pads.
- Context providers must wrap the component that consumes them; don't
  call a `useContext` hook inside the same component function that
  instantiates the provider. Extract a child component instead.
- Vertical scroll views should not be nested inside each other.
- Native config changes (Firebase files, permissions, new Expo config
  plugins like `expo-notifications`) require `npx expo prebuild --clean`
  + a fresh `npx expo run:android`/`run:ios` — a JS-only reload will NOT
  pick them up.
- `npm ci` runs `postinstall: patch-package`, re-applying
  `patches/react-native-css+3.0.7.patch` (without it styled `TextInput`s
  crash).
- Firebase config files (`google-services.json`,
  `GoogleService-Info.plist`) are gitignored, kept locally only.

## Web client (`web/`)

- Vite 7 + React 19 + TypeScript + Tailwind CSS v4 (`@theme` tokens),
  lucide-react icons, react-router-dom routing, TanStack Query, axios
  with a refresh interceptor, Zod parsing on every response.
- Deliberately **no SSR** — ships static files nginx can serve without a
  Node process.
- Run: `cd web && npm install && npm run dev` (http://localhost:5173).
  `web/.env` needs `VITE_API_URL=http://localhost:5000` (no `/v1` suffix).
- **CORS gotcha:** the backend enables CORS with `origin: <CORS_ORIGINS>`
  and falls back to `false` (deny all) when empty. Add
  `CORS_ORIGINS=http://localhost:5173` to `backend/.env` and restart the
  backend or browser requests fail. Comma-separate multiple origins.
- `web/` is currently dropped from CI and the pre-commit hook (no
  workflow covers it); run its typecheck/lint/build manually.

## Monitoring (Sentry)

- **Backend:** `SentryService` wraps `@sentry/node`, initialised early in
  `main.ts` (before `NestFactory.create`) so bootstrap crashes are
  captured. `SENTRY_DSN` is optional: absent means the SDK is not
  initialised and nothing is sent (soft-fail, just a log line).
  `AllExceptionsFilter` captures 5xx errors with sanitized request
  headers/query/params and deliberately no body. `SentryService`
  additionally scrubs sensitive header/body keys in `beforeSend` and drops
  all events in `NODE_ENV=test`. Traces and profiles sample rates default
  to `0` in Joi and are configured via `SENTRY_TRACES_SAMPLE_RATE` /
  `SENTRY_PROFILES_SAMPLE_RATE`; `SENTRY_RELEASE` is optional.
- **App:** Sentry is not included; the mobile app has no monitoring SDK.

## Timezone/date gotchas

- `Week` enum currently has NO `Sunday` (schools don't operate Sundays).
  Code deriving "today" from `new Date().getDay()` must handle the `0`
  (Sunday) case explicitly.
- Cloud Scheduler invokes the internal endpoints on fixed schedules
  (attendance seed daily at 06:00, attendance reminder 09:30 Mon–Sat,
  VimaSMS absentee dispatch 10:00 Mon–Sat, VimaSMS alert check every 5
  minutes, announcement unpin hourly, pending-fee expiry hourly, library
  hold expiry daily at 00:10, library due reminders daily at 08:00). Handlers
  re-check state and are idempotent, so they survive restarts/retries
  without missing a window at the cost of imprecise-to-the-minute timing.
- `SCHOOL_TIMEZONE` is Joi-validated against `Intl.DateTimeFormat`. A bad
  zone must fail at boot, not per-request (e.g. `Asia/Banglore` booted
  and then 500'd every date route).
- Enforcing "close after N hours" against a third-party system must
  filter by the third party's own recorded timestamp rather than trusting
  its accept/reject toggle to have fired on schedule.

## Testing

- Service tests mock `PrismaService` manually (plain Jest mock objects),
  NOT a real test database. `$transaction` is mocked as
  `jest.fn((callback) => callback(tx))` so transactional service code can
  be tested against a mock transaction client.
- Tests asserting on a `create()` call's exact argument shape use exact
  matchers (`toHaveBeenCalledWith`). When a schema field flows into an
  existing `create()` call, update the test in the same change — don't
  loosen the assertion.
- Commands: `npm test` / `npm run test:watch` (unit, backend),
  `npm run test:e2e` (backend; boots the real `AppModule` and needs live
  Postgres + Redis). Root scripts: `npm run test:backend`,
  `npm run typecheck:backend`, `npm run typecheck:app`.

## Git hooks

- `.husky/pre-commit` runs two gates on staged changes:
  1. `lint-staged` on staged files only, with two package-specific
     eslint configs. Config lives in `lint-staged.config.mjs` at the
     repo root (each task is `bash -c 'cd <pkg> && eslint --fix …'` with
     root-relative paths rewritten). lint-staged re-adds fixed files.
  2. The relevant suite for the trees touched: `backend/**` runs the
     whole Jest suite, `app/**` runs `tsc --noEmit`. Docs-only commits
     run neither. `web/` is not gated.
- Install once at the repo root (`prepare` → `husky`) so the hook is
  active. `git commit --no-verify` skips it for a single commit; there
  is no env var to disable it permanently.
- **Agents: commit locally, never push.** `git push` is the maintainer's
  call — stop at the commit and say what was committed.

## CI/CD

- **CI (`./.github/workflows/ci.yml`)** on push to `main`, PRs,
  `workflow_dispatch`, and reusable via `workflow_call` from the
  production deploy. Node 24. Jobs:
  - `backend-quality`: `npx eslint "src/**/*.ts" "test/**/*.ts"
    --max-warnings 0`, `tsc --noEmit`, build.
  - `backend-unit`: Jest unit suite with mocked Prisma (no services).
  - `backend-e2e`: real Postgres 16 + Redis 7 service containers, real
    `AppModule` boot, `prisma migrate deploy` (never `migrate dev`),
    throwaway RSA key generated in a step for Firebase `cert()`,
    10-minute timeout so a hung suite fails fast instead of waiting out
    the job limit.
  - `app-quality`: `tsc --noEmit` + `eslint . --ext .ts,.tsx
    --max-warnings 0`.
  - `web/` is not covered; the app has no test suite, so typecheck+lint
    is its gate.
- **Backend deploy (`./.github/workflows/prod-deploy.yml`)** on push to
  `main` touching `backend/**` or the workflow itself, or manual dispatch
  (`skip_tests` is an emergency hotfix escape hatch). Runs `ci.yml` as the
  gate, then `backend/deploy/deploy.sh`:
  applies Prisma migrations, upserts Secret Manager secrets, deploys
  Cloud Run (`asia-south1`, `nnpu-backend`, max 3 instances, DB pool 5),
  creates/updates Cloud Scheduler jobs, and verifies `/v1/health`.
- **App deploy (`./.github/workflows/app-deploy.yml`)** on any branch
  push touching `app/**` or the workflow (serialized per branch, never
  cancels in-flight). `main` deploys the `production` EAS
  profile/channel/environment; other branches deploy `preview`. It does
  typecheck + lint, syncs Expo Services env vars via
  `.github/actions/sync-expo-env`, materializes Firebase config files,
  then runs Expo's `continuous-deploy-fingerprint` action: if an EAS
  build exists for the current fingerprint it publishes an OTA EAS
  Update; otherwise it starts an Android EAS Build (never auto-submits
  to a store). Build each Android profile once manually before the first
  automated run so EAS credentials exist. Runtime version policy is
  `fingerprint`; `app/fingerprint.config.js` extends `balanced` with
  `ExpoConfigExtraSection` excluding `extra` so runtime-only values do
  not change the runtime version. `eas.json` production uses
  `autoIncrement: true` with `cli.appVersionSource: "remote"`.
- **DB backups are disabled for now:** the old `pg_dump` → R2 workflow is
  parked at `.github/disabled/db-backup.yml` and not loaded by Actions.
  Rely on Neon's built-in instant restore (6h on Free) and manual
  snapshots.
- Repository secrets, Expo environment setup and workflow details are
  documented in `.github/CI.md`.

## Known open items

- **Multi-school scoping is not implemented.** Only `User` and
  `Announcement` carry a `schoolId`; `Section`, `Attendance`, `Invoice`,
  `FeeStructure`, `AcademicCalendarDay` and others are global. A
  cross-school deployment would leak data across tenants — fixing this
  needs a `schoolId` on each of those models plus a migration and a
  backfill, not a query-level filter.
- `web/` is not covered by CI or the pre-commit hook.
- Database backups are parked at `.github/disabled/db-backup.yml` (see
  above).

## Deployment notes

- Backend runs on **Google Cloud Run** (`asia-south1`, service
  `nnpu-backend`, max 3 instances, pg pool max 5). Deploy with
  `./deploy/deploy.sh` from `backend/` or via the production workflow; see
  `backend/deploy/README.md` for first-deploy order, secrets and variables.
- `deploy.sh` runs `npx prisma migrate deploy` **before** the new Cloud
  Run revision starts serving, and aborts if the database's
  `max_connections` cannot cover `DB_POOL_MAX × MAX_INSTANCES`. Container
  startup does not run migrations. Runtime uses Neon pooled
  `DATABASE_URL`; `DIRECT_URL` is migration-only and never set on Cloud
  Run.
- `/v1/health` is public, unauthenticated, unthrottled and does not touch
  Postgres or Redis; use it for the Cloud Run startup probe.
- Cloud Scheduler jobs call `/v1/internal/*` endpoints authenticated with
  OIDC via `SchedulerAuthGuard` (`CRON_AUDIENCE` + `SCHEDULER_SA_EMAIL`);
  they fail closed (503) if misconfigured. Scheduled jobs:
  attendance-seed, attendance-remind, attendance-sms-dispatch,
  attendance-sms-alert-check, announcements-unpin-expired,
  fees-expire-pending, library-expire-holds, library-due-reminders.
- Mail only actually leaves from a real host (Render's free tier blocks
  outbound SMTP); a send failure is reported to the caller, not swallowed.
- Push (FCM) needs a dev client build; does not work in Expo Go.
- Keep dependencies lightweight — the deployment target has a tight
  resource budget (Cloud Run max 3 instances, small DB pool; no
  Puppeteer-style headless processes).
