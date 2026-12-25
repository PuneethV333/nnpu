import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  assignSubjects,
  getAllSections,
  getMySections,
  getSectionAssignments,
  setClassTeacher,
} from '@/api/sections';
import type {
  AssignSubjectsBody,
  SetClassTeacherBody,
} from '@/types/section';
import type { SectionYearScope } from '@/api/sections';

export const useGetAllSections = (
  academicYear: SectionYearScope = 'current',
) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['sections', 'all', academicYear],
    queryFn: () => getAllSections(academicYear),
    enabled: isAuthenticated && (role === 'Teacher' || role === 'Admin'),
  });
};

/** Teacher-scoped list: sections they are class teacher of or teach a subject in. */
export const useGetMySections = (academicYear: SectionYearScope = 'current') => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['sections', 'mine', academicYear],
    queryFn: () => getMySections(academicYear),
    enabled: isAuthenticated && role === 'Teacher',
  });
};

export const useGetSectionAssignments = (sectionId: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['section-assignments', sectionId],
    queryFn: () => getSectionAssignments(sectionId),
    enabled:
      isAuthenticated &&
      !!sectionId &&
      (role === 'Teacher' || role === 'Admin'),
  });
};

const useInvalidateSectionState = () => {
  const queryClient = useQueryClient();
  return (sectionId: string) => {
    void queryClient.invalidateQueries({
      queryKey: ['section-assignments', sectionId],
    });
    void queryClient.invalidateQueries({ queryKey: ['sections'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };
};

export const useSetClassTeacher = () => {
  const invalidate = useInvalidateSectionState();
  return useMutation({
    mutationKey: ['sections', 'set-class-teacher'],
    mutationFn: ({
      sectionId,
      body,
    }: {
      sectionId: string;
      body: SetClassTeacherBody;
    }) => setClassTeacher(sectionId, body),
    onSuccess: (_res, vars) => invalidate(vars.sectionId),
  });
};

export const useAssignSubjects = () => {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateSectionState();
  return useMutation({
    mutationKey: ['sections', 'assign-subjects'],
    mutationFn: ({
      sectionId,
      body,
    }: {
      sectionId: string;
      body: AssignSubjectsBody;
    }) => assignSubjects(sectionId, body),
    onSuccess: (_res, vars) => {
      invalidate(vars.sectionId);
      void queryClient.invalidateQueries({ queryKey: ['time-table'] });
    },
  });
};
