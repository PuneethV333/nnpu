import { useQuery } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import { getMyMarks, getPendingAssessments } from '@/api/marks';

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
