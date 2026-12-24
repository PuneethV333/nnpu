import { calendarEntries, type CalendarEntry } from '@/data/college';

/** Parsed as a local date so a `YYYY-MM-DD` string never shifts by a day. */
export const parseCalendarDate = (iso: string): Date => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const dayOfMonth = (iso: string): string =>
  String(parseCalendarDate(iso).getDate()).padStart(2, '0');

export const shortWeekday = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(parseCalendarDate(iso));

export const longDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parseCalendarDate(iso));

export const shortDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parseCalendarDate(iso));

export const monthLabel = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(
    parseCalendarDate(iso),
  );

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
export const upcomingCalendar = (limit = 4, from: Date = new Date()): CalendarEntry[] => {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const future = calendarEntries.filter((entry) => parseCalendarDate(entry.date) >= today);
  const source = future.length > 0 ? future : calendarEntries;
  return source.slice(0, limit);
};
