import { z } from "zod";

export const TimetableOptionSchema = z.object({
  subject: z.string(),
  teacher: z.string().nullable(),
  language: z.string().nullable(),
  combination: z.string().nullable(),
  // Populated only on the teacher's own timetable (the section the lesson is
  // taught in); null on the student view. Additive, so older payloads that
  // omit it would fail parsing — the backend always emits it.
  section: z.string().nullable(),
});

export const TimetableSlotSchema = z.object({
  periodId: z.string(),
  order: z.number().int(),
  startTime: z.string(),
  endTime: z.string(),
  isBreak: z.boolean(),
  label: z.string().nullable(),
  options: z.array(TimetableOptionSchema),
});

export const TimetableDaySchema = z.object({
  day: z.enum([
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
  ]),
  slots: z.array(TimetableSlotSchema),
});

export const TimetableSchema = z.array(TimetableDaySchema);

export type TimetableOptionType = z.infer<typeof TimetableOptionSchema>;
export type TimetableSlotType = z.infer<typeof TimetableSlotSchema>;
export type TimetableDayType = z.infer<typeof TimetableDaySchema>;
export type TimetableType = z.infer<typeof TimetableSchema>;

/** Admin timetable contract (`/time-table/periods`, `/editor`, `/slots`). */
export const streamSchema = z.enum(["Science", "Commerce"]);
export type Stream = z.infer<typeof streamSchema>;

export const weekDaySchema = z.enum([
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
]);
export type WeekDay = z.infer<typeof weekDaySchema>;

export const secondLanguageSchema = z.enum(["Kannada", "Hindi", "Sanskrit"]);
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
  stream: Stream;
  order: number;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
  label?: string | null;
};

export type UpdatePeriodBody = Partial<CreatePeriodBody>;

export type TimetableSlotInput = {
  day: WeekDay;
  periodId: string;
  subjectId: string;
  teacherId?: string | null;
  combinationId?: string | null;
  language?: SecondLanguage | null;
};