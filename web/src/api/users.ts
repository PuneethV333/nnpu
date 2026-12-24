import { api } from '@/lib/apiClient';
import { MAIL_REQUEST_TIMEOUT_MS } from './timeouts';
import {
  passOutResponseSchema,
  resetPasswordResponseSchema,
  setActiveResponseSchema,
  teacherListSchema,
  transferStudentResponseSchema,
  updateProfilePicResponseSchema,
  type PassOutBody,
  type PassOutResponse,
  type ResetPasswordResponse,
  type SetActiveResponse,
  type TeacherRef,
  type TransferStudentBody,
  type TransferStudentResponse,
  type UpdateProfilePicResponse,
} from '@/types/users';

export const getTeachers = async (): Promise<TeacherRef[]> => {
  const res = await api.get('/users/teachers');
  return teacherListSchema.parse(res.data);
};

export const updateMyProfilePic = async (
  url: string,
): Promise<UpdateProfilePicResponse> => {
  const res = await api.patch('/users/me/profile-pic', { url });
  return updateProfilePicResponseSchema.parse(res.data);
};

export const deactivateUser = async (
  userId: string,
): Promise<SetActiveResponse> => {
  const res = await api.post(`/users/${userId}/deactivate`);
  return setActiveResponseSchema.parse(res.data);
};

export const activateUser = async (
  userId: string,
): Promise<SetActiveResponse> => {
  const res = await api.post(`/users/${userId}/activate`);
  return setActiveResponseSchema.parse(res.data);
};

export const transferStudent = async (
  studentId: string,
  body: TransferStudentBody,
): Promise<TransferStudentResponse> => {
  const res = await api.post(`/users/${studentId}/transfer`, body);
  return transferStudentResponseSchema.parse(res.data);
};

export const resetPassword = async (
  userId: string,
): Promise<ResetPasswordResponse> => {
  const res = await api.post(`/users/${userId}/reset-password`, undefined, {
    timeout: MAIL_REQUEST_TIMEOUT_MS,
  });
  return resetPasswordResponseSchema.parse(res.data);
};

export const sendCredentials = async (
  userId: string,
): Promise<ResetPasswordResponse> => {
  const res = await api.post(`/users/${userId}/send-credentials`, undefined, {
    timeout: MAIL_REQUEST_TIMEOUT_MS,
  });
  return resetPasswordResponseSchema.parse(res.data);
};

export const passOutStudents = async (
  body: PassOutBody,
): Promise<PassOutResponse> => {
  const res = await api.post('/users/pass-out', body);
  return passOutResponseSchema.parse(res.data);
};
