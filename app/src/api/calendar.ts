import {
  calendarRangeResponseSchema,
  generateCalendarResponseSchema,
  overrideDayResponseSchema,
  updateYearCalendarResultSchema,
  calendarDayResultSchema,
  type CalendarDayArray,
  type GenerateCalendar,
  type GenerateCalendarResponse,
  type CalendarDay,
  type UpdateYearCalendarResult,
  type CalendarDayResult,
  type CalendarDayInput,
  type CalendarDayUpdate,
} from '@/src/types/calendar';
import { api } from './client';
import { ADMIN_REQUEST_TIMEOUT_MS } from './timeouts';

export const getCalendarRange = async (
  from: string,
  to: string,
  timeoutMs?: number,
): Promise<CalendarDayArray> => {
  const res = await api.get('/calendar', {
    params: { from, to },
    ...(timeoutMs ? { timeout: timeoutMs } : {}),
  });
  return calendarRangeResponseSchema.parse(res.data).data;
};

export const generateCalendar = async (
  body: GenerateCalendar,
): Promise<GenerateCalendarResponse> => {
  const res = await api.post('/calendar/generate', body);
  return generateCalendarResponseSchema.parse(res.data);
};

export const overrideDay = async (
  date: string,
  type: string,
  label?: string,
): Promise<CalendarDay> => {
  const res = await api.post(`/calendar/day/${date}/override`, { type, label });
  return overrideDayResponseSchema.parse(res.data);
};

export const updateYearCalendar = async (
  year: number,
  days: CalendarDayInput[],
): Promise<UpdateYearCalendarResult> => {
  const res = await api.put(
    `/calendar/year/${year}`,
    { days },
    { timeout: ADMIN_REQUEST_TIMEOUT_MS },
  );
  return updateYearCalendarResultSchema.parse(res.data);
};

export const updateCalendarDay = async (
  date: string,
  body: CalendarDayUpdate,
): Promise<CalendarDayResult> => {
  const res = await api.put(`/calendar/days/${date}`, body, {
    timeout: ADMIN_REQUEST_TIMEOUT_MS,
  });
  return calendarDayResultSchema.parse(res.data);
};
