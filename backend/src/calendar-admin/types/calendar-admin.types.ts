import type { DayType } from '@/generated/prisma';

export interface UpdateYearCalendarResult {
  year: number;
  received: number;
  created: number;
  updated: number;
  unchanged: number;
  daysInYear: number;
  daysWithoutRow: number;
}

export interface CalendarDayResult {
  date: string;
  type: DayType;
  label: string | null;
}
