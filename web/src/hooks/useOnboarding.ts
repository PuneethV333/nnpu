import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createAdmin, createStudent, createTeacher } from '@/api/onboarding';
import type {
  CreateAdminBody,
  CreateStudentBody,
  CreateTeacherBody,
} from '@/types/onboarding';

export const useCreateStudent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateStudentBody) => createStudent(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['students'] });
      void queryClient.invalidateQueries({ queryKey: ['sections'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['roster'] });
    },
  });
};

export const useCreateTeacher = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTeacherBody) => createTeacher(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teachers'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};

export const useCreateAdmin = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAdminBody) => createAdmin(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teachers'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};
