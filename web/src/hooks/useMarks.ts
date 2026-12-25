import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  createAssessment,
  enterMarks,
  getAssessmentLeaderboard,
  getAssessmentMarks,
  getAssessments,
  getMyMarks,
  getMySubjects,
  getPendingAssessments,
} from '@/api/marks';
import type {
  Assessment,
  CreateAssessmentBody,
  EnterMarksBody,
  LeaderboardScope,
} from '@/types/marks';

export const useGetMySubjects = (sectionId: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['marks', 'my-subjects', sectionId],
    queryFn: () => getMySubjects(sectionId),
    enabled: isAuthenticated && role === 'Teacher' && !!sectionId,
  });
};

export const useGetAssessments = (sectionId: string, subjectId: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['marks', 'assessments', sectionId, subjectId],
    queryFn: () => getAssessments(sectionId, subjectId),
    enabled:
      isAuthenticated && role === 'Teacher' && !!sectionId && !!subjectId,
  });
};

export const useGetAssessmentMarks = (assessmentId: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['marks', 'assessment-marks', assessmentId],
    queryFn: () => getAssessmentMarks(assessmentId),
    enabled: isAuthenticated && role === 'Teacher' && !!assessmentId,
    staleTime: 30_000,
  });
};

export const useCreateAssessment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['marks', 'assessment', 'create'],
    mutationFn: (body: CreateAssessmentBody) => createAssessment(body),
    onSuccess: (created, body) => {
      // Put the new assessment into the list it belongs to immediately, so
      // selecting it right after creation finds it without waiting for a
      // refetch.
      queryClient.setQueryData<Assessment[]>(
        ['marks', 'assessments', body.sectionId, body.subjectId],
        (existing) => (existing ? [...existing, created] : [created]),
      );
      void queryClient.invalidateQueries({
        queryKey: ['marks', 'assessments'],
      });
    },
  });
};

export const useEnterMarks = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['marks', 'enter'],
    mutationFn: (body: EnterMarksBody) => enterMarks(body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['marks', 'assessment-marks'],
        }),
        queryClient.invalidateQueries({ queryKey: ['marks', 'assessments'] }),
        // Saved marks change the ranking, so a cached leaderboard is stale.
        queryClient.invalidateQueries({
          queryKey: ['marks', 'leaderboard'],
        }),
      ]);
    },
  });
};

export const useGetMyMarks = (subjectId?: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['my-marks', subjectId],
    queryFn: () => getMyMarks(subjectId),
    enabled: isAuthenticated && role === 'Student',
  });
};

export const useGetPendingAssessments = () => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['pending-assessments'],
    queryFn: getPendingAssessments,
    enabled: isAuthenticated && role === 'Student',
  });
};

export const useGetAssessmentLeaderboard = (
  assessmentId: string,
  scope: LeaderboardScope = 'section',
) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['marks', 'leaderboard', assessmentId, scope],
    queryFn: () => getAssessmentLeaderboard(assessmentId, scope),
    enabled: isAuthenticated && !!assessmentId,
    staleTime: 30_000,
  });
};
