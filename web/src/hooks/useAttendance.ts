import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  checkAttendanceStatus,
  getMyAttendance,
  getMySummary,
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
    onSuccess: async () => {
      // Keep the mutation pending until the refreshed roster and status land,
      // so the saving indicator does not disappear before the page reflects
      // the save.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['roster'] }),
        queryClient.invalidateQueries({ queryKey: ['status'] }),
        queryClient.invalidateQueries({ queryKey: ['my-attendance'] }),
        queryClient.invalidateQueries({ queryKey: ['summary'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
};

export const useGetMyAttendance = (from: string, to: string) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['my-attendance', from, to],
    queryFn: () => getMyAttendance(from, to),
    enabled: isAuthenticated && !!from && !!to,
  });
};

export const useGetMySummary = (from: string, to: string) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['summary', from, to],
    queryFn: () => getMySummary(from, to),
    enabled: isAuthenticated && !!from && !!to,
  });
};
