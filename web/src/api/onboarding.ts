import { api } from '@/lib/apiClient';
import {
  createdTeacherSchema,
  createdUserSchema,
  type CreateStudentBody,
  type CreateTeacherBody,
  type CreatedTeacher,
  type CreatedUser,
} from '@/types/onboarding';
import { MAIL_REQUEST_TIMEOUT_MS } from './timeouts';

export const createStudent = async (
  body: CreateStudentBody,
): Promise<CreatedUser> => {
  const res = await api.post('/onboarding/create-student', body);
  return createdUserSchema.parse(res.data);
};

export const createTeacher = async (
  body: CreateTeacherBody,
): Promise<CreatedTeacher> => {
  const res = await api.post('/onboarding/create-teacher', body, {
    timeout: MAIL_REQUEST_TIMEOUT_MS,
  });
  return createdTeacherSchema.parse(res.data);
};
