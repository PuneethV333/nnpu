import { api } from '@/lib/apiClient';
import {
  markAttendanceResponseSchema,
  attendanceStatusResponseSchema,
  myAttendanceResponseSchema,
  myAttendanceSummaryResponseSchema,
  rosterResponseSchema,
  type AttendanceDayStatus,
  type AttendanceSummary,
  type MarkAttendanceBody,
  type MyAttendanceRecord,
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

export const getMyAttendance = async (
  from: string,
  to: string,
): Promise<MyAttendanceRecord[]> => {
  const res = await api.get('/attendance/get-me', { params: { from, to } });
  return myAttendanceResponseSchema.parse(res.data).data;
};

export const getMySummary = async (
  from: string,
  to: string,
): Promise<AttendanceSummary> => {
  const res = await api.get('/attendance/summary', { params: { from, to } });
  return myAttendanceSummaryResponseSchema.parse(res.data).data;
};
