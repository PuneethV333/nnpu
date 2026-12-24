import { api } from '@/lib/apiClient';
import {
  markAttendanceResponseSchema,
  attendanceStatusResponseSchema,
  rosterResponseSchema,
  type AttendanceDayStatus,
  type MarkAttendanceBody,
  type RosterItem,
} from '@/types/attendance';

export const getRoster = async (
  sectionId: string,
  date: string,
): Promise<RosterItem[]> => {
  const res = await api.get('/attendance/roster', {
    params: { sectionId, date },
  });
  return rosterResponseSchema.parse(res.data).data;
};

export const checkAttendanceStatus = async (
  sectionId: string,
  date: string,
): Promise<AttendanceDayStatus> => {
  const res = await api.get('/attendance/status', {
    params: { sectionId, date },
  });
  return attendanceStatusResponseSchema.parse(res.data);
};

export const markAttendance = async (
  body: MarkAttendanceBody,
): Promise<{ message: string }> => {
  const res = await api.post('/attendance/mark', body);
  return markAttendanceResponseSchema.parse(res.data);
};
