import { z } from 'zod';

/**
 * Mirrors the Prisma `DayType` enum (`AcademicCalendarDay.type`).
 *
 * `Weekend` is stored, not derived — the school decides which days are
 * weekends by generating the calendar — so the five values are the whole set.
 */
export const dayTypeSchema = z.enum([
  'Working',
  'Holiday',
  'Exam',
  'Event',
  'Weekend',
]);
export type DayType = z.infer<typeof dayTypeSchema>;

export const calendarDaySchema = z.object({
  id: z.string(),
  date: z.coerce.date(),
  type: dayTypeSchema,
  label: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type CalendarDay = z.infer<typeof calendarDaySchema>;

export const calendarRangeResponseSchema = z.object({
  data: z.array(calendarDaySchema),
  source: z.enum(['db', 'redis']),
});

export const updateYearCalendarResultSchema = z.object({
  year: z.number().int(),
  received: z.number().int(),
  created: z.number().int(),
  updated: z.number().int(),
  unchanged: z.number().int(),
  daysInYear: z.number().int(),
  daysWithoutRow: z.number().int(),
});
export type UpdateYearCalendarResult = z.infer<
  typeof updateYearCalendarResultSchema
>;

export const calendarDayResultSchema = z.object({
  date: z.string(),
  type: dayTypeSchema,
  label: z.string().nullable(),
});
export type CalendarDayResult = z.infer<typeof calendarDayResultSchema>;

export type CalendarDayInput = {
  date: string;
  type: DayType;
  label?: string | null;
};

export type CalendarDayUpdate = {
  type: DayType;
  label?: string | null;
};

export const generateCalendarResponseSchema = z.object({
  message: z.string(),
  totalDays: z.number(),
});
