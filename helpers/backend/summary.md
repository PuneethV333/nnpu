# Backend summary (derived from source)

A code-level map of the NestJS API in `backend/`: how it boots, how it is
wired, what every route accepts and does, the background jobs, the caching
rules, and the workflows behind each feature. Written from the files in
`backend/src` and `backend/prisma` — where comments and code disagree, the
code wins and the discrepancy is flagged.

---

## 1. Stack and shape

| Piece | What the source shows |
|---|---|
| Framework | NestJS 11 (`@nestjs/common`, `platform-express` adapter) |
| Database | PostgreSQL via Prisma 7 with the `@prisma/adapter-pg` driver adapter |
| Cache / state | Redis via `ioredis` (`REDIS_URL`) |
| Auth | Self-hosted JWT (`@nestjs/jwt`), bcrypt, refresh-token rows in Postgres, `Auth.tokenVersion` |
| Push | `firebase-admin` FCM (`sendEachForMulticast`) |
| Email | `nodemailer` over SMTP |
| Payments | `razorpay` SDK + signed webhooks |
| Validation | `class-validator` / `class-transformer` DTOs; `joi` for env config; `zod` response schemas |
| Logging | `pino` (pretty in dev, JSON in prod) |
| Scheduling | `@nestjs/schedule` (`@Cron`) |
| Rate limiting | `@nestjs/throttler` with the in-memory store |

The app lives in one Nest module (`AppModule`) that imports 20 modules: 15
feature modules (auth, users, sections, attendance, marks, fees, enrollment,
onboarding, calendar, announcement, time-table, notification, dashboard,
combinations, subjects) plus five infrastructure modules (`PrismaModule`,
`RedisModule`, `LoggerModule`, `MailModule`, `FirebaseModule`), alongside
`ConfigModule`, `ThrottlerModule`, `ScheduleModule`. `PrismaModule`,
`RedisModule`, and `LoggerModule` are `@Global()`; `MailModule` and
`FirebaseModule` export their services.

---

## 2. Boot sequence (`src/main.ts`, `src/app.module.ts`)

`bootstrap()` in `main.ts`:

1. Creates the Nest app with `rawBody: true` (needed for Razorpay webhook
   signature verification) and `bufferLogs: true`.
2. Installs `LoggerService` as the Nest logger.
3. `helmet()` — CSP is disabled in dev (`false`), default in production;
   `crossOriginResourcePolicy: same-site`.
4. `compression()`.
5. CORS: `CORS_ORIGINS` is split on `,`, trimmed, filtered. If the list is
   non-empty those origins are allowed with `credentials: true`; if empty the
   origin option is `false` (nothing is reflected). Allowed methods: `GET,
   POST, PATCH, PUT, DELETE`.
6. `app.set('trust proxy', 1)`.
7. Global `AllExceptionsFilter` (below).
8. Global `ValidationPipe({ whitelist: true, transform: true,
   forbidNonWhitelisted: true, transformOptions: { enableImplicitConversion:
   true } })`.
9. URI versioning with `defaultVersion: '1'`. No global prefix is set, so
   **every route in §7 is actually reachable at `/v1<path>`** (e.g.
   `POST /v1/auth/login`). There are no `@Version` or `VERSION_NEUTRAL`
   overrides in the codebase — even health routes are versioned.
10. Swagger is mounted at `/api/docs` only when `NODE_ENV !== 'production'`.
11. `enableShutdownHooks()`, then `app.listen(port, '0.0.0.0')` with `PORT`
    (Joi default 5000).

`AppModule` configures:

- `ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env', validationSchema:
  Joi.object({...}) })` — see §3.
- `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100, blockDuration: 60_000 }])`
  — in-memory storage. Applied globally via `APP_GUARD: ThrottlerGuard`. There
  is **no global `JwtAuthGuard`**; every protected route opts in explicitly.
- `ScheduleModule.forRoot()` for the two cron jobs (§8).
- `process.on('unhandledRejection')` logs; `process.on('uncaughtException')`
  logs and exits 1; `bootstrap()` failure exits 1.

### Health endpoints (`src/app.controller.ts`)

Deliberately unauthenticated and `@SkipThrottle()`:

| Route | Returns |
|---|---|
| `GET /v1` | `'Hello World!'` static string |
| `GET /v1/health` | `{ status: 'ok', uptimeSeconds: Math.floor(process.uptime()) }` — does not touch Postgres or Redis (comments explain a dependency check here would make the platform restart a healthy process during a blip). `@ApiExcludeEndpoint()`. |

---

## 3. Environment contract (`Joi` schema in `app.module.ts`)

Invalid or missing values abort boot. The companion `backend/.env.example`
lists these too.

| Variable | Rule | Used by |
|---|---|---|
| `DATABASE_URL` | required string | `PrismaService` (`PrismaPg` adapter) and `prisma.config.ts` |
| `JWT_SECRET` | required, min length 32 | `AuthModule` `JwtModule.registerAsync` |
| `JWT_ACCESS_EXPIRES_IN` | required string (`ms` syntax, e.g. `15m`) | JWT sign options |
| `PORT` | number, default `5000` | `main.ts` listen |
| `NODE_ENV` | required, exactly one of `development`, `dev`, `test`, `production` | `main.ts` (Swagger/helmet), `LoggerService` (production check) |
| `REDIS_URL` | required string | `RedisModule` ioredis client |
| `FIREBASE_PROJECT_ID` | required | `FirebaseService` `cert()` |
| `FIREBASE_CLIENT_EMAIL` | required | `FirebaseService` |
| `FIREBASE_PRIVATE_KEY` | required | `FirebaseService` — `\n` escapes are converted back to newlines |
| `RAZORPAY_KEY_ID` | required | `RazorpayService` init and payment-order response `key` |
| `RAZORPAY_KEY_SECRET` | required | `RazorpayService` client + signature check |
| `RAZORPAY_WEBHOOK_SECRET` | optional string | webhook HMAC; if absent the webhook route answers 503 |
| `CORS_ORIGINS` | optional comma-separated string | `main.ts` CORS |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | all optional | `MailService` transporter (`SMTP_SECURE === 'true'` enables implicit TLS) |
| `SCHOOL_TIMEZONE` | optional; if present must be a valid IANA zone (validated by constructing `Intl.DateTimeFormat`) | `schoolTimeZone()` in `date.util.ts`; falls back to `Asia/Kolkata` if absent |
| `CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN`, `ACCESS_TOKEN` | optional, **unused** | accepted by Joi, no code reads them (left over from the removed Google integration) |

`LoggerService` is initialized lazily on first log call because reading
`NODE_ENV` at import time happened before `ConfigModule` loaded `.env`.

---

## 4. Cross-cutting request pipeline

### Global exception filter (`common/filters/all-exceptions.filter.ts`)

Catches everything. HTTP exceptions keep their status/message; anything else
becomes `500 'Internal server error'`. 5xx are logged with stack at error; 4xx
at warn. Response body:

```json
{ "statusCode": 500, "message": "...", "path": "/v1/...", "timestamp": "ISO" }
```

### Validation

- DTOs are validated with `class-validator`. Because of `forbidNonWhitelisted`,
  unknown body/query properties are rejected.
- Custom decorators:
  - `IsBoundedId()` — trims strings, rejects blank/whitespace-only, max length
    64. Deliberately not cuid-shaped because seeded ids look like
    `seed-school-nnpu`.
  - `IsDateOnly()` — requires `^\d{4}-\d{2}-\d{2}$` **and** `IsDateString()`.
    `@db.Date` lookups need exact day keys; ISO timestamps would silently match
    no rows.
- `ZodValidationPipe` exists in `common/pipes` but is **not wired to any
  route**; response-type Zod schemas in each module's `types/` are mostly
  compile-time and only `marks.service.ts` calls `.parse()` at runtime
  (`SubjectResultSchema.parse`).

### Throttling

Global default: **100 requests / 60s / route / client IP**, 60s block. The
route-specific `@Throttle()` values are listed with each route in §7. Login
has a second, per-auth-id lockout in `AuthService` (Redis, fail-open) — 5
failures within 300s → 429 for that auth id.

### Guards and decorators

- `JwtAuthGuard` (`auth/guard/jwt-auth.guard.ts`):
  1. Requires `Authorization: Bearer <token>`; else 401.
  2. Verifies JWT (`JWT_SECRET`) → 401 `'Invalid or expired token'`.
  3. Checks `blacklist:<jti>` via `redis.getStrict`. If Redis throws →
     **503** `'Session revocation check unavailable, please retry'` (never
     fails open, and doesn't 401 the user on a cache blip). If key exists →
     401 `'Token has been revoked'`.
  4. Loads `Auth` with `user.isActive` and `tokenVersion`; if the auth row is
     missing, the user inactive, or `payload.tokenVersion !==
     auth.tokenVersion` → 401 `'Token has been revoked'`. A Postgres failure
     here propagates as a 5xx.
  5. Sets `req.user = payload` (payload shape: `{ authId, role, jti, tokenVersion, exp, iat }`).
- `RolesGuard` reads `ROLES_KEY` metadata set by `@Roles(...)`; if none, passes;
  otherwise `requiredRoles.includes(req.user.role)`. Used as
  `@UseGuards(JwtAuthGuard, RolesGuard)`.
- `@CurrentUser()` returns `req.user` typed as `JwtPayload`.
- Roles: `Student`, `Teacher`, `Admin`. There is no `@Public` decorator;
  public routes simply have no guard.

### Redis wrapper (`redis/redis.service.ts`)

Cache methods (`get`, `set`, `incr`, `expire`, `del`, `delMany`, `delPattern`)
all swallow Redis errors (`safe()`) so an outage degrades to cache misses.
`set(key, value, ttl = 3600)` — **default TTL is 1 hour**. `delMany` chunks
keys by 500; `delPattern` uses `SCAN MATCH ... COUNT 100` and counts actual
`DEL`s. `getStrict` is the only throwing read and is used solely by the JWT
guard. The ioredis client is configured with `maxRetriesPerRequest: 3`,
`retryStrategy: min(times*100, 3000)`, and reconnects on `READONLY` errors.

### Date/time helpers (`common/utils/date.util.ts`)

- `schoolTimeZone()` reads `process.env.SCHOOL_TIMEZONE ?? 'Asia/Kolkata'`
  per call.
- `zonedToday()` returns the school's calendar day as UTC midnight — matches
  `@db.Date` columns. Used by attendance seed/reminder, dashboard,
  onboarding, attendance edit window.
- `zonedIsoWeekday()` returns 1=Mon … 7=Sun in the school zone (timetable
  "today").
- `toDayKey()` → `YYYY-MM-DD`.

### Section session helpers (`common/utils/section-session.util.ts`)

`Section` is unique on `[classId, session, academicYearId]` with no stream
column, so `Section.session` stores a stream-prefixed key:

| Helper | Example |
|---|---|
| `SECTION_STREAM_PREFIX` | `Science -> SCI`, `Commerce -> COM` |
| `sectionSessionKey(stream, label)` | `("Science", "A") -> "SCI-A"` |
| `sectionDisplayName(key)` | `"SCI-A" -> "A"` |
| `sectionName(className, key)` | `("1", "SCI-A") -> "1-SCI-A"` — the canonical `Section.name` |
| `authIdSessionSegment(key)` | `"SCI-A" -> "A"`; throws if the plain label is not exactly one character (keeps authIds fixed-width) |

### Section access / integrity (`common/utils/section-students.util.ts`)

- `assertSectionAccess(prisma, sectionId, authId, { allowAnyTeacher? })` →
  returns caller's `userId`. Rejects blank `sectionId` with 400 (Prisma would
  otherwise drop `undefined` from a `where` clause and widen the query).
  Admin passes; Teacher passes if `allowAnyTeacher` (attendance paths), or if
  they are the class teacher or appear in `SectionSubjectTeacher` for any
  subject in the section. Otherwise 403.
- `assertStudentsInSection(prisma, sectionId, studentIds)` — every id must be
  an **active** Student whose `sectionId` matches; throws 400 listing invalid
  ids. Returns the full set of active student ids in the section.
  Used to stop cross-section writes because `Attendance` and `Mark` unique keys
  don't include section.
- `assertNoDuplicateStudents(studentIds)` — rejects duplicates in a batch.
- `getSectionStudentIds(prisma, sectionId)` — active students in a section.

### Other shared utilities

- `DEFAULT_PASSWORD = 'nnpu123'` (`common/utils/default-password.ts`) — used
  for every student and staff account created by onboarding and CSV import.
- `cache-keys.ts` — centralised cache prefixes (see §10).
- `trim-array.util.ts` — `trimEach()` transform for string arrays in DTOs.
- `onboarding/helper/helper.ts` — authId code maps and `extractPuYear()`:
  - `STREAM_CODE`: Science `S`, Commerce `C`
  - `LANG_CODE`: Kannada `K`, Hindi `H`, Sanskrit `S`
  - `COMBO_CODE`: PCMB `B`, PCMC `C`, CEBA `C`, SEBA `S`
  - `extractPuYear(className)` matches the first `1` or `2` in the class name.

---

## 5. Authentication and sessions

### Token model

**Access token** (JWT signed with `JWT_SECRET`):
```
{ authId, role, jti (uuid), tokenVersion }
```
Expires per `JWT_ACCESS_EXPIRES_IN`. There is no separate refresh JWT.

**Refresh token**: opaque string `${tokenId}.${tokenSecret}` where `tokenId`
is a UUID and `tokenSecret` is 64 random bytes hex. Only a bcrypt hash of the
secret is stored in `RefreshToken`, with:
- `authId` (FK to `Auth.authId`), `tokenHash`, `tokenId` (unique),
- `tokenVersion` snapshot, `expiresAt` = now + 30 days (hard-coded).

`Auth.tokenVersion` starts at 0. Any token with a stale `tokenVersion` fails
the guard; refresh tokens are verified against their stored copy and
`auth.tokenVersion`.

### Login (`AuthService.login`)

- `authId` input is trimmed and matched case-insensitively (`findFirst` with
  `mode: 'insensitive'`).
- Per-auth-id lockout in Redis: key `login:fail:<lowercased authId>`. Before
  checking credentials, if count ≥ 5 → 429 `'Too many failed login attempts.
  Try again in a few minutes.'`. Redis errors are logged and ignored (fail
  open). On any failure (missing auth, wrong password, inactive user) the
  counter increments and expires after 300s; on success it is deleted.
  Increment uses `redis.incr` and sets expire when it returns 1.
- Password comparison always runs bcrypt — against `DUMMY_PASSWORD_HASH`
  when the auth row doesn't exist — so timing doesn't reveal valid auth ids.
- All three failure modes return the same 401 `'Invalid auth id or password'`.
- On success issues an access token and a new `RefreshToken` row, returns
  `{ accessToken, refreshToken, user: { id, role } }`.

### Refresh (`AuthService.refresh`)

1. Split token on `.` — must be exactly two parts.
2. Look up `RefreshToken` by `tokenId` including `auth.user`.
3. Verify bcrypt secret, `expiresAt > now`, `refresh.tokenVersion ===
   auth.tokenVersion`, and `auth.user.isActive`. Any failure → 401 `'Invalid
   refresh token'`.
4. In a transaction: `deleteMany({ tokenId })` claims the token; count === 0
   means it was already consumed (concurrent refresh loses) → 401. Inside the
   same transaction it also deletes that auth's expired refresh tokens
   (opportunistic cleanup).
5. Issues a new token pair via `issueTokens()` (no password needed).
   Returns `{ accessToken, refreshToken }`.

### Logout (`POST /auth/logout`)

In a transaction: increment `Auth.tokenVersion`, delete all `RefreshToken` rows
for the auth. Then write `blacklist:<jti> = true` with TTL = remaining token
lifetime (if `exp` is in the future). Cache write failure is logged, not
thrown (durable revocation already happened). Deletes `me:<authId>` cache.
Returns `{ message: 'Logged out successful' }`.

### Change password (`POST /auth/change-password`)

Verifies old password, bcrypt-hashes new one (10 rounds), updates hash and
increments `tokenVersion`, deletes all refresh tokens, clears `me:<authId>`,
then issues and returns a fresh token pair plus `{ message, accessToken,
refreshToken, user: { id, role } }`. (Bumping `tokenVersion` + deleting
refresh rows is what invalidates old sessions.)

### Other behaviour in `AuthService`

- `getMe` — 300s cache at `me:<authId>`; returns
  `{ source: 'redis', data }` on hit or `{ data, source: 'db' }` on miss.
  Profile includes: `id, role, isActive, details{name,profilePic,email},
  school{id,name,+counts for Admin}, section{name,session,class{name},
  classTeacher{details{name}}}, combination{name,stream}, language,
  teachingSubjects[{subject{name}, section{name,class{name}}}] (from
  `SectionSubjectTeacher`), classTeacherOf{name,class{name}}`.
  For an Admin, school counts are live queries over active students/teachers
  in that `schoolId`; `noOfBoys` / `noOfGirls` are always `null` (no gender
  field on `User`).
- `getStudentProfile`, `getTeacherProfile`, `getAdminProfile` exist in the
  service but **no controller route calls them**.
- `getAllStudents(sectionId, authId)` — calls `assertSectionAccess` with
  `allowAnyTeacher: true`, then returns active students of the section as
  `{ name, id }`.

### Staff and student IDs

- **Students** (import and manual create):
  `nnpu<puYear><streamCode><comboCode><joinYear2><langCode><sessionChar><serial:3>`
  — e.g. `nnpu1SB26KA018`. `puYear` from the class name's `1`/`2`;
  `joinYear2` = last two digits of the academic year's `startDate` year;
  `sessionChar` from the section's stored session key via
  `authIdSessionSegment`.
- **Staff** (`createStaffUser`): `nnpu<T|A><yy><serial:3>` where `T` is
  Teacher, `A` is Admin, `yy` is the current calendar year's last two digits.
  Serial comes from `IdSequence` bucket `nnpu-staff-<roleCode>-<yy>`, seeded
  past the highest existing authId with that prefix so seeded rows cannot be
  re-issued.
- Student serials use bucket key
  `nnpu-<puYear>-<streamCode>-<comboCode>-<joinYear2>-<langCode>-<sessionChar>`
  in `IdSequence`, incremented inside the write transaction (rollback un-burns
  the serial).
- All IDs are generated inside transactions; `Auth.authId` is unique.

---

## 6. Data model (`prisma/schema.prisma`)

All models have `createdAt @default(now())` and `updatedAt @updatedAt` except
`Notification` (which has only `createdAt`) and `IdSequence` (only `updatedAt`).
IDs are `cuid()` unless noted.

### Enums

| Enum | Values |
|---|---|
| `Role` | Student, Teacher, Admin |
| `AttendanceStatus` | NotMarked, Present, Absent, Late |
| `DayType` | Working, Holiday, Exam, Event, Weekend |
| `Stream` | Science, Commerce |
| `SecondLanguage` | Kannada, Hindi, Sanskrit |
| `AnnouncementTypes` | Holiday, TimetableUpdate, ResultUpdate, Normal |
| `Week` | MONDAY … SATURDAY (**no Sunday**) |
| `NotificationType` | AttendancePending, AttendanceUpdated, MarksPublished, NewAnnouncement, TimetableUpdated, FeeDue, PaymentSuccessful |
| `Platform` | android, ios |
| `AssessmentCategory` | UnitTest, MidTerm, FinalTheory, FinalPractical, Internal |
| `InvoiceStatus` | Pending, Partial, Paid |
| `PaymentStatus` | Pending, Success, Failed, RefundRequired |
| `PaymentMethod` | RAZORPAY, CASH, UPI, CHEQUE, BANK_TRANSFER |
| `ReportCardStatus` | Pending, Processing, Ready, Failed (model/enum retained, module removed) |

### Models

| Model | Key relations and fields |
|---|---|
| `User` | `id` uuid, `role` (default Student), `isActive` (default true), optional `schoolId`, `sectionId` (relation name `"StudentSection"`), `combinationId`, `language`. Relations: `auth`, `details`, `teachingAssignments` (`SectionSubjectTeacher`), `subjectsTaught` (`TeacherSubject`), `studentAttendances`/`markedAttendances`, `classTeacherOf` (`"ClassTeacherOf"`, at most one), `notifications`, `deviceTokens`, `studentMarks`/`enteredMarks`, `invoices`, `payments`, `reportCards`, `announcements`, `timetableSlots`. |
| `Auth` | `id` cuid, `userId` unique, `authId` unique, `password` (bcrypt), `tokenVersion` default 0, `refreshTokens`. |
| `PersonalDetails` | `userId` unique, `name`, `profilePic`, `email String? @unique` (nullable — NULLs allowed multiple times; `''` is not used because it collides). |
| `School` | `name`, `noOfStudents`, `noOfGirls`, `noOfBoys`, `noOfTeacher` (all seeded/counter defaults; live stats are counted instead), `users`, `announcements`. |
| `AcademicYear` | `label` unique, `startDate`/`endDate` `@db.Date`, `sections`, `feeStructures`, `reportCards`. |
| `Class` | `name` unique, `sections`. |
| `Combination` | `stream`, `code` unique, `idCode`, `name`; `@@unique([stream, idCode])`. `idCode` is what create-student accepts as `subjectCode`. |
| `Section` | `name` (`"<class>-<sessionKey>"`), `classId`, `session` (default `"A"`), `academicYearId`, `classTeacherId String? @unique`; `@@unique([classId, session, academicYearId])`. |
| `Subject` | `name` unique, `hasPractical` default false. |
| `SectionSubject` | `sectionId`, `subjectId`, `@@unique([sectionId, subjectId])`, has `teachers` (`SectionSubjectTeacher`). Many teachers per subject allowed. |
| `SectionSubjectTeacher` | `sectionSubjectId`, `teacherId`, `@@unique([sectionSubjectId, teacherId])`, index on `teacherId`. This is the real per-section assignment table. |
| `TeacherSubject` | `teacherId`, `subjectId`, `@@unique([teacherId, subjectId])`, index on `subjectId`. Subject a teacher teaches as a fact about the teacher (no section). |
| `AcademicCalendarDay` | `date` unique `@db.Date`, `type` DayType, `label String?`, index on `type`. |
| `Attendance` | `studentId`, `sectionId`, `date @db.Date`, `status` default `NotMarked`, `markedById?`, `markedAt?`; `@@unique([studentId, date])`, index `[sectionId, date]`, `[studentId]`. |
| `Notification` | `userId`, `type`, `title`, `body`, `isRead` default false, index `[userId, isRead]`, `createdAt` only. |
| `RefreshToken` | `id` uuid, `tokenId` unique, `tokenHash`, `authId` (references `Auth.authId`), `expiresAt`, `tokenVersion` default 0, index on `authId`. |
| `DeviceToken` | `userId`, `token` unique, `platform` Platform, index on `userId`. |
| `Assessment` | `name`, `category`, `subjectId`, `sectionId`, `maxMarks`, `date? @db.Date`, index `[sectionId, subjectId]`, `marks`. |
| `Mark` | `studentId`, `assessmentId`, `marksObtained` Float, `remarks?`, `enteredById?`; `@@unique([studentId, assessmentId])`, index on `studentId`. |
| `FeeStructure` | `sectionId`, `academicYearId`, `tuitionFee`, `examFee`, `transportFee`, `hostelFee`, `otherFee` (all Int, paise); `@@unique([sectionId, academicYearId])`. |
| `Invoice` | `studentId`, `feeStructureId`, `totalAmount`, `paidAmount` default 0, `status` default Pending, `dueDate @db.Date`, `description?`; `@@unique([studentId, feeStructureId])`. |
| `Payment` | `invoiceId`, `studentId`, `amount`, `refundAmount` default 0, `method`, `status` default Pending, `reference?`, unique nullable `razorpayOrderId`, unique nullable `razorpayPaymentId`, `razorpaySignature?`, `paidAt?`; indexes on `invoiceId`, `studentId`. |
| `Timetable` | `sectionId` unique (relation wrapper for slots). |
| `Period` | `stream`, `order` unique, `startTime`/`endTime` `@db.Time` (wall-clock, no timezone), `isBreak`, `label?`. |
| `TimetableSlot` | `sectionId`, `periodId`, `day` (Week), `language?`, `combinationId?`, `subjectId`, `teacherId?`, optional `timetableId`; index `[sectionId, day, periodId]`. |
| `IdSequence` | `id` (bucket key string, PK), `lastValue` default 0, `updatedAt`. |
| `Announcement` | `title`, `body`, `isPinned` default false, `type` default Normal, `authorId`, optional `schoolId`, optional `sectionId`; indexes `[schoolId, createdAt]`, `[sectionId, createdAt]`. |
| `ReportCard` | `studentId`, `academicYearId`, `status`, `url?`, `failureReason?`, unique `[studentId, academicYearId]` — retained schema, no code uses it. |

### Migrations and seed

`prisma/migrations` contains 17 migrations from `20260716080254_init` through
`20261017140000_teacher_subjects`, including the removal of the Google Forms
tables (`20261006120000_drop_google_forms_enrollment`), Saturday-as-working-day
changes, nullable email, unique pending payment per invoice, payment refund
tracking, stream-prefixed sessions, multi-teacher section subjects, and
`TeacherSubject`.

`prisma.config.ts` loads `dotenv/config`, points at `prisma/schema.prisma` and
`prisma/migrations`, and sets the seed command to `tsx prisma/dummy.ts`. The
seed script builds `PrismaPg` from `process.env.DATABASE_URL`.

---

## 7. Route reference

All paths below are written as `/v1/...` because URI versioning (`defaultVersion:
'1'`) prepends `v1` to every route. Access column shows the guards/roles
applied at route or controller level. Throttle column shows the route's
`@Throttle` (requests per 60s per IP); "default" means the global 100/min.
Protected routes use `JwtAuthGuard` and, where roles are listed,
`RolesGuard` + `@Roles`.

### Auth — `/v1/auth` (`auth.controller.ts`)

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `POST /v1/auth/login` | public, 60/min | body: `authId` string, `password` string min 6 | Login with case-insensitive authId, per-authId lockout, bcrypt check, active-user check. Returns `{ accessToken, refreshToken, user: { id, role } }`. Raw authId is trimmed; only `Auth` values in the DB are canonical. |
| `POST /v1/auth/refresh` | public, 20/min | body: `refreshToken` string (`tokenId.secret`) | Rotates refresh token atomically, issues new pair. Returns `{ accessToken, refreshToken }`. All failures are 401 `'Invalid refresh token'`. |
| `GET /v1/auth/me` | Jwt, default | — | Current profile (cached 300s under `me:<authId>`). See §5. |
| `POST /v1/auth/logout` | Jwt, default | — | Increments `tokenVersion`, deletes refresh tokens, blacklists current `jti` until access token expires, clears me cache. Returns `{ message }`. |
| `POST /v1/auth/change-password` | Jwt, 5/min | body: `oldPassWord` min 6, `newPassWord` min 6 | Verifies old password, updates hash, revokes sessions (`tokenVersion++`, refresh tokens deleted), returns fresh token pair + user. |
| `GET /v1/auth/students-details` | Jwt + Teacher/Admin, default | query: `sectionId` (required, non-empty) | Active students in the section as `[{ id, name }]`. Uses `assertSectionAccess` with `allowAnyTeacher: true` (any teacher can read any section roster). |

### Users — `/v1/users` (`users.controller.ts`)

Admin-only except `me/profile-pic`. This module handles ongoing lifecycle
(create is in onboarding/enrollment).

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `GET /v1/users/teachers` | Admin, default | — | Active teachers `[{ id, name, subjectIds }]` from `User` + `TeacherSubject`, sorted by name. Name can be `null` if no `PersonalDetails`. |
| `PATCH /v1/users/me/profile-pic` | Jwt only (any role), 10/min | body: `url` — exactly `https://res.cloudinary.com/<cloud>/image/upload/...`, max 2048 | Updates caller's `PersonalDetails.profilePic`; 404 if no details row; clears `me:<authId>` and, for Students, the attendance cache. Returns `{ userId, profilePic }`. |
| `POST /v1/users/pass-out` | Admin, 10/min | body: `sections: [{ sectionId }]` (1–50), optional `reason` (max 200, log only), optional `dryRun` boolean | Bulk-deactivates every **active Student** in the listed sections. Auth rows get `tokenVersion++` and refresh tokens deleted in the same transaction. Class teachers attached via `Section.classTeacherId` are reported in `classTeachersUntouched` and not touched. Students keep `sectionId` (history preserved); every roster query filters `isActive: true`. Clears `me:*` keys via `delMany` and attendance cache. `dryRun` returns the plan without writes. |
| `POST /v1/users/:userId/deactivate` | Admin, 30/min | param `userId` | Sets `isActive: false` (idempotent with `unchanged: true`); blocks self-deactivation and deactivation of the last active Admin (409); revokes sessions; clears `me:<authId>` and attendance cache for Students. |
| `POST /v1/users/:userId/activate` | Admin, 30/min | param `userId` | Sets `isActive: true` (idempotent with `unchanged: true`); clears caches. |
| `POST /v1/users/:userId/transfer` | Admin, 30/min | param `userId`; body `sectionId` | Moves an **active Student** to another existing section. Rejects non-students, inactive students, same-section target, missing section. Updates `User.sectionId`; invalidates `me:<authId>`, `attendance:roster:*`, `sections:teacher:*` (best-effort). Returns `{ studentId, fromSectionId, toSectionId, name }`. |
| `POST /v1/users/:userId/reset-password` | Admin, 10/min | param `userId` | Requires `Auth` row and email on `PersonalDetails`. Generates an 8-char hex temp password (`randomBytes(4)`), **emails it before committing**, then updates the bcrypt hash, increments `tokenVersion`, deletes refresh tokens, and clears `me:<authId>`. If SMTP fails the password is left unchanged (503 `'Could not send the temporary password...'`). The password is never returned in the response (`{ userId, authId, emailedTo }`) — the admin never learns it; it exists only in the email and hash. |
| `POST /v1/users/:userId/send-credentials` | Admin, 10/min | param `userId` | Requires active user, `Auth` row, and email. Emails the existing authId and states the default password (`nnpu123`) with a caveat that it may have been changed. Does **not** alter password or sessions. |

### Sections — `/v1/sections` (`sections.controller.ts`)

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `GET /v1/sections/mine` | Teacher, default | — | Sections the caller is class teacher of, or teaches a subject in (via `SectionSubjectTeacher`). Cached per user 300s under `sections:teacher:<userId>`. Returns `[{ id, name, session, className, academicYearLabel, academicYearStart, academicYearId, isClassTeacher }]`. |
| `GET /v1/sections` | Teacher/Admin, default | — | All sections ordered by academic year start desc, class name, section name. Cached 300s under `sections:all`; `isClassTeacher` is `false` for everyone in this view. |
| `GET /v1/sections/:sectionId/assignments` | Admin, default | param `sectionId` | Class teacher + each subject's teachers `[{ sectionId, sectionName, session, classTeacher, subjects: [{ subjectId, subjectName, hasPractical, teachers: [{id,name}] }] }]`. |
| `PATCH /v1/sections/:sectionId/class-teacher` | Admin, 20/min | param `sectionId`; body `teacherId` (`string \| null`; null unassigns) | Assigns or clears class teacher. Validates teacher exists, active, role Teacher. `Section.classTeacherId` is unique → assigning a teacher already assigned elsewhere returns 409. Clears `sections:*` caches. |
| `POST /v1/sections/:sectionId/subjects` | Admin, 20/min | param `sectionId`; body `assignments: [{ subjectId, teacherIds: string[] }]` (1+, max 20 per list) | For each subject: upserts `SectionSubject(sectionId, subjectId)` and **replaces** its `SectionSubjectTeacher` rows with the given teacher set (empty allowed = unstaffed). Rejects duplicate subjects, unknown subjects, non-Teacher/inactive ids. Runs in one transaction; invalidates affected teachers' section caches; returns the assignments view. |

### Attendance — `/v1/attendance` (`attendance.controller.ts`)

All routes protected; attendance treats **any Teacher** as allowed for any
section (`assertSectionAccess(..., { allowAnyTeacher: true })`) — students are
never allowed.

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `GET /v1/attendance/get-me` | Jwt (any role), 60/min | query `from`, `to` (ISO date strings) | Caller's own attendance rows between dates, ordered date desc. Cached 300s under `attendance:user:<authId>:<from>:<to>`. Returns `{ data, source: 'db'\|'redis' }`. |
| `GET /v1/attendance/summary` | Jwt, 60/min | query `from`, `to` | Aggregates caller's attendance by status plus working-day count from `AcademicCalendarDay`. If `to` is in the future, working days only count up to `zonedToday()`. `percentage = (Present + Late) / workingDays * 100` (0 if no working days). Response `{ from, to, workingDays, present, absent, late, notMarked, percentage }` with `source`. Cached 300s under `attendance:summary:<authId>:<from>:<to>`. |
| `GET /v1/attendance/roster` | Teacher/Admin, 60/min | query `sectionId` (required), `date` (`YYYY-MM-DD`) | For a Working calendar day only (400 otherwise). Ensures an `Attendance` row for every active student on that date: first re-points existing rows for those students on that date to this section (handles transfers in), then `createMany` with `skipDuplicates`. Returns rows joined with student `name`/`profilePic`, ordered by student name. Cached 300s under `attendance:roster:<sectionId>:<date>`. |
| `POST /v1/attendance/mark` | Teacher/Admin, 10/min | body `sectionId`, `date` (date string), `entries: [{ studentId, status: Present\|Absent\|Late }]` (min 1) | Validates `NotMarked` never arrives, date is Working, date is within edit window (today or yesterday; future → 400, older → 403 `'Attendance for ... is locked'`), no duplicate students, every entry is an active student of the section, and the submission includes **every** active student of the section (omitted → 400). Bulk writes in at most 4 statements in one transaction (30s timeout): per status, `updateMany` for existing stamped rows, separate `updateMany` to stamp `markedAt` on existing unstamped cron rows, then `createMany` for missing rows with `skipDuplicates`. Sets `sectionId` on update (row can belong to a student who transferred). Clears `attendance:*` pattern. Returns `{ message }`. |
| `GET /v1/attendance/status` | Teacher/Admin, 60/min | query `sectionId`, `date` | Requires Working day. `isMarked` = section has ≥1 active student and every active student has a row with status ≠ `NotMarked`. `isLocked` = !`attendanceEditWindow(date).editable` (same helper as mark). `markedAt` = earliest non-null `markedAt` among current students' rows. |

Edit window (`attendance/utils/edit-window.util.ts`): **1 grace day**
(`ATTENDANCE_EDIT_GRACE_DAYS = 1`), so today and yesterday are editable;
future is not; anything older is locked. Both read and write paths call the
same `attendanceEditWindow()`.

### Marks — `/v1/marks` (`marks.controller.ts`)

Teacher authorization is membership in `SectionSubjectTeacher` for
`(sectionId, subjectId)` (or for any subject in the section for subject-less
reads). Admin bypasses. Students never pass teacher checks; their own reads
are separate routes.

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `POST /v1/marks/assessment` | Teacher/Admin, 20/min | body `name`, `category` (AssessmentCategory), `subjectId`, `sectionId`, `maxMarks` int ≥1, optional `date` | Teacher must be assigned to that subject in that section. Subject must exist; `FinalPractical` requires `Subject.hasPractical`. Creates `Assessment`. |
| `GET /v1/marks/assessment` | Teacher/Admin, 60/min | query `sectionId` (required), optional `subjectId` | With `subjectId`: requires assignment to that subject+section. Without: requires any assignment in the section. Returns assessments ordered by `createdAt` asc. |
| `POST /v1/marks/enter` | Teacher/Admin, 10/min | body `assessmentId`, `entries: [{ studentId, marksObtained ≥ 0, remarks? }]` (min 1) | Looks up assessment (404→400 if missing), requires assignment to its section+subject, rejects any entry over `maxMarks`, duplicate students, or students not active in the assessment's section. Upserts `Mark` per student in one `$transaction`; sets `enteredById`. Returns `{ message }`. |
| `GET /v1/marks/me` | Jwt (any role), 60/min | query optional `subjectId` | Marks for the caller's own `userId`, optionally filtered by subject, including assessment + subject, newest assessment first. |
| `GET /v1/marks/assessment/:assessmentId/marks` | Jwt (`JwtAuthGuard` only; service enforces), 30/min | param `assessmentId` | Returns raw `Mark` rows for the assessment after checking caller is assigned teacher for the assessment's section+subject (or Admin). 404 if assessment missing. |
| `GET /v1/marks/report/:studentId/:subjectId` | Jwt (service-enforced), 30/min | params `studentId`, `subjectId` | Students may read only their own (`role === 'Student' && userId === studentId`). Teachers must teach that subject in the student's **current** section (the section is read from the student row, not the caller). Admin passes. Aggregates marks from `FinalTheory`, `FinalPractical`, `Internal` categories into `{ studentId, subjectId, total, maxTotal, percentage, breakdown[] }`, validated through Zod `SubjectResultSchema`. |
| `GET /v1/marks/pending` | Jwt + Student, 30/min | — | Assessments in the student's section that have no `Mark` row for the student. Returns `[{ id, name, category, subjectName }]`. Empty if the student has no section. |
| `GET /v1/marks/my-subjects` | Teacher/Admin, default | query `sectionId` (required) | Subjects in the section; a Teacher sees only subjects they are assigned to (`SectionSubjectTeacher`), an Admin sees all. Returns `[{ id, name, hasPractical }]`. |

### Fees — `/v1/fees` (`fees.controller.ts`)

All monetary values are **paise integers**. `FeesService.creditInvoice` is the
single statement that updates `paidAmount` and derives `status`
(`Paid` when paid ≥ total, `Partial` when > 0, else `Pending`) under a row
lock.

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `POST /v1/fees/structure` | Admin, 20/min | body `sectionId`, `academicYearId`, `tuitionFee` ≥0, optional `examFee`, `transportFee`, `hostelFee`, `otherFee` ≥0 | Creates fee structure; 409 if one already exists for the section+academic year. |
| `GET /v1/fees/structure` | Admin/Teacher, default | query `sectionId`, `academicYearId` | Returns structure; teacher must pass `assertSectionAccess` (class teacher or teaches a subject in that section). 404 if absent. |
| `PATCH /v1/fees/structure/:id` | Admin, 20/min | param `id`; body any subset of the fee amounts (sectionId/academicYearId not editable) | Updates structure only if it has **zero invoices**; otherwise 400 telling the admin to create a new structure. |
| `POST /v1/fees/invoices/generate` | Admin, 5/min | body `feeStructureId`, `dueDate`, optional `description` | Total = sum of all fee fields. For every active student in the structure's section not already invoiced against this structure, creates an `Invoice`. `createMany`, catches P2002 as 409. Returns `{ message, created, skipped }`. |
| `GET /v1/fees/invoices/me` | Jwt, default | — | Caller's own invoices with fee breakdown and payment history (`StudentInvoice` shape, computed `balanceAmount`). No ownership check needed — resolves own `userId`. |
| `GET /v1/fees/invoices/student/:studentId` | Admin, default | param `studentId` | Invoices for the given student. |
| `GET /v1/fees/invoices/:id` | Jwt (owner or Admin), default | param `id` | Single invoice with fee structure, payments, student. 403 if neither owner nor Admin. |
| `POST /v1/fees/invoices/:id/payment-order` | Jwt (owner or Admin), default | param `id` | Creates/reuses a Razorpay order for the outstanding balance. Row-locks invoice (`SELECT ... FOR UPDATE`), reuses open `Pending` Razorpay order with matching amount, revives matching `Failed` order (status back to `Pending`), otherwise reserves a `Pending` Payment row then calls Razorpay `orders.create` (receipt `inv_<invoiceId>`). On 4xx from Razorpay marks reservation `Failed`; on uncertain/5xx leaves it Pending. Returns `{ orderId, amount, currency: 'INR', key }`. |
| `POST /v1/fees/invoices/:id/manual-payment` | Admin, 20/min | param `id`; body `method` in CASH\|UPI\|CHEQUE\|BANK_TRANSFER, optional `amount` int ≥1, optional `reference` (≤120) | Locks invoice. Refuses already-paid (409) or overpayment (400). `amount` defaults to outstanding balance. Creates a `Payment` with `status: Success` and `paidAt: now`, and credits invoice in same transaction. Returns `{ paymentId, invoiceId, method, amount, totalAmount, paidAmount, balanceAmount }`. |
| `POST /v1/fees/payments/verify` | Jwt, 10/min | body `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` | Verifies HMAC-SHA256 of `order_id|payment_id` with `RAZORPAY_KEY_SECRET` (timing-safe). Fetches payment from Razorpay, checks order matches, currency INR, positive safe-integer amount. If status is `authorized` but not captured, calls Razorpay capture (re-reads if capture raced). Then `confirmPayment` locks invoice, claims `Payment` (only from Pending/Failed), credits at most the remaining balance, flags `RefundRequired` with `refundAmount` for any excess. Idempotent on already Success/RefundRequired. |
| `POST /v1/fees/webhook/razorpay` | **public** (no guard), `@SkipThrottle()` | raw body + header `x-razorpay-signature` (64 hex on HMAC-SHA256 of raw body with `RAZORPAY_WEBHOOK_SECRET`, timing-safe) | 503 if webhook secret not configured; 400 on missing/invalid signature or malformed payload. `payment.failed` → logs and returns received (order left open for retry). `payment.captured` → confirms. `payment.authorized` → captures first (with race re-read) then confirms. Unknown events → `{ received: true }`. Missing local payment record → logs and still returns `{ received: true }`. Any thrown error yields non-2xx so Razorpay retries. |

### Enrollment — `/v1/enrollment` (`enrollment.controller.ts`)

Controller-level `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles('Admin')`.

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `POST /v1/enrollment/students/import` | Admin, 10/min | multipart: `file` (CSV, ≤1MB, field `file`), `sectionId`, `year` int 2000–2100 (coerced from string) | Imports a CSV roster into one section. See flow below. Returns `{ created: [{ name, email, authId }], skipped: [{ line, name, reason }], emailed, emailFailed }`. |
| `POST /v1/enrollment/promote-2nd-puc` | Admin, 5/min | body `sections: [{sectionId}]` (1–20), optional `targetAcademicYearId`, optional `dryRun` | Promotes active students from 1st-PUC sections to 2nd-PUC sections in the next academic year. See flow below. |

**CSV import flow (`EnrollmentService.importStudentsFromCsv` + `parse-student-csv.ts`):**

1. Resolve section by `dto.sectionId` including class + academic year; reject if
   the section's academic year's `startDate.getFullYear()` ≠ `dto.year`
   (`year` is an assertion, not a filter).
2. Parse CSV: required headers `name,email,stream,combination,language`
   (case-insensitive header; UTF-8 BOM stripped; quoted fields and `""` escapes
   handled). Blank lines skipped but original line numbers retained. Per row:
   name/email required, email permissive regex, duplicate email within file
   rejected, stream matched case-insensitively (`Science`/`Commerce`), language
   matched case-insensitively (`Kannada`/`Hindi`/`Sanskrit`), combination
   uppercased.
3. Rows with no usable rows (or all rejected) → 400 with up to 10 error lines.
4. Derive from the **section**: stream prefix → stream; combination catalogue is
   queried only for that section's stream (`Combination @@unique([stream,
   idCode])`). Rows whose own stream differs from the section's are skipped
   with a reason; rows whose `combination` code isn't found for the stream are
   skipped (special message if the code belongs to the other stream).
5. If no importable rows → 400. Pre-check `PersonalDetails.email` in existing
   users; any collision aborts the whole request (400 listing the emails).
6. Hash `DEFAULT_PASSWORD` once, then inside a single `$transaction`, for each
   row: increment `IdSequence` bucket for
   `nnpu-{puYear}-{streamCode}-{comboCode}-{joinYear2}-{langCode}-{sessionChar}`
   → build authId → create `User` (role Student, section, combination,
   language) with nested `PersonalDetails` (name, email, profilePic `''`) and
   nested `Auth` (authId, hashed password). Any error rolls back everything
   (including sequence bumps) and returns 400 `'Import failed and nothing was
   saved: ...'`.
7. Clear `attendance:*` cache.
8. Email credentials to each created student via `MailService.sendBulk`
   (subject `'Your NNPU portal login details'`, login ID + `nnpu123`).
   Email failures are counted (`emailFailed`) and never roll back accounts.
   `emailed` = successfully sent.

**Promotion flow (`PromotionService.promoteTo2ndPuc`):**

1. Find `Class` with `name: '2'` — 400 if missing.
2. Load all requested sections with class + academicYear. All ids must exist
   (404 listing missing).
3. Every source must be class `'1'` (400 otherwise).
4. All sources must share one `academicYearId` (400 otherwise).
5. Resolve target academic year:
   - explicit `targetAcademicYearId` → must exist;
   - otherwise derive from source year by adding 1 year to `startDate` and
     `endDate`, label `${startYear}-${endYear2digit}`; find existing by matching
     label **or** `startDate`; if not found, create it only when not a dry run.
6. Load all students in source sections (including inactive). Active students
   are movable; inactive are reported in `skipped` with reason. Target section
   name is `2-<source.session>`; target lookup is `[classId=classTwo,
   session=source.session, targetYear]`.
7. `dryRun`: does not write; fills target section id with existing id or
   `'(would be created)'`, target academic year label with derived label or
   `'(would be created)'` id if missing. Returns result.
8. Real run inside `$transaction`: for each plan, find or create target section
   (same `session` key, name `2-<sessionKey>`), then `user.updateMany` moving
   active ids where `sectionId === source.id` (scoped to source so a student
   moved during the run isn't swept). **authIds, passwords, combinations,
   languages are untouched.** Deactivated students stay in 1st PUC. Clears
   `attendance:*` cache. Returns `{ dryRun, targetAcademicYearId,
   targetAcademicYearLabel, moved, sections: [{ sourceSectionId, sourceName,
   targetSectionId, targetName, targetCreated, studentsToMove, skipped[] }] }`.

### Onboarding — `/v1/onboarding` (`onboarding.controller.ts`)

Every route is Admin-only (`JwtAuthGuard, RolesGuard`, `@Roles('Admin')`).
All default throttle.

| Route | Input | What it does |
|---|---|---|
| `POST /v1/onboarding/create-school` | body `name` | Creates `School`. |
| `POST /v1/onboarding/create-student` | body `name`, optional `profilePic`, `schoolId`, `classYear` (`'1'`/`'2'`), `subjectCode`, `language` (Kannada\|Hindi\|Sanskrit), `session` (display label), `stream` | Single-student account creation. Looks up `Class` by `name = classYear`; finds the `AcademicYear` where `startDate <= zonedToday() <= endDate` (404 if none); computes `sessionKey = sectionSessionKey(stream, session)` and finds section by `[classId, sessionKey, academicYearId]`. Finds `Combination` by `[idCode = subjectCode, stream]`, returning a specific error if the code exists only in the other stream. Generates authId (same formula as CSV import) via `IdSequence`, hashes `nnpu123`, creates `User + Auth + PersonalDetails` (email `null`, profilePic `dto.profilePic ?? ''`) in a transaction. Returns `{ userId, authId }`. **No email sent.** |
| `POST /v1/onboarding/create-teacher` | body `name`, optional `profilePic`, `email` (required valid email, ≤120), `subjectIds` (required array, ≤30, trimmed), `schoolId` | Staff creation with role Teacher and role code `T`. Pre-checks email uniqueness on `PersonalDetails` (409) and that all `subjectIds` exist (400) before any write. In a transaction: authId from staff bucket seeded past the highest existing `nnpuT<yy>…` authId; creates `User + Auth (DEFAULT_PASSWORD) + PersonalDetails(email)` + `TeacherSubject` rows. After commit emails credentials (login ID + `nnpu123`). Email failure does not roll back; returns `{ userId, authId, emailedTo, emailSent }`. |
| `POST /v1/onboarding/create-sections-bulk` | body `classYear` (`'1'`/`'2'`), `academicYearId`, `sessions: string[]` (min 1), `stream` | Looks up class + academic year. For each session label sequentially creates `Section` with `session = sectionSessionKey(stream, label)`, `name = sectionName(class.name, key)`; duplicate (P2002) is skipped rather than failing the batch. Returns `{ message, created[], skipped[] }`. |
| `POST /v1/onboarding/create-admin` | body `name`, optional `profilePic`, `schoolId` | Same staff path as teacher with role code `A`, no email or subjects. Returns `{ userId, authId, emailedTo: null, emailSent: false }`. |
| `POST /v1/onboarding/create-academic-year` | body `label`, `startDate`, `endDate` | 409 if `startDate >= endDate`; creates `AcademicYear`; duplicate label (P2002) → 409. |
| `POST /v1/onboarding/create-section` | body `classYear`, `session`, `stream`, `academicYearId` | Validates class and academic year exist; creates one section with stream-prefixed session key and `name`; duplicate → 409. |

### Calendar — `/v1/calendar` (`calendar.controller.ts`)

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `POST /v1/calendar/generate` | Admin, 5/min | body `year` int 2000–2100, `overrides: [{ date, type, label? }]` | For every day of `year` computes type: explicit override → existing row's stored type → default (`Weekend` only if UTC day is Sunday, otherwise `Working`). Preserves manually curated rows when regenerating. Bulk upserts all 365/366 rows in a transaction (`update: { type, label }`). Clears calendar range cache. Returns `{ message, totalDays }`. |
| `GET /v1/calendar` | Jwt, 60/min | query `from`, `to` (`YYYY-MM-DD`) | Rejects range > 732 days (both required date-only). Cached under `calendar:range:v2:<from>:<to>` (default 3600s TTL) returning `{ data, source }`, ordered by date asc. |
| `POST /v1/calendar/day/:date/override` | Admin, 20/min | param `date` (`YYYY-MM-DD`); body `type` (DayType), optional `label` | Upserts a single day, clears `calendar:range:v2:*` cache. Returns the row. |

### Announcements — `/v1/announcement` (`announcement.controller.ts`)

Audience model (`AnnouncementAudience`): `Global` → `schoolId: null, sectionId:
null`; `School` → author's `schoolId`, `sectionId: null`; `Section` →
`schoolId: null`, `sectionId` required (section must exist). Note `Section` has
no `schoolId`, so a section announcement is not tied to a school.

Read visibility (`resolveAudience` / `audienceWhere`):
- Admin: sees announcements where `schoolId` is null or equals their own
  schoolId (all sections).
- Teacher: sees `schoolId` null or own school, AND (`sectionId` null or in the
  set of sections they teach via `SectionSubjectTeacher`).
- Student: same, with sectionIds = their own `sectionId` (or none).
- `schoolId: null` is treated as global.

Caching is audience-scoped with a SHA-1 tag of
`<schoolId|none>|<sorted sectionIds|all|none>` (16 hex chars).

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `GET /v1/announcement/latest` | Jwt, default | — | Up to 5 visible announcements ordered `isPinned desc, createdAt desc`. Cached at `announcements:latest:<tag>` (3600s default). Returns author details `{ name, profilePic, title, body, type, id }` with `{ data, source }`. |
| `POST /v1/announcement` | Admin, 20/min | body `title` 1–200, `body` 1–5000, `type` (AnnouncementTypes), optional `isPinned` boolean, `audience` (Global\|School\|Section), optional `sectionId` (required if audience Section) | Resolves target from audience; creates announcement. Clears both announcement cache families. Returns mapped item. |
| `GET /v1/announcement/all` | Jwt, default | query `page` ≥1, `pageSize` 1–100 (ints) | Paginated visible announcements (`isPinned desc, createdAt desc`). Cache key `announcement:<page>:<pageSize>:<tag>` (3600s). |
| `GET /v1/announcement/:id` | Jwt, default | param `id` | Audience-filtered lookup (`findFirst` with audience where); 404 if not visible. Cache `announcement:details:<id>:<tag>`. Declared after `all` so literal path wins. |
| `PATCH /v1/announcement/:id` | Admin, 20/min | param `id`; body any subset of create DTO | Author may always edit their own; otherwise caller must be Admin and (announcement.schoolId is null or equals caller's schoolId). Only retargets if `audience` is supplied (then `sectionId` honored); supplying `sectionId` without `audience` → 400. Clears caches. |
| `DELETE /v1/announcement/:id` | Admin, default | param `id` | Same manage check, deletes row, clears caches. Returns `{ deleted: true, id }` (HTTP 200, not 204, so body is kept). |

### Timetable — `/v1/time-table` (`time-table.controller.ts`)

Both routes `JwtAuthGuard` only (any role), default throttle.

| Route | Input | What it does |
|---|---|---|
| `GET /v1/time-table` | — | Weekly timetable for the caller. Student: uses their `sectionId` + `combinationId` → combination's `stream` → `Period`s for that stream, slots in their section; options filtered to slots with no combination or their own combination; default teacher per subject taken from `SectionSubjectTeacher` names alphabetically. Teacher: slots where `teacherId = user.id` or (`teacherId` null and the teacher is in that section's `SectionSubjectTeacher` for the slot's subject); only periods with slots are returned; `section` populated with section name. `Teacher` is determined by `role === 'Teacher'`; Admin/Student fall into the student path, and an Admin has no `sectionId` → 404 `'user has no associated section'`. Period times formatted as `HH:MM` from the UTC slice of the `@db.Time` value. |
| `GET /v1/time-table/todays` | — | Returns the current day's entry from the weekly timetable, or `null` on Sunday (`Week` has no Sunday; weekday computed with `zonedIsoWeekday()`). |

### Notifications — `/v1/notification` (`notification.controller.ts`)

Controller-level `@UseGuards(JwtAuthGuard)`.

| Route | Access / Throttle | Input | What it does |
|---|---|---|---|
| `GET /v1/notification` | Jwt, 60/min | — | Last 50 notifications for caller, newest first. |
| `PATCH /v1/notification/:id/read` | Jwt, 60/min | param `id` | `updateMany({ id, userId: caller })` → `isRead: true` (no error if not owned; returns count). |
| `POST /v1/notification/register-device` | Jwt, 10/min | body `token` string, `platform` `android` \| `ios` | Upserts `DeviceToken` by token, reassigning it to the caller if it already exists. Returns the row. |

### Dashboard — `/v1/dashboard` (`dashboard.controller.ts`)

| Route | Access / Throttle | What it does |
|---|---|---|
| `GET /v1/dashboard/admin` | Admin, 30/min | **Uncached** aggregate for `zonedToday()`: `today { date, type, label }` from calendar; `attendanceToday { totalStudents (active students with a section), marked (Attendance rows today with status != NotMarked), percentage }`; `totalTeachers` (active teachers); `fees { pendingInvoices (status != Paid), amountPending (sum(totalAmount - paidAmount)) }`; `upcomingEvents` (next 5 non-Working calendar days after today). Comment in source says it is intentionally uncached and a spec asserts that. |

### Reference data

| Route | Access / Throttle | What it does |
|---|---|---|
| `GET /v1/combinations` | Teacher/Admin, default | All `Combination` rows `{ id, stream, code, idCode, name }` ordered by stream, code. Uncached. |
| `GET /v1/subjects` | Teacher/Admin, default | All `Subject` rows `{ id, name, hasPractical }` ordered by name. Uncached. |

---

## 8. Background jobs (`@nestjs/schedule`)

| Job | Schedule | What it does |
|---|---|---|
| `AttendanceService.seedDailyAttendance` | `@Cron(CronExpression.EVERY_DAY_AT_6AM, { timeZone: schoolTimeZone() })` | Computes `today = zonedToday()`. Skips unless an `AcademicCalendarDay` for today exists and is `Working`. Loads all active Students with a section and `createMany` an `Attendance` row per student for today with `skipDuplicates` (status defaults to `NotMarked`, `markedAt` null). |
| `AttendanceReminderService.remindPendingAttendance` | `@Cron('30 9 * * 1-6', { timeZone: schoolTimeZone() })` | Mon–Sat 09:30 school time. On working days only. Finds sections with a class teacher and groups marked attendance today by section (`status != NotMarked`). Sections where marked count < active student count are "pending". For each pending section, creates a `Notification` for the class teacher (`type: AttendancePending`, title `'Attendance not taken'`, body `'Attendance for <section> hasn't been marked yet.'`) and sends an FCM push to all that teacher's `DeviceToken`s via `FirebaseService.sendPush`. Tokens FCM reports as permanently invalid are deleted with `deleteMany`. |

Both jobs use `zonedToday()` / explicit `timeZone`, so their concept of "today"
matches the `@db.Date` rows. `AttendanceModule` registers both providers.

Other scheduled/opportunistic cleanup: `AuthService.refresh` deletes expired
refresh tokens for that auth inside its transaction.

---

## 9. External integrations

### Mail (`mail/mail.service.ts`)

- Constructs a `nodemailer` transport in `onModuleInit()` from `SMTP_*` env
  vars. `secure` is `SMTP_SECURE === 'true'`; timeouts: connection 60s,
  greeting 30s, socket 60s.
- `send(input)` sends `from: SMTP_FROM`, text + optional html; logs and rethrows
  failures.
- `sendBulk(inputs, delayMs = 500, budgetMs = 300_000)`: sequential loop under a
  shared wall-clock budget. Between sends waits `delayMs`. If the budget is
  exhausted, remaining recipients are counted as failed without attempting.
  Failures are counted and swallowed. Returns `{ sent, failed }`.
- Current callers: enrollment import (bulk credential emails), onboarding
  teacher create (single credential email), users reset-password and
  send-credentials (single emails).

### Firebase (`firebase/firebase.service.ts`)

- Initializes the default app in `onModuleInit()` if `getApps().length === 0`,
  using `cert({ projectId, clientEmail, privateKey })` with `\\n` replaced by
  real newlines.
- `sendPush(tokens, title, body)` chunks tokens into batches of 500, calls
  `getMessaging().sendEachForMulticast({ tokens, notification: { title, body } })`.
  Tokens whose error code is one of `messaging/registration-token-not-registered`,
  `messaging/invalid-registration-token`, `messaging/invalid-argument` are
  returned in `invalidTokens`; all other per-token errors are counted as
  transient failures and the token is **kept** (logged). Returns
  `{ successCount, invalidTokens }`. Only the reminder job consumes it.

### Razorpay (`fees/razorpay.service.ts`)

- Initialized with `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`.
- `createOrder(amountInPaise, receipt, currency INR)`.
- `fetchPayment(paymentId)`, `capturePayment(paymentId, amountInPaise)` (full
  capture at authorised amount; Razorpay rejects partial captures here).
- `verifyPaymentSignature(orderId, paymentId, signature)` — checks signature is
  64 hex characters, computes HMAC-SHA256 with `RAZORPAY_KEY_SECRET` over
  `${orderId}|${paymentId}`, compares timing-safe. Returns `false` if secret
  missing or signature invalid.

### Cloudinary (frontend upload)

No server-side upload handling. `PATCH /v1/users/me/profile-pic` only accepts a
Cloudinary image delivery URL pinned to `https://res.cloudinary.com/<cloud>/image/upload/...`
(the DTO regex); the app uploads directly and sends the URL.

---

## 10. Caching and invalidation map

All cache operations go through `RedisService` (fail-soft except
`getStrict` used by the JWT guard). Default TTL when caller omits it is 3600s.

| Key | TTL | Written by | Cleared by |
|---|---|---|---|
| `me:<authId>` | 300s | `AuthService.getMe` | logout, change-password, profile-pic update, setActive, pass-out (delMany), transfer, reset-password |
| `attendance:user:<authId>:<from>:<to>` | 300s | `AttendanceService.getMy` | `attendance:*` pattern on mark, import, pass-out, transfer (roster only), profile-pic (student) |
| `attendance:summary:<authId>:<from>:<to>` | 300s | `mySummary` | same `attendance:*` clear |
| `attendance:roster:<sectionId>:<date>` | 300s | `getRoster` | same `attendance:*` clear |
| `calendar:range:v2:<from>:<to>` | 3600s (default) | `CalendarService.getRange` | `calendar:range:v2:*` on `generateYear` / `overrideDay` |
| `announcements:latest:<audienceTag>` | 3600s (default) | `AnnouncementService.findLatest` | `announcements:*` on create/update/delete |
| `announcement:<page>:<pageSize>:<audienceTag>` | 3600s (default) | `findAll` | `announcement:*` on create/update/delete |
| `announcement:details:<id>:<audienceTag>` | 3600s (default) | `details` | `announcement:*` on create/update/delete |
| `sections:teacher:<userId>` | 300s | `SectionsService.getMySections` | `sections:teacher:*` on setClassTeacher / assignSubjects; transfer |
| `sections:all` | 300s | `getAllSections` | `sections:all` on assignment changes |
| `blacklist:<jti>` | remaining access-token life | `AuthService.logOut` | expires |
| `login:fail:<lowerAuthId>` | 300s | `AuthService.recordLoginFailure` | `clearLoginFailures` on success; expires |

Deliberately **not cached**: `DashboardService.getAdminDashboard` (10 write
paths could not reliably invalidate it; comments and spec assert it stays
uncached), `CombinationsService`, `SubjectsService`, and the
`Me`-independent reads. Note `AnnouncementService` uses `redis.set(key, value)`
without a TTL argument, hence the 3600s default.

Cache writes for invalidation are best-effort; failures are logged and never
fail the write that triggered them.

---

## 11. Response conventions and error handling

- No response envelope is applied globally. Services return plain objects or
  `{ data, source }` where cached reads explicitly expose the cache source
  (`getMe`, attendance reads, calendar range, announcements). Some endpoints
  return `{ message: ... }` and lists are arrays.
- Status codes used: 400 (validation/business input), 401 (auth), 403
  (role/ownership/assignment or locked attendance), 404 (missing record,
  audience-hidden announcement), 409 (unique conflicts: existing fee structure,
  class teacher already assigned, already paid invoice, P2002 on concurrent
  invoice creation, duplicate academic year/section, last admin deactivation),
  429 (login lockout; throttler), 503 (Redis down on revocation check, SMTP
  failure on reset-password, Razorpay not configured / webhook not configured,
  failed order persistence).
- Global filter converts unknown errors to 500 and logs stacks.
- Postgres unique violations are handled explicitly in the places the code
  expects them (fee structures, email collisions, section creation, class
  teacher uniqueness, invoice creation, pending-payment slot); elsewhere P2002
  surfaces through the filter as 500.
- Where money is involved, manual payments lock the invoice with `SELECT ...
  FOR UPDATE`; Razorpay confirmation locks the invoice and claims the Payment
  row with a conditional `updateMany` so concurrent verification/webhook
  deliveries are idempotent.

---

## 12. Testing, scripts and tooling

`backend/package.json` scripts:

| Script | Command |
|---|---|
| `build` | `nest build` |
| `start` / `start:dev` | `nest start --watch` |
| `start:debug` | `nest start --debug --watch` |
| `start:prod` | `node dist/main` |
| `typecheck` | `tsc --noEmit` |
| `prisma:generate` | `prisma generate` |
| `prisma:migrate` | `prisma migrate deploy` |
| `prisma:migrate:dev` | `prisma migrate dev` |
| `lint` | `eslint "{src,apps,libs,test}/**/*.ts" --fix` |
| `format` | `prettier --write "src/**/*.ts" "test/**/*.ts"` |
| `test` | `jest` |
| `test:watch`, `test:cov` | Jest watchers/coverage |
| `test:e2e` | `jest --config ./test/jest-e2e.json` |
| `postinstall` | `prisma generate` |

Jest config is inline in `package.json`: `rootDir: src`, test regex
`.*\.spec\.ts$`, `ts-jest` transform, module name mapper `@/* -> src/*`, node
test environment. 27 unit spec files live alongside services/utilities (auth,
auth guard, attendance (+edit window), marks, fees, enrollment (+CSV parser),
promotion, onboarding, users, sections, calendar, announcements, timetable,
dashboard, notifications, combinations, subjects, firebase, mail, logger,
redis, dashboard, date util, session util, query-validation, app controller).
Plus `test/app.e2e-spec.ts` (supertest).

Seed: `npx prisma db seed` runs `tsx prisma/dummy.ts` via `prisma.config.ts`.
`dummy.ts` connects with `PrismaPg` using `process.env.DATABASE_URL`.

---

## 13. Gaps and quirks visible in source (not assumptions)

- **Multi-school scoping is partial.** Only `User.schoolId` and
  `Announcement.schoolId` carry a school reference; `Section`, `Attendance`,
  `Invoice`, `AcademicYear`, `AcademicCalendarDay`, `FeeStructure`, etc. have no
  `schoolId`. Comments in `announcement.service.ts` note that `Section`/`Class`
  have no schoolId, so section announcements cannot be verified as belonging to
  the author's school. Everything except the handful of school-scoped fields is
  effectively global.
- `School.noOfStudents/noOfTeachers/noOfBoys/noOfGirls` are stored but the
  profile/dashboard count live instead. `noOfBoys`/`noOfGirls` are returned as
  `null` in `getMe` because `User` has no gender field.
- `AuthService.getStudentProfile`, `getTeacherProfile`, `getAdminProfile` are
  implemented but not routed.
- `ZodValidationPipe` is defined but unused; response Zod schemas are largely
  type-only, with `SubjectResultSchema.parse()` the sole runtime parse.
- `ReportCard` model + `ReportCardStatus` enum exist with no service/module.
- `CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN`, `ACCESS_TOKEN` remain in the
  Joi schema but nothing reads them (removed Google Forms integration).
- `Section.session` holds stream-prefixed keys (`SCI-A`), while `Section.name`
  is `1-SCI-A`; authIds use only the single-character plain label (`A`).
  Promotion keeps target `session` the same key, so `2-SCI-A` distinguishes the
  target by class + year, not by name.
- `TimetableService` treats only `Teacher` specially; Admin/Student on the
  student path, and Admin has no `sectionId` → 404 on `/time-table`.
- Refresh token lifetime (30 days) and the `DEFAULT_PASSWORD` (`nnpu123`) are
  hard-coded, not configurable.
- Attendance seeding/reminders depend on `AcademicCalendarDay` having a row for
  the day that is `Working`; without calendar generation both jobs skip.
- Thursday 09:30 reminder cron covers Mon–Sat (`1-6`) and relies on the
  calendar check to skip holidays; the attendance edit grace window is a fixed
  1 day.
- Login lockout fails open on Redis errors; the JWT revocation check fails
  closed with 503 on Redis errors (via `getStrict`). The throttler is in-memory,
  so limits are per process (single-instance assumption noted in code).
