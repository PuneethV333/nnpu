import { z } from 'zod';

export const streamSchema = z.enum(['Science', 'Commerce']);
export type Stream = z.infer<typeof streamSchema>;

export const secondLanguageSchema = z.enum(['Kannada', 'Hindi', 'Sanskrit']);
export type SecondLanguage = z.infer<typeof secondLanguageSchema>;

export const importedStudentSchema = z.object({
  name: z.string(),
  email: z.string(),
  authId: z.string(),
});

export const skippedStudentSchema = z.object({
  line: z.number(),
  name: z.string(),
  reason: z.string(),
});

export const importStudentsResponseSchema = z.object({
  created: z.array(importedStudentSchema),
  skipped: z.array(skippedStudentSchema),
  emailed: z.number(),
  emailFailed: z.number(),
  emailsQueued: z.number().optional(),
});
export type ImportStudentsResponse = z.infer<
  typeof importStudentsResponseSchema
>;

export interface ImportStudentsBody {
  sectionId: string;
  year: number;
  file: File;
}

export const promotionSkippedSchema = z.object({
  name: z.string(),
  reason: z.string(),
});

export const promotionSectionResultSchema = z.object({
  sourceSectionId: z.string(),
  sourceName: z.string(),
  targetSectionId: z.string(),
  targetName: z.string(),
  targetCreated: z.boolean(),
  studentsToMove: z.number(),
  skipped: z.array(promotionSkippedSchema),
});

export const promoteTo2ndPucResponseSchema = z.object({
  dryRun: z.boolean(),
  targetAcademicYearId: z.string(),
  targetAcademicYearLabel: z.string(),
  moved: z.number(),
  sections: z.array(promotionSectionResultSchema),
});
export type PromoteTo2ndPucResponse = z.infer<
  typeof promoteTo2ndPucResponseSchema
>;

export interface PromoteTo2ndPucBody {
  sections: { sectionId: string }[];
  targetAcademicYearId?: string;
  dryRun?: boolean;
}
