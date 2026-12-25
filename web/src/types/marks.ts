import { z } from 'zod';

/** Mirrors the Prisma `AssessmentCategory` enum. */
export const assessmentCategorySchema = z.enum([
  'UnitTest',
  'MidTerm',
  'FinalTheory',
  'FinalPractical',
  'Internal',
]);
export type AssessmentCategory = z.infer<typeof assessmentCategorySchema>;

export const ASSESSMENT_CATEGORIES = assessmentCategorySchema.options;

export const ASSESSMENT_CATEGORY_LABELS: Record<AssessmentCategory, string> = {
  UnitTest: 'Unit Test',
  MidTerm: 'Mid Term',
  FinalTheory: 'Final Theory',
  FinalPractical: 'Final Practical',
  Internal: 'Internal',
};

/** One subject the signed-in teacher is assigned to in a section. */
export const mySubjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  hasPractical: z.boolean(),
});
export type MySubject = z.infer<typeof mySubjectSchema>;
export const mySubjectsSchema = z.array(mySubjectSchema);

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
export type Assessment = z.infer<typeof assessmentSchema>;
export const assessmentArraySchema = z.array(assessmentSchema);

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

/** One ranked row in an assessment's leaderboard. */
export const leaderboardScopeSchema = z.enum(['section', 'class']);

export const leaderboardEntrySchema = z.object({
  rank: z.number(),
  studentId: z.string(),
  name: z.string(),
  marksObtained: z.number(),
  maxMarks: z.number(),
  percentage: z.number(),
  sectionId: z.string(),
  sectionName: z.string(),
});

export const assessmentLeaderboardSchema = z.object({
  assessmentId: z.string(),
  assessmentName: z.string(),
  subjectName: z.string(),
  maxMarks: z.number(),
  scope: leaderboardScopeSchema,
  className: z.string(),
  sectionId: z.string(),
  sectionName: z.string(),
  entries: z.array(leaderboardEntrySchema),
});

export type LeaderboardScope = z.infer<typeof leaderboardScopeSchema>;
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;
export type AssessmentLeaderboard = z.infer<typeof assessmentLeaderboardSchema>;

export const markEntryResponseSchema = z.object({
  message: z.string(),
});

export type CreateAssessmentBody = {
  name: string;
  category: AssessmentCategory;
  subjectId: string;
  sectionId: string;
  maxMarks: number;
  date?: string;
};

export type EnterMarksBody = {
  assessmentId: string;
  entries: {
    studentId: string;
    marksObtained: number;
    remarks?: string;
  }[];
};
