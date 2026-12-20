/**
 * Calendar dates in the school's timezone (Asia/Kolkata).
 *
 * `AcademicCalendarDay.date` is a `@db.Date` column and every API contract in
 * this feature speaks `YYYY-MM-DD` day keys. Building those keys from local
 * year/month/day parts is deliberate: `toISOString().slice(0, 10)` on a
 * local-midnight Date converts to UTC first and shifts the day backwards for
 * IST. The helpers below only use local Date constructors and `toISODate`,
 * which reads local parts back.
 */
import { toISODate } from './week';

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

/** Today's calendar date in the school's timezone. */
export const getSchoolToday = (
  now: Date = new Date(),
): { year: number; month: number; day: number; key: string } => {
  const { year, month, day } = schoolDateParts(now);
  return { year, month, day, key: `${year}-${pad2(month)}-${pad2(day)}` };
};

/**
 * Day key for a Date that came back from the calendar API.
 *
 * The API serialises `@db.Date` values as UTC midnight, so formatting in the
 * school's timezone yields the original calendar date regardless of where the
 * device itself is set. Never read this with `toISOString().slice(0, 10)` from
 * a local-midnight Date — that shifts the day backwards east of UTC.
 */
export const apiDateToDayKey = (date: Date): string => {
  const { year, month, day } = schoolDateParts(date);
  return `${year}-${pad2(month)}-${pad2(day)}`;
};

/** Local calendar day key for a year + 0-indexed month + 1-indexed day. */
export const localDayKey = (year: number, monthIndex: number, day: number): string =>
  toISODate(new Date(year, monthIndex, day));

export const daysInMonth = (year: number, monthIndex: number): number =>
  new Date(year, monthIndex + 1, 0).getDate();

export const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export const daysInYear = (year: number): number => (isLeapYear(year) ? 366 : 365);

export type CalendarDayInfo = {
  key: string;
  year: number;
  monthIndex: number;
  day: number;
  /** 0 = Sunday … 6 = Saturday, from a local Date's parts. */
  weekday: number;
};

/** Every calendar day of a year, ordered Jan 1 … Dec 31. */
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

/** One month's days with the leading blank count for a Sunday-first grid. */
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
