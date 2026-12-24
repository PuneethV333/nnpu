import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './useAuth';
import {
  createPeriod,
  deletePeriod,
  getPeriods,
  getSectionTimetableEditor,
  getTimeTable,
  getTodaysTimetable,
  replaceSectionSlots,
  updatePeriod,
} from '@/api/timeTable';
import { retryTransient } from '@/lib/queryRetry';
import type {
  CreatePeriodBody,
  Stream,
  TimetableSlotInput,
  UpdatePeriodBody,
} from '@/types/timeTable';

const useInvalidateTimetable = () => {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['time-table'] });
  };
};

/** The teacher's own periods for today (`GET /time-table/todays`). */
export const useTodaysTimetable = () => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['time-table', 'todays'],
    queryFn: getTodaysTimetable,
    enabled: isAuthenticated,
    retry: retryTransient,
  });
};

export const useGetPeriods = (stream: Stream) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['time-table', 'periods', stream],
    queryFn: () => getPeriods(stream),
    enabled: isAuthenticated && role === 'Admin' && !!stream,
    retry: retryTransient,
  });
};

export const useCreatePeriod = () => {
  const invalidate = useInvalidateTimetable();
  return useMutation({
    mutationKey: ['time-table', 'periods', 'create'],
    mutationFn: (body: CreatePeriodBody) => createPeriod(body),
    onSuccess: invalidate,
  });
};

export const useUpdatePeriod = () => {
  const invalidate = useInvalidateTimetable();
  return useMutation({
    mutationKey: ['time-table', 'periods', 'update'],
    mutationFn: ({ id, body }: { id: string; body: UpdatePeriodBody }) =>
      updatePeriod(id, body),
    onSuccess: invalidate,
  });
};

export const useDeletePeriod = () => {
  const invalidate = useInvalidateTimetable();
  return useMutation({
    mutationKey: ['time-table', 'periods', 'delete'],
    mutationFn: (id: string) => deletePeriod(id),
    onSuccess: invalidate,
  });
};

export const useGetSectionTimetableEditor = (sectionId: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ['time-table', 'editor', sectionId],
    queryFn: () => getSectionTimetableEditor(sectionId),
    enabled: isAuthenticated && role === 'Admin' && !!sectionId,
    retry: retryTransient,
  });
};

export const useReplaceSectionSlots = () => {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateTimetable();
  return useMutation({
    mutationKey: ['time-table', 'slots', 'replace'],
    mutationFn: ({
      sectionId,
      slots,
    }: {
      sectionId: string;
      slots: TimetableSlotInput[];
    }) => replaceSectionSlots(sectionId, slots),
    onSuccess: (data, vars) => {
      queryClient.setQueryData(['time-table', 'editor', vars.sectionId], data);
      invalidate();
    },
  });
};

export const useGetTimeTable = () => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['time-table', 'mine'],
    queryFn: getTimeTable,
    enabled: isAuthenticated,
    retry: retryTransient,
  });
};
