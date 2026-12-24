import { z } from 'zod';
import { streamSchema } from './enrollment';

export const setupHolidaySchema = z.object({
  date: z.string(),
  label: z.string(),
});
export type SetupHoliday = z.infer<typeof setupHolidaySchema>;

export const setupSectionSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  session: z.string(),
  className: z.string(),
  stream: streamSchema.nullable(),
  subjectCount: z.number().int(),
  slotCount: z.number().int(),
  copiedSubjects: z.number().int().optional(),
  copiedTeachers: z.number().int().optional(),
});
export type SetupSectionSummary = z.infer<typeof setupSectionSummarySchema>;

export const setupYearResultSchema = z.object({
  academicYear: z.object({
    id: z.string(),
    label: z.string(),
    startDate: z.string(),
    endDate: z.string(),
    created: z.boolean(),
  }),
  calendar: z.object({
    year: z.number().int(),
    created: z.number().int(),
    existing: z.number().int(),
    daysInYear: z.number().int(),
    holidaysApplied: z.array(setupHolidaySchema),
  }),
  createdSections: z.array(setupSectionSummarySchema),
  existingSections: z.array(setupSectionSummarySchema),
  allSectionsForYear: z.array(setupSectionSummarySchema),
});
export type SetupYearResult = z.infer<typeof setupYearResultSchema>;

export type SetupYearBody = {
  year: number;
  scienceSections: number;
  commerceSections: number;
  copyStaffing?: boolean;
  holidays?: SetupHoliday[];
};
