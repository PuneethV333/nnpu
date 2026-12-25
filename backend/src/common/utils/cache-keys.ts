/**
 * Cache key prefixes, in one place.
 *
 * These existed as string literals scattered across services, which is how
 * `attendance:*` came to be invalidated on exactly one code path (marking
 * attendance) while three others changed the data it describes — a promoted,
 * passed-out or newly-imported student stayed in a cached roster for the full
 * TTL. Centralising them means a writer can name what it invalidates, and a
 * reader can see the whole namespace at once.
 *
 * Wildcards are Redis `MATCH` patterns for `delPattern`, not literal keys.
 */

/**
 * Attendance rosters, per-student history and per-student summaries.
 *
 * Invalidated when attendance is marked, when the student roster of a section
 * changes, and when calendar overrides change whether a day can have a roster.
 * The roster is derived from `User.sectionId` + `isActive`, so anything that
 * moves, adds or deactivates a student invalidates it.
 */
export const ATTENDANCE_CACHE_PREFIX = 'attendance:*';

/** Per-teacher "my sections" lists, keyed by user id. */
export const TEACHER_SECTIONS_CACHE_PREFIX = 'sections:teacher:*';

/**
 * The all-sections list.
 *
 * Separate from the teacher prefix because it also carries `isClassTeacher`,
 * which `setClassTeacher` writes — so an assignment change invalidates it too,
 * not just the per-teacher lists.
 */
export const ALL_SECTIONS_CACHE_KEY = 'sections:all';

/**
 * Calendar day ranges, keyed by from/to dates.
 *
 * The key carries a version segment. A range entry is only invalidated by a
 * write through `overrideDay`/`generateYear`; a *data* change that reaches the
 * calendar without going through those — e.g. a backfill migration correcting
 * `AcademicCalendarDay` rows — cannot clear Redis itself. Bumping this version
 * orphans every pre-existing entry in one step, so a corrected calendar is
 * served immediately instead of for up to the 1h TTL. (`saturday_is_a_working_day`
 * had to be paired with a manual cache clear for exactly this reason: the live
 * API kept returning the stale `Weekend` Saturday from `range:*`.)
 */
export const CALENDAR_CACHE_VERSION = 'v2';

export const CALENDAR_CACHE_PREFIX = `calendar:range:${CALENDAR_CACHE_VERSION}:*`;

export const calendarCacheKey = (from: string, to: string): string =>
  `calendar:range:${CALENDAR_CACHE_VERSION}:${from}:${to}`;

/**
 * Announcements. Two prefixes, singular and plural, because the keys are
 * `announcement:<page>...`, `announcement:details:<id>...` and
 * `announcements:latest:<audience>` — `announcements:*` does not match
 * `announcement:*`. Both must be cleared on a write.
 */
export const ANNOUNCEMENT_CACHE_PREFIXES = [
  'announcements:*',
  'announcement:*',
] as const;

/**
 * Every cached `/auth/me` profile, keyed `me:<authId>`.
 *
 * Section and class-teacher assignments are embedded in profiles (a teacher's
 * `classTeacherOf` / `teachingSubjects`, a student's `section.classTeacher`),
 * so those writes cannot leave the 300s profile cache in place. They don't know
 * every affected authId cheaply (a class-teacher change reaches every student
 * in the section), so they clear the whole namespace.
 */
export const PROFILE_CACHE_PREFIX = 'me:*';

/** A user's own cached profile. Cleared on transfer, password change, deactivation. */
export const profileCacheKey = (authId: string): string => `me:${authId}`;

/** A revoked access token's jti, until the token would have expired anyway. */
export const blacklistCacheKey = (jti: string): string => `blacklist:${jti}`;

/**
 * Aggregated admin "Student performance" views, keyed by lower-cased authId.
 *
 * The payload draws from student/section records, attendance, assessment marks
 * and fee invoices, so every writer of any of those invalidates the whole
 * namespace. It lives on the attendance Redis client.
 */
export const STUDENT_PERFORMANCE_CACHE_PREFIX = 'student-performance:*';

export const studentPerformanceCacheKey = (authId: string): string =>
  `student-performance:${authId.trim().toLowerCase()}`;

/**
 * Weekly timetables, keyed per teacher or per student audience
 * (section + combination + language). Invalidated by every writer of periods,
 * timetable slots and section subject/teacher assignments.
 */
export const TIMETABLE_CACHE_PREFIX = 'timetable:*';

export const timetableTeacherCacheKey = (userId: string): string =>
  `timetable:teacher:${userId}`;

export const timetableStudentCacheKey = (
  sectionId: string,
  combinationId: string | null,
  language: string | null,
): string =>
  `timetable:student:${sectionId}:${combinationId ?? 'none'}:${language ?? 'none'}`;
