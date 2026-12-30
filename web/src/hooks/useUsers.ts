import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  activateUser,
  deactivateUser,
  getTeachers,
  passOutStudents,
  resetPassword,
  sendCredentials,
  transferStudent,
  updateMyProfilePic,
} from '@/api/users';
import { uploadProfileImage } from '@/api/cloudinary';
import type {
  PassOutBody,
  TeacherOption,
  TransferStudentBody,
} from '@/types/users';

const useInvalidateUserState = () => {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['students'] });
    void queryClient.invalidateQueries({ queryKey: ['roster'] });
    void queryClient.invalidateQueries({ queryKey: ['sections'] });
    void queryClient.invalidateQueries({ queryKey: ['teachers'] });
    void queryClient.invalidateQueries({ queryKey: ['section-assignments'] });
  };
};

export const useGetTeachers = () => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['teachers'],
    queryFn: getTeachers,
    select: (list): TeacherOption[] =>
      list.map((t) => ({
        id: t.id,
        name: t.name ?? 'Unnamed teacher',
        subjectIds: t.subjectIds,
        isLibrarian: t.isLibrarian,
        isAccountant: t.isAccountant,
      })),
    enabled: isAuthenticated && role === 'Admin',
  });
};

export const useUpdateProfilePic = () => {
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  return useMutation({
    mutationKey: ['users', 'profile-pic'],
    mutationFn: async (file: File) => {
      const url = await uploadProfileImage(file);
      return updateMyProfilePic(url);
    },
    onSuccess: async () => {
      await refreshUser();
      void queryClient.invalidateQueries({ queryKey: ['roster'] });
      void queryClient.invalidateQueries({ queryKey: ['students'] });
    },
  });
};

export const useDeactivateUser = () => {
  const invalidate = useInvalidateUserState();
  return useMutation({
    mutationKey: ['users', 'deactivate'],
    mutationFn: (userId: string) => deactivateUser(userId),
    onSuccess: invalidate,
  });
};

export const useActivateUser = () => {
  const invalidate = useInvalidateUserState();
  return useMutation({
    mutationKey: ['users', 'activate'],
    mutationFn: (userId: string) => activateUser(userId),
    onSuccess: invalidate,
  });
};

export const useTransferStudent = () => {
  const invalidate = useInvalidateUserState();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['users', 'transfer'],
    mutationFn: ({
      studentId,
      body,
    }: {
      studentId: string;
      body: TransferStudentBody;
    }) => transferStudent(studentId, body),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['student-invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['invoice'] });
    },
  });
};

export const useResetPassword = () => {
  return useMutation({
    mutationKey: ['users', 'reset-password'],
    mutationFn: (userId: string) => resetPassword(userId),
  });
};

export const useSendCredentials = () => {
  return useMutation({
    mutationKey: ['users', 'send-credentials'],
    mutationFn: (userId: string) => sendCredentials(userId),
  });
};

export const usePassOutStudents = () => {
  const invalidate = useInvalidateUserState();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['users', 'pass-out'],
    mutationFn: (body: PassOutBody) => passOutStudents(body),
    onSuccess: (result) => {
      if (result.dryRun) return;
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['student-invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['invoice'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};
