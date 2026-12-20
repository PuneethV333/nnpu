import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import {
  getTimeTable,
  getTodaysTimeTable,
  getPeriods,
  createPeriod,
  updatePeriod,
  deletePeriod,
  getSectionTimetableEditor,
  replaceSectionSlots,
} from "../api/timeTable";
import { retryTransient } from "../libs/queryRetry";
import type {
  Stream,
  CreatePeriodBody,
  UpdatePeriodBody,
  TimetableSlotInput,
} from "../types/timeTable";

export const useGetTimeTable = () => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["time-table"],
    queryFn: getTimeTable,
    enabled: isAuthenticated,
  });
};

export const useGetTodaysTimeTable = () => {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["time-table", "todays"],
    queryFn: getTodaysTimeTable,
    enabled: isAuthenticated,
  });
};

const useInvalidateTimetable = () => {
  const queryClient = useQueryClient();
  return () => {
    // Prefix key covers periods, the section editor, todays and the full week.
    queryClient.invalidateQueries({ queryKey: ["time-table"] });
  };
};

export const useGetPeriods = (stream: Stream) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ["time-table", "periods", stream],
    queryFn: () => getPeriods(stream),
    enabled: isAuthenticated && role === "Admin" && !!stream,
    retry: retryTransient,
  });
};

export const useCreatePeriod = () => {
  const invalidate = useInvalidateTimetable();
  return useMutation({
    mutationKey: ["time-table", "periods", "create"],
    mutationFn: (body: CreatePeriodBody) => createPeriod(body),
    onSuccess: invalidate,
  });
};

export const useUpdatePeriod = () => {
  const invalidate = useInvalidateTimetable();
  return useMutation({
    mutationKey: ["time-table", "periods", "update"],
    mutationFn: ({ id, body }: { id: string; body: UpdatePeriodBody }) =>
      updatePeriod(id, body),
    onSuccess: invalidate,
  });
};

export const useDeletePeriod = () => {
  const invalidate = useInvalidateTimetable();
  return useMutation({
    mutationKey: ["time-table", "periods", "delete"],
    mutationFn: (id: string) => deletePeriod(id),
    onSuccess: invalidate,
  });
};

export const useGetSectionTimetableEditor = (sectionId: string) => {
  const { isAuthenticated, role } = useAuth();
  return useQuery({
    queryKey: ["time-table", "editor", sectionId],
    queryFn: () => getSectionTimetableEditor(sectionId),
    enabled: isAuthenticated && role === "Admin" && !!sectionId,
    retry: retryTransient,
  });
};

export const useReplaceSectionSlots = () => {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateTimetable();
  return useMutation({
    mutationKey: ["time-table", "slots", "replace"],
    mutationFn: ({
      sectionId,
      slots,
    }: {
      sectionId: string;
      slots: TimetableSlotInput[];
    }) => replaceSectionSlots(sectionId, slots),
    onSuccess: (data, vars) => {
      // The response is the authoritative saved grid; adopt it immediately so
      // the editor does not flicker back through the old query cache.
      queryClient.setQueryData(["time-table", "editor", vars.sectionId], data);
      invalidate();
    },
  });
};
