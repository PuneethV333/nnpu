import { z } from 'zod';

export const setActiveResponseSchema = z.object({
  userId: z.string(),
  isActive: z.boolean(),
  unchanged: z.boolean(),
});
export type SetActiveResponse = z.infer<typeof setActiveResponseSchema>;

export const transferStudentResponseSchema = z.object({
  studentId: z.string(),
  fromSectionId: z.string(),
  toSectionId: z.string(),
  name: z.string().nullable(),
});
export type TransferStudentResponse = z.infer<
  typeof transferStudentResponseSchema
>;

export interface TransferStudentBody {
  sectionId: string;
}

export const resetPasswordResponseSchema = z.object({
  userId: z.string(),
  authId: z.string(),
  emailedTo: z.string().nullable(),
});
export type ResetPasswordResponse = z.infer<
  typeof resetPasswordResponseSchema
>;

export const updateProfilePicResponseSchema = z.object({
  userId: z.string(),
  profilePic: z.string(),
});
export type UpdateProfilePicResponse = z.infer<
  typeof updateProfilePicResponseSchema
>;

export const teacherRefSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  subjectIds: z.array(z.string()),
  isLibrarian: z.boolean(),
  isAccountant: z.boolean(),
});
export const teacherListSchema = z.array(teacherRefSchema);
export type TeacherRef = z.infer<typeof teacherRefSchema>;

export type TeacherOption = {
  id: string;
  name: string;
  subjectIds: string[];
  isLibrarian: boolean;
  isAccountant: boolean;
};

export const passOutSectionResultSchema = z.object({
  sectionId: z.string(),
  sectionName: z.string(),
  passedOut: z.number(),
});

export const passOutResponseSchema = z.object({
  dryRun: z.boolean(),
  deactivated: z.number(),
  sections: z.array(passOutSectionResultSchema),
  classTeachersUntouched: z.array(
    z.object({
      name: z.string(),
      reason: z.string(),
    }),
  ),
});
export type PassOutResponse = z.infer<typeof passOutResponseSchema>;

export interface PassOutBody {
  sections: { sectionId: string }[];
  reason?: string;
  dryRun?: boolean;
}
