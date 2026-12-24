import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  getCalendarRange,
  updateCalendarDay,
  updateYearCalendar,
} from '@/api/calendar';
import { ADMIN_REQUEST_TIMEOUT_MS } from '@/api/timeouts';
import { retryTransient } from '@/lib/queryRetry';
import type { CalendarDayInput, CalendarDayUpdate } from '@/types/calendar';

export const useGetYearCalendar = (year: number) => {
  const { isAuthenticated, role } = useAuth();
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  return useQuery({
    queryKey: ['calendar', 'range', from, to],
    queryFn: () => getCalendarRange(from, to, ADMIN_REQUEST_TIMEOUT_MS),
    enabled: isAuthenticated && role === 'Admin' && year > 0,
    retry: retryTransient,
  });
};

export const useUpdateYearCalendar = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['calendar', 'admin', 'year'],
    mutationFn: ({ year, days }: { year: number; days: CalendarDayInput[] }) =>
      updateYearCalendar(year, days),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
  });
};

export const useUpdateCalendarDay = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['calendar', 'admin', 'day'],
    mutationFn: ({ date, body }: { date: string; body: CalendarDayUpdate }) =>
      updateCalendarDay(date, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
  });
};

export const useGetCalendarRange = (from: string, to: string) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['calendar', 'range', from, to],
    queryFn: () => getCalendarRange(from, to),
    enabled: isAuthenticated && !!from && !!to,
  });
};
