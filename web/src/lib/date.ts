/**
 * Date helpers.
 *
 * Two different kinds of date cross this app and they must not be confused:
 *
 *  - `User`/`Attendance.date` style `@db.Date` values and the dashboard's
 *    `today.date` are CALENDAR DAYS. They arrive as `YYYY-MM-DD` (or as a Date
 *    at UTC midnight) and describe a day, not an instant.
 *  - Nothing on this screen needs an instant.
 *
 * The app hit a real bug here: `toISODate` built with `toISOString()` converts
 * local midnight to the previous UTC day for any timezone east of UTC, which
 * shifted every attendance row by one. So day keys are always assembled from
 * local getters, and UTC-midnight Dates are always formatted in UTC.
 */

/** Local calendar day as `YYYY-MM-DD`. Never `toISOString()`. */
export const toDayKey = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
 * Parses a `YYYY-MM-DD` key as a LOCAL date.
 *
 * `new Date('2026-10-30')` is parsed as UTC midnight by the language spec, so
 * anywhere west of UTC it renders as the 29th. This builds it from parts
 * instead.
 */
export const parseDayKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
};

/**
 * Formats a UTC-midnight Date (what `@db.Date` coerces to) as "30 Oct".
 *
 * `timeZone: 'UTC'` is required: the value means the day of the 30th, and
 * re-projecting it into a local zone would print the 29th for anyone west of
 * Greenwich.
 */
export const formatEventDate = (d: Date): string =>
  d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** "Friday, 30 October" for the local day. */
export const formatLongDay = (d: Date): string =>
  d.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

/** Time-of-day greeting, matching `app/src/libs/useGreeting.ts`. */
export const greetingFor = (d: Date): string => {
  const hour = d.getHours();
  if (hour < 12) return 'Good morning,';
  if (hour < 17) return 'Good afternoon,';
  return 'Good evening,';
};

export const shiftDate = (date: Date, days: number): Date => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};

export const formatDisplayDate = (date: Date): string =>
  date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

export const SCHOOL_TIME_ZONE = 'Asia/Kolkata';

const pad2 = (value: number) => String(value).padStart(2, '0');

const schoolDateParts = (
  date: Date,
): { year: number; month: number; day: number } => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SCHOOL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value);

  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
  };
};

export const getSchoolToday = (
  now: Date = new Date(),
): { year: number; month: number; day: number; key: string } => {
  const { year, month, day } = schoolDateParts(now);
  return { year, month, day, key: `${year}-${pad2(month)}-${pad2(day)}` };
};

export const apiDateToDayKey = (date: Date): string => {
  const { year, month, day } = schoolDateParts(date);
  return `${year}-${pad2(month)}-${pad2(day)}`;
};

export const localDayKey = (
  year: number,
  monthIndex: number,
  day: number,
): string => toDayKey(new Date(year, monthIndex, day));

export const daysInMonth = (year: number, monthIndex: number): number =>
  new Date(year, monthIndex + 1, 0).getDate();

export const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export const daysInYear = (year: number): number =>
  isLeapYear(year) ? 366 : 365;

export type CalendarDayInfo = {
  key: string;
  year: number;
  monthIndex: number;
  day: number;
  weekday: number;
};

export const getYearDays = (year: number): CalendarDayInfo[] => {
  const days: CalendarDayInfo[] = [];
  for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
    const count = daysInMonth(year, monthIndex);
    for (let day = 1; day <= count; day++) {
      days.push({
        key: localDayKey(year, monthIndex, day),
        year,
        monthIndex,
        day,
        weekday: new Date(year, monthIndex, day).getDay(),
      });
    }
  }
  return days;
};

export const getMonthDays = (
  year: number,
  monthIndex: number,
): { days: CalendarDayInfo[]; leadingBlanks: number } => {
  const count = daysInMonth(year, monthIndex);
  const days: CalendarDayInfo[] = [];
  for (let day = 1; day <= count; day++) {
    days.push({
      key: localDayKey(year, monthIndex, day),
      year,
      monthIndex,
      day,
      weekday: new Date(year, monthIndex, day).getDay(),
    });
  }
  return {
    days,
    leadingBlanks: new Date(year, monthIndex, 1).getDay(),
  };
};

export const MONTH_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
