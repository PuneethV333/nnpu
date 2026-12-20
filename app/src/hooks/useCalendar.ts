import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  getCalendarRange,
  generateCalendar,
  overrideDay,
  updateYearCalendar,
  updateCalendarDay,
} from '../api/calendar';
import { ADMIN_REQUEST_TIMEOUT_MS } from '../api/timeouts';
import { retryTransient } from '../libs/queryRetry';
import type {
  CalendarDayInput,
  CalendarDayUpdate,
} from '../types/calendar';

export const useGetRange = (from: string, to: string) => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['calendar', 'range', from, to],
    queryFn: () => getCalendarRange(from, to),
    enabled: isAuthenticated && !!from && !!to,
  });
};

export const useGenerateCalendar = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['calendar', 'generate'],
    mutationFn: generateCalendar,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
  });
};

export const useOverrideDay = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['calendar', 'override'],
    mutationFn: ({ date, type, label }: { date: string; type: string; label?: string }) =>
      overrideDay(date, type, label),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
  });
};

/**
 * Admin year view: same cache key as `useGetRange`, but with the longer cold
 * start timeout and Admin-only gating. Sharing the key means the existing
 * `['calendar']` invalidation after a write refreshes both views.
 */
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
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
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
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
  });
};
