import { InternalController } from './internal.controller';
import type { AnnouncementService } from '@/announcement/announcement.service';
import type { AttendanceService } from '@/attendance/attendance.service';
import type { AttendanceReminderService } from '@/attendance/attendance-reminder.service';
import type { FeesService } from '@/fees/fees.service';

describe('InternalController', () => {
  let controller: InternalController;
  let attendanceService: { seedDailyAttendance: jest.Mock };
  let attendanceReminderService: { remindPendingAttendance: jest.Mock };
  let feesService: { expireStalePendingPayments: jest.Mock };
  let announcementService: { unpinExpiredExams: jest.Mock };

  beforeEach(() => {
    attendanceService = { seedDailyAttendance: jest.fn() };
    attendanceReminderService = { remindPendingAttendance: jest.fn() };
    feesService = { expireStalePendingPayments: jest.fn() };
    announcementService = { unpinExpiredExams: jest.fn() };
    controller = new InternalController(
      attendanceService as unknown as AttendanceService,
      attendanceReminderService as unknown as AttendanceReminderService,
      feesService as unknown as FeesService,
      announcementService as unknown as AnnouncementService,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('POST /internal/attendance/seed runs the seed job', async () => {
    attendanceService.seedDailyAttendance.mockResolvedValue(undefined);

    await expect(controller.seedAttendance()).resolves.toEqual({ ok: true });
    expect(attendanceService.seedDailyAttendance).toHaveBeenCalledTimes(1);
    expect(
      attendanceReminderService.remindPendingAttendance,
    ).not.toHaveBeenCalled();
  });

  it('POST /internal/attendance/remind runs the reminder job', async () => {
    attendanceReminderService.remindPendingAttendance.mockResolvedValue(
      undefined,
    );

    await expect(controller.remindAttendance()).resolves.toEqual({
      ok: true,
    });
    expect(
      attendanceReminderService.remindPendingAttendance,
    ).toHaveBeenCalledTimes(1);
    expect(attendanceService.seedDailyAttendance).not.toHaveBeenCalled();
  });

  it('propagates seed errors so Scheduler retries', async () => {
    const error = new Error('database unavailable');
    attendanceService.seedDailyAttendance.mockRejectedValue(error);

    await expect(controller.seedAttendance()).rejects.toBe(error);
  });

  it('propagates reminder errors so Scheduler retries', async () => {
    const error = new Error('database unavailable');
    attendanceReminderService.remindPendingAttendance.mockRejectedValue(error);

    await expect(controller.remindAttendance()).rejects.toBe(error);
  });

  it('POST /internal/fees/expire-pending expires stale pending payments', async () => {
    feesService.expireStalePendingPayments.mockResolvedValue({ expired: 2 });

    await expect(controller.expirePendingPayments()).resolves.toEqual({
      ok: true,
      expired: 2,
    });
    expect(feesService.expireStalePendingPayments).toHaveBeenCalledTimes(1);
  });

  it('POST /internal/announcements/unpin-expired unpins finished exams', async () => {
    announcementService.unpinExpiredExams.mockResolvedValue({ unpinned: 3 });

    await expect(controller.unpinExpiredExams()).resolves.toEqual({
      ok: true,
      unpinned: 3,
    });
    expect(announcementService.unpinExpiredExams).toHaveBeenCalledTimes(1);
  });
});
