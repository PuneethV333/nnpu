import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  checkAttendanceStatus,
  getRoster,
  markAttendance,
} from '@/api/attendance';
import type { MarkAttendanceBody } from '@/types/attendance';

export const useGetRoster = (sectionId: string, date: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['roster', sectionId, date],
    queryFn: () => getRoster(sectionId, date),
    enabled:
      isAuthenticated &&
      (role === 'Teacher' || role === 'Admin') &&
      !!sectionId &&
      !!date,
    staleTime: 30_000,
  });
};

export const useCheckStatus = (sectionId: string, date: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['status', date, sectionId],
    queryFn: () => checkAttendanceStatus(sectionId, date),
    enabled:
      isAuthenticated &&
      (role === 'Teacher' || role === 'Admin') &&
      !!sectionId &&
      !!date,
    staleTime: 30_000,
  });
};

export const useMarkAttendance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['mark-attendance'],
    mutationFn: (body: MarkAttendanceBody) => markAttendance(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['roster'] });
      void queryClient.invalidateQueries({ queryKey: ['status'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};
