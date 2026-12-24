# School Management System for nnpu

This file orients an AI coding agent (or a new contributor) to how this
codebase is actually built. It reflects real decisions made during
development — follow these patterns rather than reinventing structure per
file.

## Stack

- **Backend:** NestJS + Prisma + PostgreSQL, deployed on a low-RAM
  Hostinger KVM1 — avoid heavy dependencies (e.g. no Puppeteer-style
  processes; prefer lightweight libraries like `nodemailer` over SMTP).
- **Frontend:** React Native (Expo Router), NativeWind (Tailwind classes),
  TanStack Query, Zod for runtime validation, `expo-secure-store` for
  token storage.
- **Auth:** Self-hosted JWT (`@nestjs/jwt` + `passport-jwt`), bcrypt,
  refresh-token table in Postgres, role-based guards.
- **Push:** Firebase Cloud Messaging via native device tokens (NOT
  Expo's push token/service) — requires a dev client build, does not
  work in Expo Go.
- **Payments:** Razorpay, with both client-verified and server-to-server
  webhook confirmation paths (idempotent via `status: { not: 'Success' }`
  guards).
- **Third-party integration:** Firebase FCM (push) and Razorpay (payments).
  Google Forms/Drive was removed along with the enrollment drive pipeline;
  `src/google/` no longer exists.

## Dependabot

Dependency updates are managed with Dependabot
(`.github/dependabot.yml`). It runs weekly against four npm directories:

- `/` — root workspace (husky, lint-staged, test/typecheck scripts)
- `/backend` — NestJS + Prisma + PostgreSQL
- `/app` — React Native (Expo Router)
- `/web`

Each directory gets up to 10 open pull requests. Review and merge promptly
so stale dependencies don't accumulate.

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
  `@default(uuid())` — this is pre-existing and intentional.
- Every model has `createdAt DateTime @default(now())` and
  `updatedAt DateTime @updatedAt`.
- Relations: named relations (`@relation("SomeName", ...)`) used
  wherever a model has multiple relations to the same target. **Every
  new relation field needs its reverse side declared on the other
  model**, or `prisma generate`/`migrate` fails validation.
- Enums are the source of truth for fixed sets (`Role`, `Stream`,
  `SecondLanguage`, `AssessmentCategory`, etc.) — don't validate these
  as free strings anywhere; DTOs should use `@IsIn([...])` or better,
  import and check against the real enum.
- Composite unique constraints matter — e.g.
  `Section.@@unique([classId, session, academicYearId])` has no `stream`
  in it, so session values must be stream-disambiguated internally
  (e.g. `"SCI-A"` vs `"COM-A"`). Use the shared helpers in
  `common/utils/section-session.util.ts`, never build session values by
  string manipulation at a call site.

## Auth, guards & rate limiting

- **Guards:** `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles('Admin')`
  (or `'Teacher'`, `'Student'`) on every protected route. Public routes
  (e.g. Razorpay webhook) explicitly have no guard and are commented as
  intentionally public.
- **Rate limiting:** `@Throttle({ default: { limit: N, ttl: 60000 } })`
  per-route, tuned to the route's actual risk (mutation endpoints get
  tighter limits than reads).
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

## Mail

- `MailService` wraps `nodemailer` over SMTP. `.send()` for one email;
  `.sendBulk()` for many, with a deliberate delay between sends to avoid
  tripping SMTP rate limits. Gmail SMTP's ~500/day cap is a real
  constraint for bulk sends.
- Two admin mail actions, deliberately different in blast radius:
  `POST /users/:userId/reset-password` mints a new password, bumps
  `tokenVersion` and kills sessions; `POST /users/:userId/send-credentials`
  only restates the authId the account already has (no password write,
  no session revocation). Neither can recover a password — it is a bcrypt
  hash. A user with no email on file is rejected with a 400.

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

## Timezone/date gotchas

- `Week` enum currently has NO `Sunday` (schools don't operate Sundays).
  Code deriving "today" from `new Date().getDay()` must handle the `0`
  (Sunday) case explicitly.
- Cron jobs run hourly and re-check a condition rather than firing once at
  an exact scheduled instant — survives restarts/deploys without missing
  a window, at the cost of imprecise-to-the-minute timing.
- `SCHOOL_TIMEZONE` is Joi-validated against `Intl.DateTimeFormat`. A bad
  zone must fail at boot, not per-request.

## Testing

- Service tests mock `PrismaService` manually (plain Jest mock objects),
  NOT a real test database. `$transaction` is mocked as
  `jest.fn((callback) => callback(tx))` so transactional service code can
  be tested against a mock transaction client.
- Tests asserting on a `create()` call's exact argument shape use exact
  matchers (`toHaveBeenCalledWith`). When a schema field flows into an
  existing `create()` call, update the test in the same change — don't
  loosen the assertion.

## Git hooks & CI

- `.husky/pre-commit` runs `lint-staged` on staged files (eslint --fix
  per package), then the relevant test suite: `backend/**` runs the whole
  Jest suite, `app/**` runs `tsc --noEmit`.
- Install once at the repo root (`prepare` → `husky`) so the hook is
  active. `git commit --no-verify` skips it for a single commit.
- **Agents: commit locally, never push.** `git push` is the maintainer's
  call — stop at the commit and say what was committed.

## Known open items

- Multi-school scoping is not implemented. Only `User` carries a
  `schoolId`; `Section`, `Attendance`, `Invoice`, `AcademicCalendarDay`
  and others are global. A cross-school deployment would leak data across
  tenants — fixing this needs a `schoolId` on each of those models plus a
  migration and a backfill, not a query-level filter.
- No admin-facing endpoint yet to edit an `EnrollmentSubmission`'s fields
  before re-promoting it (the "fix a typo" flow) — only re-triggering
  promotion on the row as-is exists so far.

## Deployment notes

- Runs on a low-RAM Hostinger KVM1. Avoid heavy processes.
- Mail only actually leaves from a real host — Render's free tier blocks
  outbound SMTP, a deployment limitation, not a reason to drop error
  handling (a send failure is reported to the caller).
- Push (FCM) needs a dev client build; does not work in Expo Go.
