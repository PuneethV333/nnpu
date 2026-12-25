import { useQuery } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  getStudentPerformance,
  getStudentPerformanceRoster,
} from '@/api/studentPerformance';

export const useStudentPerformanceRoster = () => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['student-performance', 'roster'],
    queryFn: getStudentPerformanceRoster,
    enabled: isAuthenticated && role === 'Admin',
    staleTime: 60_000,
  });
};

export const useStudentPerformance = (authId: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['student-performance', 'detail', authId.trim().toLowerCase()],
    queryFn: () => getStudentPerformance(authId),
    enabled: isAuthenticated && role === 'Admin' && authId.trim().length > 0,
    staleTime: 60_000,
    retry: false,
  });
};
