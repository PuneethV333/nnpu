import { calendarEntries, type CalendarEntry } from '@/data/college';
import { SCHOOL_TIME_ZONE, getSchoolToday } from './date';

/** Parsed as a UTC-midnight instant so a `YYYY-MM-DD` string names the same
 *  calendar day no matter what timezone the browser is in. Formatting it in
 *  the school zone (`Asia/Kolkata`) then prints the right weekday/date. */
export const parseCalendarDate = (iso: string): Date => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};

export const dayOfMonth = (iso: string): string =>
  String(parseCalendarDate(iso).getUTCDate()).padStart(2, '0');

export const shortWeekday = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: SCHOOL_TIME_ZONE,
    weekday: 'short',
  }).format(parseCalendarDate(iso));

export const longDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: SCHOOL_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parseCalendarDate(iso));

export const shortDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: SCHOOL_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parseCalendarDate(iso));

export const monthLabel = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: SCHOOL_TIME_ZONE,
    month: 'long',
    year: 'numeric',
  }).format(parseCalendarDate(iso));

export type CalendarMonthGroup = {
  key: string;
  label: string;
  entries: CalendarEntry[];
};

export const groupByMonth = (entries: CalendarEntry[]): CalendarMonthGroup[] => {
  const groups: CalendarMonthGroup[] = [];
  for (const entry of entries) {
    const key = entry.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.entries.push(entry);
    } else {
      groups.push({ key, label: monthLabel(entry.date), entries: [entry] });
    }
  }
  return groups;
};

/** The next entries on the calendar; falls back to the full year once it ends. */
export const upcomingCalendar = (
  limit = 4,
  from: Date = new Date(),
): CalendarEntry[] => {
  // Anchor "today" to the school's timezone, not the browser clock. A browser
  // in a zone behind Kolkata can be on the previous calendar day, which would
  // wrongly hide today's entries or surface yesterday's as upcoming.
  const { year, month, day } = getSchoolToday(from);
  const today = new Date(Date.UTC(year, month - 1, day));
  const future = calendarEntries.filter(
    (entry) => parseCalendarDate(entry.date) >= today,
  );
  const source = future.length > 0 ? future : calendarEntries;
  return source.slice(0, limit);
};
