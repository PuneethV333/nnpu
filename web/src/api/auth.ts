import {
  LoginResponseSchema,
  MeResponseSchema,
  studentSummaryArraySchema,
  type LoginResponse,
  type MeResponse,
  type StudentSummary,
} from '@/types/auth';
import { api } from '@/lib/apiClient';

export const loginApi = async (
  authId: string,
  password: string,
): Promise<LoginResponse> => {
  const res = await api.post('/auth/login', { authId, password });
  return LoginResponseSchema.parse(res.data);
};

export async function getMe(): Promise<MeResponse> {
  const res = await api.get('/auth/me');
  return MeResponseSchema.parse(res.data);
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout');
}

export async function changePassword(
  oldPassWord: string,
  newPassWord: string,
): Promise<LoginResponse> {
  const res = await api.post('/auth/change-password', {
    oldPassWord,
    newPassWord,
  });
  return LoginResponseSchema.parse(res.data);
}

export const getStudents = async (
  sectionId: string,
  subjectId?: string,
): Promise<StudentSummary[]> => {
  const res = await api.get('/auth/students-details', {
    params: { sectionId, ...(subjectId ? { subjectId } : {}) },
  });
  return studentSummaryArraySchema.parse(res.data);
};
