import { z } from 'zod';

export const attendanceStatusSchema = z.enum([
  'NotMarked',
  'Present',
  'Absent',
  'Late',
]);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;
export type MarkStatus = AttendanceStatus;

export const rosterItemSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  sectionId: z.string(),
  date: z.coerce.date(),
  status: attendanceStatusSchema,
  markedById: z.string().nullable(),
  markedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  name: z.string().nullable().optional(),
  profilePic: z.string().nullable().optional(),
});
export type RosterItem = z.infer<typeof rosterItemSchema>;

export const rosterResponseSchema = z.object({
  data: z.array(rosterItemSchema),
  source: z.enum(['db', 'redis']),
});

export const markEntrySchema = z.object({
  studentId: z.string(),
  status: attendanceStatusSchema,
});

export const markAttendanceSchema = z.object({
  sectionId: z.string(),
  date: z.string(),
  entries: z.array(markEntrySchema),
});
export type MarkAttendanceBody = z.infer<typeof markAttendanceSchema>;

export const markAttendanceResponseSchema = z.object({
  message: z.string(),
});

export const attendanceStatusResponseSchema = z.object({
  isMarked: z.boolean(),
  isLocked: z.boolean(),
  markedAt: z.coerce.date().nullable(),
});
export type AttendanceDayStatus = z.infer<
  typeof attendanceStatusResponseSchema
>;

export const STATUS_OPTIONS: {
  value: 'Present' | 'Absent' | 'Late';
  label: string;
  color: string;
  pressedColor: string;
}[] = [
  { value: 'Present', label: 'P', color: '#10B981', pressedColor: '#059669' },
  { value: 'Absent', label: 'A', color: '#EF4444', pressedColor: '#DC2626' },
  { value: 'Late', label: 'L', color: '#F59E0B', pressedColor: '#D97706' },
];

export const myAttendanceRecordSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  sectionId: z.string(),
  date: z.coerce.date(),
  status: attendanceStatusSchema,
  markedById: z.string().nullable(),
});
export type MyAttendanceRecord = z.infer<typeof myAttendanceRecordSchema>;

export const myAttendanceResponseSchema = z.object({
  data: z.array(myAttendanceRecordSchema),
  source: z.enum(['db', 'redis']),
});
export type MyAttendanceResponse = z.infer<typeof myAttendanceResponseSchema>;

export const attendanceSummarySchema = z.object({
  from: z.string(),
  to: z.string(),
  workingDays: z.number(),
  present: z.number(),
  absent: z.number(),
  late: z.number(),
  notMarked: z.number(),
  percentage: z.number(),
});
export type AttendanceSummary = z.infer<typeof attendanceSummarySchema>;

export const myAttendanceSummaryResponseSchema = z.object({
  data: attendanceSummarySchema,
  source: z.enum(['db', 'redis']),
});
export type MyAttendanceSummaryResponse = z.infer<
  typeof myAttendanceSummaryResponseSchema
>;
