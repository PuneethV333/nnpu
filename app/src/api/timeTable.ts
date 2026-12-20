import {
  TimetableSchema,
  TimetableType,
  TimetableDaySchema,
  TimetableDayType,
  periodArraySchema,
  periodViewSchema,
  deletePeriodResponseSchema,
  sectionTimetableEditorSchema,
  type Stream,
  type PeriodView,
  type CreatePeriodBody,
  type UpdatePeriodBody,
  type DeletePeriodResponse,
  type SectionTimetableEditor,
  type TimetableSlotInput,
} from "../types/timeTable";
import { api } from "./client";
import { ADMIN_REQUEST_TIMEOUT_MS } from "./timeouts";

export const getTimeTable = async (): Promise<TimetableType> => {
  return TimetableSchema.parse((await api.get("/time-table")).data);
};

export const getTodaysTimeTable = async (): Promise<TimetableDayType | null> => {
  const res = (await api.get("/time-table/todays")).data;
  if (res === null) return null;
  return TimetableDaySchema.parse(res);
};

export const getPeriods = async (stream: Stream): Promise<PeriodView[]> => {
  const res = await api.get("/time-table/periods", {
    params: { stream },
    timeout: ADMIN_REQUEST_TIMEOUT_MS,
  });
  return periodArraySchema.parse(res.data);
};

export const createPeriod = async (
  body: CreatePeriodBody,
): Promise<PeriodView> => {
  const res = await api.post("/time-table/periods", body, {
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
