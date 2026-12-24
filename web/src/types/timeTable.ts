import { z } from 'zod';
import { secondLanguageSchema, streamSchema } from './enrollment';

export const weekDaySchema = z.enum([
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
]);
export type WeekDay = z.infer<typeof weekDaySchema>;
export type Stream = z.infer<typeof streamSchema>;
export type SecondLanguage = z.infer<typeof secondLanguageSchema>;

export const periodViewSchema = z.object({
  id: z.string(),
  stream: streamSchema,
  order: z.number().int(),
  startTime: z.string(),
  endTime: z.string(),
  isBreak: z.boolean(),
  label: z.string().nullable(),
});
export const periodArraySchema = z.array(periodViewSchema);
export type PeriodView = z.infer<typeof periodViewSchema>;

export const deletePeriodResponseSchema = z.object({
  deleted: z.literal(true),
  id: z.string(),
});
export type DeletePeriodResponse = z.infer<typeof deletePeriodResponseSchema>;

export const editorSlotSchema = z.object({
  id: z.string(),
  day: weekDaySchema,
  periodId: z.string(),
  subjectId: z.string(),
  subjectName: z.string(),
  teacherId: z.string().nullable(),
  teacherName: z.string().nullable(),
  combinationId: z.string().nullable(),
  combinationCode: z.string().nullable(),
  language: secondLanguageSchema.nullable(),
});
export type EditorSlot = z.infer<typeof editorSlotSchema>;

export const editorSubjectSchema = z.object({
  subjectId: z.string(),
  name: z.string(),
  hasPractical: z.boolean(),
  teachers: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
    }),
  ),
});
export type EditorSubject = z.infer<typeof editorSubjectSchema>;

export const editorCombinationSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
});
export type EditorCombination = z.infer<typeof editorCombinationSchema>;

export const sectionTimetableEditorSchema = z.object({
  section: z.object({
    id: z.string(),
    name: z.string(),
    session: z.string(),
    className: z.string(),
    stream: streamSchema,
  }),
  periods: z.array(periodViewSchema),
  slots: z.array(editorSlotSchema),
  subjects: z.array(editorSubjectSchema),
  combinations: z.array(editorCombinationSchema),
});
export type SectionTimetableEditor = z.infer<
  typeof sectionTimetableEditorSchema
>;

export type CreatePeriodBody = {
  stream: z.infer<typeof streamSchema>;
  order: number;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
  label?: string | null;
};

export type UpdatePeriodBody = Partial<CreatePeriodBody>;

/** The signed-in user's own timetable (`/time-table`, `/time-table/todays`). */
export const timetableOptionSchema = z.object({
  subject: z.string(),
  teacher: z.string().nullable(),
  language: z.string().nullable(),
  combination: z.string().nullable(),
  // Populated on a teacher's own timetable; null on the student view.
  section: z.string().nullable(),
});
export type TimetableOption = z.infer<typeof timetableOptionSchema>;

export const timetableSlotSchema = z.object({
  periodId: z.string(),
  order: z.number().int(),
  startTime: z.string(),
  endTime: z.string(),
  isBreak: z.boolean(),
  label: z.string().nullable(),
  options: z.array(timetableOptionSchema),
});
export type TimetableSlot = z.infer<typeof timetableSlotSchema>;

export const timetableDaySchema = z.object({
  day: weekDaySchema,
  slots: z.array(timetableSlotSchema),
});
export type TimetableDay = z.infer<typeof timetableDaySchema>;

/** `GET /time-table/todays` answers null on a Sunday. */
export const todaysTimetableSchema = timetableDaySchema.nullable();

export type TimetableSlotInput = {
  day: WeekDay;
  periodId: string;
  subjectId: string;
  teacherId?: string | null;
  combinationId?: string | null;
  language?: z.infer<typeof secondLanguageSchema> | null;
};

export const timetableSchema = z.array(timetableDaySchema);
export type TimetableWeek = z.infer<typeof timetableSchema>;
