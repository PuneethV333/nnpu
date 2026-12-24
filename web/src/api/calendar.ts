import { api } from '@/lib/apiClient';
import {
  calendarRangeResponseSchema,
  calendarDayResultSchema,
  generateCalendarResponseSchema,
  updateYearCalendarResultSchema,
  type CalendarDay,
  type CalendarDayInput,
  type CalendarDayResult,
  type CalendarDayUpdate,
  type UpdateYearCalendarResult,
} from '@/types/calendar';
import { ADMIN_REQUEST_TIMEOUT_MS } from './timeouts';

export const getCalendarRange = async (
  from: string,
  to: string,
  timeoutMs?: number,
): Promise<CalendarDay[]> => {
  const res = await api.get('/calendar', {
    params: { from, to },
    ...(timeoutMs ? { timeout: timeoutMs } : {}),
  });
  return calendarRangeResponseSchema.parse(res.data).data;
};

export const generateCalendar = async (body: {
  year: number;
  overrides: { date: string; type: string; label?: string }[];
}): Promise<{ message: string; totalDays: number }> => {
  const res = await api.post('/calendar/generate', body);
  return generateCalendarResponseSchema.parse(res.data);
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
