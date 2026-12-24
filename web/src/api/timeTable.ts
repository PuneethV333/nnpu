import { api } from '@/lib/apiClient';
import { ADMIN_REQUEST_TIMEOUT_MS } from './timeouts';
import {
  deletePeriodResponseSchema,
  periodArraySchema,
  periodViewSchema,
  sectionTimetableEditorSchema,
  timetableSchema,
  todaysTimetableSchema,
  type CreatePeriodBody,
  type DeletePeriodResponse,
  type PeriodView,
  type SectionTimetableEditor,
  type Stream,
  type TimetableSlotInput,
  type TimetableWeek,
  type UpdatePeriodBody,
} from '@/types/timeTable';

/** The signed-in teacher's periods for the current school day, or null on Sunday. */
export const getTodaysTimetable = async () => {
  const res = await api.get('/time-table/todays');
  return todaysTimetableSchema.parse(res.data);
};

export const getPeriods = async (stream: Stream): Promise<PeriodView[]> => {
  const res = await api.get('/time-table/periods', {
    params: { stream },
    timeout: ADMIN_REQUEST_TIMEOUT_MS,
  });
  return periodArraySchema.parse(res.data);
};

export const createPeriod = async (
  body: CreatePeriodBody,
): Promise<PeriodView> => {
  const res = await api.post('/time-table/periods', body, {
    timeout: ADMIN_REQUEST_TIMEOUT_MS,
  });
  return periodViewSchema.parse(res.data);
};

export const updatePeriod = async (
  id: string,
  body: UpdatePeriodBody,
): Promise<PeriodView> => {
  const res = await api.patch(`/time-table/periods/${id}`, body, {
    timeout: ADMIN_REQUEST_TIMEOUT_MS,
  });
  return periodViewSchema.parse(res.data);
};

export const deletePeriod = async (
  id: string,
): Promise<DeletePeriodResponse> => {
  const res = await api.delete(`/time-table/periods/${id}`, {
    timeout: ADMIN_REQUEST_TIMEOUT_MS,
  });
  return deletePeriodResponseSchema.parse(res.data);
};

export const getSectionTimetableEditor = async (
  sectionId: string,
): Promise<SectionTimetableEditor> => {
  const res = await api.get(`/time-table/sections/${sectionId}/editor`, {
    timeout: ADMIN_REQUEST_TIMEOUT_MS,
  });
  return sectionTimetableEditorSchema.parse(res.data);
};

export const replaceSectionSlots = async (
  sectionId: string,
  slots: TimetableSlotInput[],
): Promise<SectionTimetableEditor> => {
  const res = await api.put(
    `/time-table/sections/${sectionId}/slots`,
    { slots },
    { timeout: ADMIN_REQUEST_TIMEOUT_MS },
  );
  return sectionTimetableEditorSchema.parse(res.data);
};

export const getTimeTable = async (): Promise<TimetableWeek> => {
  const res = await api.get('/time-table');
  return timetableSchema.parse(res.data);
};
