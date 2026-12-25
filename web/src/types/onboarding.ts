import { z } from 'zod';
import { secondLanguageSchema, streamSchema } from './enrollment';

export const createStudentSchema = z.object({
  name: z.string().min(1),
  profilePic: z.string().optional(),
  schoolId: z.string(),
  classYear: z.enum(['1', '2']),
  subjectCode: z.string().min(1),
  language: secondLanguageSchema,
  session: z.string().min(1),
  stream: streamSchema,
});
export type CreateStudentBody = z.infer<typeof createStudentSchema>;

export const createTeacherSchema = z.object({
  name: z.string().min(1),
  profilePic: z.string().optional(),
  schoolId: z.string(),
  email: z.email().max(120),
  subjectIds: z.array(z.string()).min(1),
});
export type CreateTeacherBody = z.infer<typeof createTeacherSchema>;

export const createAdminSchema = z.object({
  name: z.string().min(1),
  profilePic: z.string().optional(),
  schoolId: z.string(),
});
export type CreateAdminBody = z.infer<typeof createAdminSchema>;

export const createdUserSchema = z.object({
  userId: z.string(),
  authId: z.string(),
});
export type CreatedUser = z.infer<typeof createdUserSchema>;

export const createdTeacherSchema = createdUserSchema.extend({
  emailedTo: z.string().nullable(),
  emailSent: z.boolean(),
});
export type CreatedTeacher = z.infer<typeof createdTeacherSchema>;
