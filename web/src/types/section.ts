import { z } from 'zod';

export const sectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  session: z.string(),
  className: z.string(),
  academicYearLabel: z.string(),
  academicYearStart: z.number(),
  academicYearId: z.string(),
  isClassTeacher: z.boolean(),
  studentCount: z.number().int().nonnegative(),
});
export const sectionArraySchema = z.array(sectionSchema);
export type Section = z.infer<typeof sectionSchema>;

export const sectionStaffRefSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
});

export const sectionSubjectAssignmentSchema = z.object({
  subjectId: z.string(),
  subjectName: z.string(),
  hasPractical: z.boolean(),
  teachers: z.array(sectionStaffRefSchema),
});
export type SectionSubjectAssignment = z.infer<
  typeof sectionSubjectAssignmentSchema
>;

export const sectionAssignmentsSchema = z.object({
  sectionId: z.string(),
  sectionName: z.string(),
  session: z.string(),
  classTeacher: sectionStaffRefSchema.nullable(),
  subjects: z.array(sectionSubjectAssignmentSchema),
});
export type SectionAssignments = z.infer<typeof sectionAssignmentsSchema>;

export const setClassTeacherResponseSchema = z.object({
  id: z.string(),
  classTeacherId: z.string().nullable(),
});
export type SetClassTeacherResponse = z.infer<
  typeof setClassTeacherResponseSchema
>;

export interface SetClassTeacherBody {
  teacherId: string | null;
}

export interface AssignSubjectsBody {
  assignments: {
    subjectId: string;
    teacherIds: string[];
  }[];
}
