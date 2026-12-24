import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createStudent, createTeacher } from '@/api/onboarding';
import type {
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
