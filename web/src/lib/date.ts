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

/** `YYYY-MM-DD` for a UTC-midnight `@db.Date` value (calendar/attendance). */
export const utcDayKey = (date: Date): string => {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/** First and last calendar day of a 0-based month, as `YYYY-MM-DD` keys. */
export const getMonthRange = (
  year: number,
  monthIndex: number,
): { from: string; to: string } => ({
  from: toDayKey(new Date(year, monthIndex, 1)),
  to: toDayKey(new Date(year, monthIndex + 1, 0)),
});

/** June 1 → May 31 of the school's current academic year. */
export const getYearRange = (): { from: string; to: string } => {
  const today = getSchoolToday();
  const startYear = today.month >= 6 ? today.year : today.year - 1;
  return {
    from: `${startYear}-06-01`,
    to: `${startYear + 1}-05-31`,
  };
};

/**
 * Monday–Saturday for the week containing `today`, shifted by `offset` weeks.
 * Anchored to the school calendar day rather than the browser's clock.
 */
export const getWeekRange = (
  offset: number,
  today: Date = parseDayKey(getSchoolToday().key),
): { monday: Date; saturday: Date } => {
  const day = today.getDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(today);
  monday.setDate(today.getDate() - diffToMonday + offset * 7);
  monday.setHours(0, 0, 0, 0);

  const saturday = new Date(monday);
  saturday.setDate(monday.getDate() + 5);
  return { monday, saturday };
};

/** Mon..Sat as six local-midnight Dates for a given week. */
export const getWeekDays = (monday: Date): Date[] =>
  Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });

export const formatDayLabel = (d: Date): string =>
  d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

export const formatRangeLabel = (monday: Date, saturday: Date): string => {
  const m = monday.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  const s = saturday.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${m} - ${s}`;
};

export type DayCellStatus =
  'Present' | 'Absent' | 'Late' | 'Holiday' | 'Weekend' | 'Future' | 'NoData';

export type MonthGridCell = {
  day: number;
  key: string;
  status: DayCellStatus;
  disabled: boolean;
};

/**
 * Status per calendar day for the student attendance grid, mirroring
 * `app/src/libs/month.ts`. Calendar/attendance dates are `@db.Date` values
 * (UTC midnight), so they are keyed by their UTC calendar day; the current
 * day comes from the school timezone so the future/past split is right even
 * when the browser clock is not.
 */
export const getMonthGrid = (
  year: number,
  monthIndex: number,
  calendarDays: { date: Date; type: string }[],
  attendance: { date: Date; status: string }[],
): MonthGridCell[] => {
  const count = daysInMonth(year, monthIndex);
  const todayKey = getSchoolToday().key;

  const calendarByKey = new Map(
    calendarDays.map((c) => [utcDayKey(c.date), c.type]),
  );
  const attendanceByKey = new Map(
    attendance.map((a) => [utcDayKey(a.date), a.status]),
  );

  return Array.from({ length: count }, (_, i) => {
    const day = i + 1;
    const key = localDayKey(year, monthIndex, day);
    const calType = calendarByKey.get(key);
    const attStatus = attendanceByKey.get(key);

    let status: DayCellStatus = 'NoData';
    let disabled = false;

    if (key > todayKey) {
      status = 'Future';
      disabled = true;
    } else if (calType === 'Holiday') {
      status = 'Holiday';
      disabled = true;
    } else if (calType === 'Weekend') {
      status = 'Weekend';
      disabled = true;
    } else if (attStatus === 'Present' || attStatus === 'Late') {
      status = 'Present';
    } else if (attStatus === 'Absent') {
      status = 'Absent';
    } else {
      status = 'NoData';
      disabled = true;
    }

    return { day, key, status, disabled };
  });
};

export const getLeadingBlankCount = (
  year: number,
  monthIndex: number,
): number => new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
