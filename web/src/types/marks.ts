import { z } from 'zod';

export const assessmentCategorySchema = z.enum([
  'UnitTest',
  'MidTerm',
  'FinalTheory',
  'FinalPractical',
  'Internal',
]);
export type AssessmentCategory = z.infer<typeof assessmentCategorySchema>;

export const subjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  hasPractical: z.boolean(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const assessmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: assessmentCategorySchema,
  subjectId: z.string(),
  sectionId: z.string(),
  maxMarks: z.number(),
  date: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  /**
   * Optional because only `/marks/me` loads the relation. The student's marks
   * view reads it; a bare Assessment row would not have it.
   */
  subject: subjectSchema.optional(),
});

export const markSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  assessmentId: z.string(),
  marksObtained: z.number(),
  remarks: z.string().nullable(),
  enteredById: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  assessment: assessmentSchema,
});
export type Mark = z.infer<typeof markSchema>;
export const markArraySchema = z.array(markSchema);
export type MarkArray = z.infer<typeof markArraySchema>;

export const assessmentMarkSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  assessmentId: z.string(),
  marksObtained: z.number(),
  remarks: z.string().nullable(),
  enteredById: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type AssessmentMark = z.infer<typeof assessmentMarkSchema>;
export const assessmentMarkArraySchema = z.array(assessmentMarkSchema);
export type AssessmentMarkArray = z.infer<typeof assessmentMarkArraySchema>;

export const pendingAssessmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: assessmentCategorySchema,
  subjectName: z.string(),
});
export type PendingAssessment = z.infer<typeof pendingAssessmentSchema>;
export const pendingAssessmentArraySchema = z.array(pendingAssessmentSchema);
export type PendingAssessmentArray = z.infer<
  typeof pendingAssessmentArraySchema
>;
