/**
 * All library business dates use the school's IST calendar.
 *
 * A `@db.Date` column is read/written by Prisma as UTC midnight. Converting
 * "today" from server-local time or from `new Date().toISOString()` would be
 * wrong for the five and a half hours between 00:00 and 05:30 IST, which is a
 * completely normal time for a school cron job or an early-morning return to
 * run. Every calendar calculation for the library goes through this file.
 */

export const LIBRARY_TIME_ZONE = 'Asia/Kolkata';

/** IST is UTC+05:30 and does not observe daylight saving. */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

const zonedCalendarParts = (
  now: Date,
  timeZone: string = LIBRARY_TIME_ZONE,
): { year: number; month: number; day: number } => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value);

  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
  };
};

/** Today's IST calendar date as UTC midnight, the representation of `@db.Date`. */
export const libraryToday = (
  now: Date = new Date(),
  timeZone: string = LIBRARY_TIME_ZONE,
): Date => {
  const { year, month, day } = zonedCalendarParts(now, timeZone);
  return new Date(Date.UTC(year, month - 1, day));
};

/** Add whole calendar days to a `@db.Date` value without touching local time. */
export const addLibraryDays = (date: Date, days: number): Date =>
  new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + days,
    ),
  );

/** Whole calendar-day difference `later - earlier` (both `@db.Date` values). */
export const diffLibraryDays = (later: Date, earlier: Date): number =>
  Math.round(
    (Date.UTC(later.getUTCFullYear(), later.getUTCMonth(), later.getUTCDate()) -
      Date.UTC(
        earlier.getUTCFullYear(),
        earlier.getUTCMonth(),
        earlier.getUTCDate(),
      )) /
      DAY_MS,
  );

/**
 * A book is overdue only after its due date has ended in IST.
 *
 * On the due date itself (even 23:59 IST) it is still due today, not overdue.
 */
export const isLibraryOverdue = (
  dueDate: Date,
  now: Date = new Date(),
): boolean => diffLibraryDays(libraryToday(now), dueDate) > 0;

/** Days late in IST, never negative. Zero on or before the due date. */
export const libraryDaysOverdue = (
  dueDate: Date,
  now: Date = new Date(),
): number => Math.max(0, diffLibraryDays(libraryToday(now), dueDate));

/**
 * The UTC instant at which an IST calendar day ends (exclusive end).
 *
 * `endOfIstDay(2026-01-03)` is `2026-01-04T00:00:00+05:30`, i.e.
 * `2026-01-03T18:30:00.000Z`. Used for hold expiry: "end of the IST day
 * `holdDays` from today".
 */
export const endOfIstDay = (date: Date): Date =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1) -
      IST_OFFSET_MS,
  );

/** Hold expiry for a reservation made/assigned today: end of day today+holdDays IST. */
export const holdExpiresAt = (today: Date, holdDays: number): Date =>
  endOfIstDay(addLibraryDays(today, holdDays));

/** Parse a `YYYY-MM-DD` calendar date into the UTC-midnight `@db.Date` shape. */
export const parseLibraryDate = (value: string): Date =>
  new Date(`${value}T00:00:00.000Z`);

/** Stable `YYYY-MM-DD` rendering for notification bodies. */
export const formatLibraryDate = (date: Date): string =>
  [
    String(date.getUTCFullYear()).padStart(4, '0'),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');

/**
 * The last IST calendar day a hold is valid, given its exclusive expiry instant
 * (which is the following IST midnight). Used for human-readable notifications.
 */
export const holdExpiryDate = (expiresAt: Date): string =>
  formatLibraryDate(libraryToday(new Date(expiresAt.getTime() - 1)));
