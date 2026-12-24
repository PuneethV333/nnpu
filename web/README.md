# Web client

The browser side of NNPU: the **public college website** (`/`, `/about`,
`/programmes`, `/admissions`, `/campus`, `/calendar`, `/contact`) and the
**school management portal** (`/login`, `/home`, …). Same backend, same theme
tokens, same auth flow as the Expo app — only the rendering layer differs.

## Run it

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

The public website needs no configuration. The portal screens need `web/.env`
with the backend origin:

```
VITE_API_URL=http://localhost:5000/v1
```

Include the `/v1` suffix (the backend serves every route under `/v1` via URI
versioning with `defaultVersion: '1'`). The client also accepts the origin
without `/v1` and appends it.

### The one thing that will trip you up: CORS

The backend enables CORS with `origin: <CORS_ORIGINS>`, and falls back to
`false` — deny everything — when that variable is empty. A browser will
therefore refuse every request from `http://localhost:5173` until the backend's
`.env` says otherwise:

```
CORS_ORIGINS=http://localhost:5173
```

Comma-separate several origins. Restart the backend after changing it. This is
configuration only — no backend code change is needed.

## Stack

| Concern    | Choice                            |
| ---------- | --------------------------------- |
| Build      | Vite 7 + React 19 + TypeScript    |
| Styling    | Tailwind CSS v4 (`@theme` tokens) |
| Icons      | lucide-react                      |
| Routing    | react-router-dom                  |
| Validation | Zod — every response is parsed    |
| HTTP       | axios with a refresh interceptor  |

Deliberately **no SSR**: the backend runs on a 1 GB KVM1 box, so the web client
ships as static files that nginx can serve without a Node process.

## Layout

```
src/
  api/        raw axios calls + Zod parse
  assets/     crest, campus photo (from app/) and site photography
  components/  shared UI + components/site/ for the public website
  context/     AuthContext
  data/       college.ts — public content mirrored from the backend seed
  hooks/      useAuth, usePageTitle, usePageMeta
  lib/        env, api client, token store, calendar helpers, site styles
  routes/     route screens + routes/site/* for the public website
  types/      Zod schemas for every API response
```

`api/` is never called from a component — it goes through a hook, same rule as
the app (see the repo root AGENTS.md).

## Public college website

The website is static and reads no API: every academic fact on it (streams,
combinations, subjects, period timings, assessment dates, the academic calendar)
lives in `src/data/college.ts` and mirrors the backend seed, because no backend
route is unauthenticated except the health probe.

| Route         | Page                                                               |
| ------------- | ------------------------------------------------------------------ |
| `/`           | Home — hero, stats, programmes, portal, campus life, calendar, CTA |
| `/about`      | About the college, trust, vision/mission/method, office            |
| `/programmes` | Science & Commerce combinations, languages, period grids, exams    |
| `/admissions` | Eligibility, documents, process, key dates, FAQs, enquiry form     |
| `/campus`     | Gallery, facilities, college events                                |
| `/calendar`   | Full 2026–27 calendar, filterable by event / exam / holiday        |
| `/contact`    | Address, phones, email, directions and the enquiry form           |

The enquiry form validates in the browser and opens a pre-filled `mailto:` draft
to the college inbox — there is no form endpoint to post to, and none was added.
`VITE_API_URL` is optional at build time: `apiClient` only fails when a portal
request is actually made without it.

`web/vercel.json` rewrites unknown paths to `index.html` for client-side routing.

## Portal screens

| Route              | State                                                                     |
| ------------------ | ------------------------------------------------------------------------- |
| `/login`           | Built. School ID + password, handles 401 / 429 / offline.                 |
| `/home`            | Built for `Admin`, `Teacher` and `Student`.                               |
| `/attendance`      | Built. Attendance marking for Admin and Teacher (`?sectionId=` supported); student attendance view. |
| `/classes`         | Built for Teacher. Their sections, subject assignments and students.      |
| `/marks`           | Built for Teacher (assessments, mark entry, saved marks) and Student (own marks). |
| `/announcements`   | Built. Feed, detail, and (Admin) create / edit / delete.                  |
| `/fees`            | Built. Fee structures, invoices, counter payments, voids and refunds.     |
| `/school`          | Built. Overview, students, staffing, promotion and pass-out.              |
| `/notifications`   | Built. List, unread filter, detail modal with mark-as-read.               |
| `/timetable`       | Built. Periods and section timetable editor.                              |
| `/calendar-admin`  | Built. Year calendar editor (the public `/calendar` is the site page).    |
| `/year-setup`      | Built. Three-step new academic year wizard.                               |
| `/profile`         | Built. Account details, stats, profile picture and logout.                |
| `/change-password` | Built. Current / new / confirm password with success confirmation.        |

Student portal screens live under `src/routes/student/` (home, attendance,
marks, fees, timetable, profile). Routes are role-scoped through `RequireRole`:
`/attendance` is Admin + Teacher + Student, `/classes` is Teacher-only, `/marks`
is Teacher + Student, `/fees` and `/timetable` are Admin + Student, and
`/school`, `/calendar-admin` and `/year-setup` are Admin-only. The top-bar nav
switches with the signed-in role, matching `app/(tabs)/_layout.tsx`.

`RequireAuth` records the requested path in router state, so a deep link that
bounces through `/login` comes back to where it was going instead of dumping the
user on `/home`.

### Home page data

Three reads, all mirrored from the app:

| Hook                     | Endpoint                   | Gated on           |
| ------------------------ | -------------------------- | ------------------ |
| `useAdminDashboard`      | `GET /dashboard/admin`     | `role === 'Admin'` |
| `useLatestAnnouncements` | `GET /announcement/latest` | signed in          |
| `useNotifications`       | `GET /notification`        | signed in          |

The admin dashboard is an Admin-only route on the server (`@Roles('Admin')`), so
the query is disabled for other roles rather than fired and 403'd.

The Teacher home mirrors `app/components/home/main/Teacher.tsx` with its own
reads:

| Hook                 | Endpoint                   | Gated on                                   |
| -------------------- | -------------------------- | ------------------------------------------ |
| `useGetMySections`   | `GET /sections/mine`       | `role === 'Teacher'`                       |
| `useTodaysTimetable` | `GET /time-table/todays`   | `role === 'Teacher'`                       |
| `useCheckStatus`     | `GET /attendance/status`   | per section card, Teacher / Admin          |
| `useToday`           | `GET /dashboard/today`     | signed in                                  |

`/classes` uses `/sections/mine` (the teacher-scoped list) instead of every
section in the school, and `/marks` follows the same section → subject →
assessment flow as the app, including unsaved-marks guards when switching
selection.

Differences from `app/components/home/main/Admin.tsx`, all deliberate:

- **No `/calendar` call.** The app fetches today's day type separately; the
  dashboard payload already carries `today.type`/`today.label`, resolved in the
  school's timezone by the server. One request instead of two, and the chip
  cannot disagree with the attendance figures.
- **No "Teachers" card in Overview.** The school totals sit directly above it,
  showing the same `user.count()` twice in one viewport. On a phone they are a
  screen apart.
- **Stats are a horizontal tile, not a centred one.** Two wide cards with a
  centred number is a lot of white for two characters.
- **Announcements are a grid, not a horizontal scroller.** Five cards fit in
  three columns; a mouse has no swipe.
- **The announcement card is white, not `#F9FAFB`.** The page background is that
  same gray, so a gray card would be one border away from invisible.

## Theme

The palette is taken from the code the app actually renders with —
`app/constants/theme.ts` plus the `app/src/style/*.ts` StyleSheets — **not**
from `app/global.css`.

That distinction matters, and it is easy to get wrong. `global.css` declares a
cream/`#EA7A53`-coral `@theme` block, but nothing in `app/` or `src/`
references its token classes: `bg-accent`, `bg-background`, `text-primary` and
friends appear **zero** times across the app's `.tsx`. Every screen is styled
from `src/style/*.ts`. Those files say:

| Token             | Value     | Where it comes from                                   |
| ----------------- | --------- | ----------------------------------------------------- |
| `background`      | `#F9FAFB` | `Teacher.ts`, `Admin.ts`, `markAttendance.ts`         |
| `card`            | `#FFFFFF` | `login.ts` card, `home.ts`, every list card           |
| `primary`         | `#111827` | body text                                             |
| `label`           | `#374151` | form labels                                           |
| `muted-fg`        | `#6B7280` | secondary text                                        |
| `subtle`          | `#9CA3AF` | placeholders, field icons                             |
| `accent`          | `#2563EB` | `constants/theme.ts` — "one accent for the whole app" |
| `accent-strong`   | `#1D4ED8` | `colors.accentPressed`                                |
| `border`          | `#E5E7EB` | card and input borders                                |
| `field`           | `#F9FAFB` | input rows (`login.ts`)                               |
| `destructive`     | `#DC2626` | `colors.danger`                                       |
| `destructive-str` | `#B91C1C` | `colors.dangerPressed` — used for error text          |
| `scrim`           | `#0F172A` | the login photo overlay `rgba(15,23,42,…)`            |

The most-used literals in the app confirm it: `#FFFFFF` ×79, `#2563EB` ×60,
`#F3F4F6` ×56, `#E5E7EB` ×49, `#9CA3AF` ×39, `#DC2626` ×30.

Geometry follows `login.ts` too: card 24px radius, inputs and the button 12px,
input height 48px, button height 50px with a blue shadow.

`--color-destructive-strong` is the only deliberate deviation, and it is an
accessibility fix rather than a style choice: `#DC2626` on the `#FEF2F2` error
tint measures 4.4:1, just under the 4.5:1 floor, so the label uses the app's own
darker pressed shade (5.9:1).

## Auth, and what is still weak

- Access and refresh tokens live in `localStorage` (`src/lib/tokenStore.ts`);
  axios attaches the access token and refreshes once on a 401.
- Backend refresh tokens are **single use** and atomically claimed, so refresh
  is serialised across tabs with the Web Locks API. Without that, two open tabs
  racing a refresh would sign each other out.
- `localStorage` is readable by any script that achieves XSS. The correct fix
  is an httpOnly, `SameSite=Strict` refresh cookie set by the backend, plus
  CSRF protection on `/auth/refresh` — a backend change, not a frontend one.
  Until then: keep a tight CSP and do not add third-party scripts here.
